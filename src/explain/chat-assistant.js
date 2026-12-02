import { formatVnd, MAX_INPUT_VND, parseVnd } from '../core/money.js';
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
 * Đọc số tiền đầu tiên; không đọc một phần của số sai thành giá hợp lệ.
 * Không có số: error='empty'; sai số: error theo parseVnd, kèm thông báo.
 * @returns {{ok: true, value: number} | {ok: false, error: string, message: string}}
 */
export function extractAmountFromQuery(text) {
  if (typeof text !== 'string') return amountError('format');
  const input = normalize(text);
  const match = /[+\-−]?\s*\d[\d.,]*(?:\s*(?:nghin|ngan|trieu|ty|tr|k|vnd|d)(?![a-z]))?/.exec(input);
  if (!match) return amountError('empty');
  const token = match[0].trim();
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
 * Trả {intent, text, suggestions, metrics?, action?, error?}.
 * metrics giữ số nguyên từ bộ tính; mọi số tiền trong text dùng formatVnd.
 */
export function answerUserQuery(question, state) {
  const query = normalize(typeof question === 'string' ? question : '');
  const reply = (intent, result) => ({ intent, ...result, suggestions: suggestions(state) });

  // Mục tiêu và thanh toán đứng trước từ "mua" để không bị hiểu thành thử giá.
  if (/muc tieu|lo trinh|tiet kiem/.test(query) && !/lai|so sanh/.test(query)) {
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
    const items = state.plan.plannedItems.filter(({ status }) => status === 'pending' || status === 'confirmed');
    return reply('payments', {
      text: (items.length ? `Khoản chưa trả: ${items.map(({ name, amount }) => `${name}: ${formatVnd(amount)}`).join('; ')}.`
        : 'Không còn khoản sắp chi chưa trả.')
        + ' Chốt kế hoạch chưa trừ số dư. Với khoản muốn mua đã chốt, bấm "Ghi nhận đã thanh toán" '
        + 'và xác nhận khi đã trả đủ; số dư mới giảm đúng một lần. Khoản đã thanh toán không ghi thêm lần nữa.',
      action: { type: 'NAVIGATE', page: 'overview', label: 'Về trang Tổng quan' },
    });
  }

  if (/lai|so sanh.*tiet kiem/.test(query)) return reply('savings', {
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

  if (/mua|thu\b|khoan chi|chi\s+[+\-−\d]/.test(query)) {
    const amount = extractAmountFromQuery(question);
    if (!amount.ok) return reply('trial', {
      text: amount.message, error: amount.error,
      ...(amount.error === 'empty' ? {
        action: { type: 'OPEN_TRIAL', label: 'Mở bảng Thử khoản chi', priceText: '' },
      } : {}),
    });
    const draft = startNewItem(state.plan, { id: '__chat_preview__', name: 'Khoản hỏi thử', amount: amount.value });
    const { trial } = evaluateDraft(state.plan, draft);
    const answer = budgetAnswer(trial);
    return reply('trial', {
      ...answer, text: `Nếu thêm khoản ${formatVnd(amount.value)}: ${answer.text} Đây là thử trên bản nháp, kế hoạch chưa đổi.`,
      action: { type: 'OPEN_TRIAL', label: 'Mở bảng thử ' + formatVnd(amount.value), priceText: String(amount.value) },
    });
  }

  if (/hom nay|moi ngay|\/ngay|bao nhieu|so du|cach tinh|ngan sach|du phong/.test(query)) {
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
      + 'ghi nhận đã thanh toán, lập lộ trình mục tiêu và so sánh lãi tiết kiệm. '
      + 'Tôi giải thích từ số liệu kế hoạch hiện tại; hỏi thử không tự trừ tiền hay lưu kế hoạch. '
      + 'Bạn có thể chọn một trong bốn câu hỏi gợi ý.',
  });
}
