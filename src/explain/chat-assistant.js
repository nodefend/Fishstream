import { detectIntent } from '../assistant/intent.js';
import { summarizePayments } from '../core/ledger.js';
import { formatVnd, MAX_INPUT_VND, parseVnd } from '../core/money.js';
import { parseName } from '../core/name.js';
import { evaluateDraft, startNewItem } from '../simulation/draft.js';
import { describeMilestone, describeOption, optionTitle } from './goal-templates.js';
import { describeBudget, formatPerDay } from './templates.js';

const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replaceAll('đ', 'd');

function amountError(error) {
  const message = error === 'empty' ? 'Hãy nhập kèm số tiền muốn thử.'
    : error === 'too_large' ? `Giá quá lớn. Mức cao nhất là ${formatVnd(MAX_INPUT_VND)}.`
      : `Giá chưa đúng. Nhập số tiền nguyên, không âm, ví dụ ${formatVnd(800_000)}.`;
  return { ok: false, error, message };
}

/**
 * Bỏ dấu và đưa về chữ thường mà giữ đúng vị trí từng ký tự, để vị trí tìm thấy trong bản đã bỏ dấu
 * dùng được để cắt tên món trong câu gốc.
 */
function foldWithPositions(text) {
  const chars = [...text.normalize('NFC')];
  const folded = chars.map((char) => {
    const base = [...char.normalize('NFD')][0].toLowerCase();
    if (base === 'đ') return 'd';
    return base.length === 1 ? base : ' ';
  }).join('');
  return { chars, folded };
}

const TOKEN = /[+\-−]?\s*\d[\d.,]*(?:\s*(?:nghin|ngan|trieu|ty|tr|k|vnd|d)(?![a-z]))?/g;
const UNIT = /(?:nghin|ngan|trieu|ty|tr|k|vnd|d)$/;
const PRICE_CUE = /(?:gia|chi|het|tam|khoang|mat|tra)\s*(?:la\s*)?$/;

/**
 * Các đoạn có thể là giá, theo thứ tự trong câu. Số trần nhỏ hơn 1.000, không có đơn vị, không đứng sau
 * "giá", "chi"... và số dính chữ như "15pro", "128gb" được coi là một phần tên món, không phải giá.
 */
function findPriceTokens(folded) {
  const tokens = [];
  for (const match of folded.matchAll(TOKEN)) {
    const token = match[0].trimEnd();
    const start = match.index + (match[0].length - match[0].trimStart().length);
    const end = match.index + token.length;
    const digits = token.replace(/^[+\-−]\s*/, '');
    const signed = digits !== token;
    const unit = UNIT.test(digits);
    // Số dính chữ mà không phải đơn vị tiền ("15pro", "20000mAh") thuộc về tên món.
    // Đơn vị tiền không bao giờ dính chữ phía sau (TOKEN đã chặn), nên chỉ cần xét số trần.
    if (/[a-z]/.test(folded[end] ?? '')) continue;
    const cue = PRICE_CUE.test(folded.slice(0, start).trimEnd());
    // Số trần có dấu chấm ngăn nghìn như 10.000 đã từ 1.000 trở lên.
    if (signed || unit || cue || Number(digits.replace(/[^\d]/g, '')) >= 1000) {
      tokens.push({ start, end, token });
    }
  }
  return tokens;
}

/**
 * Đọc một số tiền trong câu; không đọc một phần của số sai thành giá hợp lệ.
 * Không có giá: error='empty'; nhiều mức giá khác nhau: error='multiple' kèm values;
 * sai số: error theo parseVnd, kèm thông báo.
 * @returns {{ok: true, value: number} | {ok: false, error: string, message: string, values?: number[]}}
 */
export function extractAmountFromQuery(text) {
  if (typeof text !== 'string') return amountError('format');
  const tokens = findPriceTokens(foldWithPositions(text).folded);
  if (tokens.length === 0) return amountError('empty');
  const results = tokens.map(({ token }) => parseAmountToken(token));
  const bad = results.find(({ ok }) => !ok);
  if (bad) return bad;
  const values = [...new Set(results.map(({ value }) => value))];
  if (values.length > 1) {
    return {
      ok: false,
      error: 'multiple',
      values,
      message: `Câu có ${values.length} mức giá: ${values.map(formatVnd).join(' hay ')}. Bạn muốn thử mức nào?`,
    };
  }
  return results[0];
}

/**
 * Tên món trong câu hỏi thử mua, giữ chữ hoa và dấu như người dùng gõ. Không tìm được thì trả null để
 * giao diện dùng tên tự đặt.
 */
export function extractItemName(text) {
  if (typeof text !== 'string') return null;
  const { chars, folded } = foldWithPositions(text);
  const tokens = findPriceTokens(folded);
  const verb = /(?:^|[^a-z])(?:mua|sam|chi cho|tieu cho)\s+/g;
  let start = -1;
  for (const match of folded.matchAll(verb)) {
    start = match.index + match[0].length;
    break;
  }
  const stop = /\s*(?:(?:voi\s+)?gia\b|khoang\b|tam\b|het\b|thi\b|duoc\s+khong|co\s+nen|nhe\b|\?|,|\.\s|!|$)/g;
  if (start === -1) {
    // Không có "mua": chỉ nhận dạng "<tên> giá <số>" ở đầu câu.
    const head = /^\s*(?:neu\s+)?(.+?)\s+gia\b/.exec(folded);
    if (!head || head[1].length === 0) return null;
    start = folded.indexOf(head[1]);
  }
  let end = folded.length;
  const firstPrice = tokens.find((token) => token.start >= start);
  if (firstPrice) end = firstPrice.start;
  stop.lastIndex = start;
  const stopMatch = stop.exec(folded);
  if (stopMatch && stopMatch.index < end) end = stopMatch.index;
  let name = chars.slice(start, end).join('').trim()
    .replace(/^(?:(?:một|1|cái|chiếc|bộ|đôi)\s+)+/i, '')
    .replace(/^["'“”‘’]+|["'“”‘’.,:;!?]+$/g, '')
    .trim();
  const parsed = parseName(name);
  if (!parsed.ok) return null;
  name = parsed.value;
  return name;
}

function parseAmountToken(token) {
  const parts = /^([+\-−]?)\s*(\d[\d.,]*)\s*(nghin|ngan|trieu|ty|tr|k|vnd|d)?$/.exec(token);
  if (!parts || parts[1]) return amountError('format');
  const [, , digits, unit = ''] = parts;
  const multiplier = { k: 1_000, nghin: 1_000, ngan: 1_000, tr: 1_000_000,
    trieu: 1_000_000, ty: 1_000_000_000 }[unit];
  let value;
  if (multiplier) {
    if (/^\d{1,3}(?:\.\d{3})+$/.test(digits)) {
      value = Number(digits.replaceAll('.', '')) * multiplier;
    } else if (/^\d+(?:[.,]\d+)?$/.test(digits)) {
      // Chuyển thập phân bằng số nguyên để không mất một đồng do sai số dấu phẩy động.
      const [whole, fraction = ''] = digits.split(/[.,]/);
      const scaled = BigInt(whole + fraction) * BigInt(multiplier);
      const divisor = 10n ** BigInt(fraction.length);
      if (scaled % divisor !== 0n) return amountError('format');
      value = Number(scaled / divisor);
    } else return amountError('format');
  } else {
    const parsed = parseVnd(digits);
    if (!parsed.ok) return amountError(parsed.error);
    value = parsed.value;
  }
  if (value > MAX_INPUT_VND) return amountError('too_large');
  const parsed = parseVnd(String(value));
  return parsed.ok ? parsed : amountError(parsed.error);
}

function suggestions(state) {
  const pending = state.plan.plannedItems.some(({ status }) => status === 'pending' || status === 'confirmed');
  return [
    state.budget.status === 'ok' ? 'Hôm nay tiêu được bao nhiêu?' : 'Tại sao còn 0 đ/ngày?',
    `Thử chi ${formatVnd(800_000)}`,
    pending ? 'Còn khoản nào chưa trả?' : 'Thử khoản chi thế nào?',
    state.goal ? 'Mục tiêu hiện tại thế nào?' : 'Lập lộ trình mục tiêu thế nào?',
  ];
}

function budgetAnswer(budget) {
  const description = describeBudget(budget);
  return {
    text: `${formatPerDay(budget.perDay)}. ${description.headline}. ${description.detail}`,
    metrics: { ...budget, ...description, perDayText: formatPerDay(budget.perDay) },
  };
}

/**
 * Chỉ đọc snapshot từ store; không lưu, không phụ thuộc DOM hay gọi API.
 * Trả {intent, text, suggestions, metrics?, action?, actions?, error?}. actions có khi phải hỏi lại người dùng
 * chọn một trong nhiều mức giá.
 * metrics giữ số nguyên từ bộ tính; mọi số tiền trong text dùng formatVnd.
 */
export function answerUserQuery(question, state) {
  const query = normalize(typeof question === 'string' ? question : '');
  const reply = (intent, result) => ({ intent, ...result, suggestions: suggestions(state) });
  // "lãi" và "lại" bỏ dấu đều thành "lai": xét câu gốc trước, gõ không dấu thì câu có "mua" là hỏi mua.
  const raw = typeof question === 'string' ? question.normalize('NFC').toLowerCase() : '';
  const asksInterest = raw.includes('lãi') || (/\blai\b/.test(query) && !/mua|sam\b/.test(query));

  // Mục tiêu và thanh toán đứng trước từ "mua" để không bị hiểu thành thử giá.
  if (/muc tieu|lo trinh|tiet kiem/.test(query) && !asksInterest && !/so sanh/.test(query)) {
    if (!state.goal) return reply('goal', {
      text: 'Lập mục tiêu và số đã dành, rồi tính ngược từ thu nhập, chi thiết yếu, dự phòng mỗi kỳ '
        + 'và các khoản tùy chọn để xem mỗi tháng dành được bao nhiêu, cần bao nhiêu tháng. '
        + 'Chọn phương án và chốt lộ trình; số dư và số đã dành thực tế không đổi.',
      action: { type: 'START_GOAL', label: 'Lập lộ trình mục tiêu' },
    });
    const { result, selected, milestones } = state.goal;
    const option = selected ? describeOption(selected, result) : null;
    return reply('goal', {
      text: [`Mục tiêu ${state.plan.goal.name}: ${formatVnd(result.target)}.`,
        `Đã dành ${formatVnd(result.saved)}, còn cần ${formatVnd(result.remaining)}.`,
        ...(selected ? [`Phương án ${optionTitle(selected)}: ${option.saving}. ${option.time}. ${option.gap}`,
          ...milestones.map(describeMilestone)] : ['Chưa chọn phương án.']),
      ].join(' '),
      action: { type: 'NAVIGATE', page: 'goal', label: 'Xem trang Mục tiêu' },
    });
  }

  if (/chua tra|chua thanh toan|thanh toan|sap chi|khoan nao|chot ke hoach/.test(query)) {
    // Số còn phải trả tính từ giao dịch liên kết, giống Tổng quan.
    const payments = summarizePayments(state.plan);
    const items = state.plan.plannedItems.filter(({ id, status }) => (
      (status === 'pending' || status === 'confirmed') && payments[id].remaining > 0));
    const describe = ({ id, name }) => {
      const { paid, remaining } = payments[id];
      return `${name}: ${formatVnd(remaining)}${paid > 0 ? ` (đã trả ${formatVnd(paid)})` : ''}`;
    };
    return reply('payments', {
      text: (items.length ? `Khoản chưa trả: ${items.map(describe).join('; ')}.`
        : 'Không còn khoản sắp chi chưa trả.')
        + ' Chốt kế hoạch chưa trừ số dư. Với khoản muốn mua đã chốt, bấm "Ghi nhận thanh toán", nhập số đã trả '
        + 'rồi xác nhận; mỗi lần ghi, số dư giảm đúng một lần. Lần ghi đã xác nhận không ghi thêm lần nữa.',
      action: { type: 'NAVIGATE', page: 'overview', label: 'Về trang Tổng quan' },
    });
  }

  if (asksInterest || /so sanh.*tiet kiem/.test(query)) return reply('savings', {
    text: 'Bảng so sánh không tính lãi, lãi đơn và lãi kép chỉ để xem, không lưu. '
      + 'Lãi suất tháng bằng lãi suất năm chia cho 100 rồi chia cho 12. '
      + 'Mỗi tháng tính lãi từ tiền đầu tháng, ghi nhận lãi, rồi mới cộng khoản góp cuối tháng; '
      + 'khoản góp chỉ sinh lãi từ tháng sau. Lãi đơn tính trên gốc, lãi kép tính cả lãi tích lũy. '
      + 'Kết quả hiển thị làm tròn đến đồng; xét đạt mục tiêu bằng tổng cuối tháng chính xác. '
      + 'Mở lộ trình mục tiêu, chọn so sánh gửi tiết kiệm cho một phương án.',
    action: state.goal ? { type: 'NAVIGATE', page: 'goal', label: 'Xem trang Mục tiêu' }
      : { type: 'START_GOAL', label: 'Lập lộ trình mục tiêu' },
  });

  if (/thiet lap|(?:doi|sua|nhap|cap nhat).*so du|quy du phong/.test(query)) return reply('settings', {
    text: 'Vào Thiết lập để nhập số dư thực tế và quỹ dự phòng muốn giữ. '
      + 'Xem trước mức chi mỗi ngày rồi lưu số liệu đã khai báo.',
    action: { type: 'NAVIGATE', page: 'settings', label: 'Mở Thiết lập' },
  });

  // Naive Bayes chặn câu nhờ làm thay hoặc phủ định, và nhận ra câu thử chi, hỏi ngân sách viết theo kiểu khác.
  const model = detectIntent(question);
  if (model.blocked) return reply('help', {
    text: 'Fishstream không chuyển tiền, đặt hàng hay tự thay đổi kế hoạch thay bạn. Tôi có thể mô phỏng một '
      + `khoản mua, ví dụ "Nếu mua tai nghe ${formatVnd(800_000)} thì sao?", hoặc giải thích ngân sách hiện tại.`,
    classifier: model.intent,
  });

  if (model.intent === 'simulate' || /mua|thu\b|khoan chi|chi\s+[+\-−\d]|\bgia\b/.test(query)) {
    const amount = extractAmountFromQuery(question);
    const name = extractItemName(question);
    // Chỉ thêm tên khi đọc được, để bảng thử dùng tên tự đặt khi câu không nêu món.
    const trialAction = (label, priceText) => ({ type: 'OPEN_TRIAL', label, priceText, ...(name ? { name } : {}) });
    if (amount.error === 'multiple') return reply('trial', {
      text: amount.message, error: amount.error,
      actions: amount.values.map((value) => trialAction(`Thử ${name ?? 'khoản này'} ${formatVnd(value)}`, String(value))),
    });
    if (!amount.ok) return reply('trial', {
      text: amount.error === 'empty' && name
        ? `Bạn muốn thử ${name} với giá bao nhiêu? Nhập kèm số tiền, ví dụ ${formatVnd(800_000)}.` : amount.message,
      error: amount.error,
      ...(amount.error === 'empty' ? { action: trialAction('Mở bảng Thử khoản chi', '') } : {}),
    });
    if (amount.value === 0) return reply('trial', {
      text: `Giá 0 đ không làm kế hoạch thay đổi. Nhập mức giá lớn hơn 0, ví dụ ${formatVnd(800_000)}.`,
      error: 'zero',
    });
    const draft = startNewItem(state.plan, { id: '__chat_preview__', name: 'Khoản hỏi thử', amount: amount.value });
    const { trial } = evaluateDraft(state.plan, draft);
    const answer = budgetAnswer(trial);
    return reply('trial', {
      ...answer,
      text: `Nếu ${name ? `mua ${name}` : 'thêm khoản'} ${formatVnd(amount.value)}: ${answer.text} `
        + 'Đây là thử trên bản nháp, kế hoạch chưa đổi.',
      action: trialAction('Mở bảng thử ' + formatVnd(amount.value), String(amount.value)),
    });
  }

  if (model.intent === 'explain' || /hom nay|moi ngay|\/ngay|bao nhieu|so du|cach tinh|ngan sach|du phong/.test(query)) {
    const b = state.budget;
    const answer = budgetAnswer(b);
    const steps = [
      `Số dư thực tế: ${formatVnd(b.balance)}`,
      `Trừ dự kiến trong kỳ: ${formatVnd(b.expected)}`,
      `Còn trước dự phòng: ${formatVnd(b.beforeReserve)}`,
      `Trừ dự phòng muốn giữ: ${formatVnd(b.reserve)}`,
      `Có thể chia cho chi thêm: ${formatVnd(b.available)}`,
      `Số ngày, tính cả hôm nay: ${b.days}`,
      `Mức mỗi ngày, làm tròn xuống, thấp nhất ${formatVnd(0)}: ${formatPerDay(b.perDay)}`,
    ];
    return reply('budget', {
      ...answer, text: `${answer.text}\n${steps.join('\n')}`,
      action: { type: 'NAVIGATE', page: 'overview', label: 'Về trang Tổng quan' },
    });
  }

  return reply('help', {
    text: 'Fishstream giúp xem ngân sách mỗi ngày, thử khoản chi, theo dõi khoản chưa trả, '
      + 'ghi nhận thanh toán, lập lộ trình mục tiêu và so sánh lãi tiết kiệm. '
      + 'Tôi giải thích từ số liệu kế hoạch hiện tại; hỏi thử không tự trừ tiền hay lưu kế hoạch. '
      + 'Bạn có thể chọn một trong bốn câu hỏi gợi ý.',
  });
}
