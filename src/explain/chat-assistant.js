import { answerMealChat, mealChatIntent } from '../assistant/meal-chat.js';
import { detectIntent } from '../assistant/intent.js';
import { summarizePayments } from '../core/ledger.js';
import { formatVnd, MAX_INPUT_VND, parseVnd } from '../core/money.js';
import { parseName } from '../core/name.js';
import { evaluateDraft, startNewItem } from '../simulation/draft.js';
import {
  describeMilestone, describeOption, describeProgressMilestone, describeReach, optionTitle,
} from './goal-templates.js';
import { describeBudget, formatDate, formatPerDay } from './templates.js';

const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replaceAll('đ', 'd');

function amountError(error, phrase = '') {
  const message = error === 'empty' ? 'Hãy nhập kèm số tiền muốn thử.'
    : error === 'too_large' ? `Giá quá lớn. Mức cao nhất là ${formatVnd(MAX_INPUT_VND)}.`
      : error === 'unclear' ? `Tôi chưa chắc cách đọc giá "${phrase}". Nhập lại giá bằng chữ số, ví dụ `
        + `${formatVnd(6_500_000)} hoặc 6,5 triệu.`
        : `Giá chưa đúng. Nhập số tiền nguyên, không âm, ví dụ ${formatVnd(800_000)}.`;
  return { ok: false, error, message };
}

/**
 * Bỏ dấu và đưa về chữ thường mà giữ đúng vị trí từng ký tự, để vị trí tìm thấy trong bản đã bỏ dấu
 * dùng được để cắt tên món trong câu gốc. lower giữ dấu, cho các từ mà bỏ dấu sẽ trùng nhau ("bán", "bàn").
 */
function foldWithPositions(text) {
  const chars = [...text.normalize('NFC')];
  const folded = chars.map((char) => {
    const base = [...char.normalize('NFD')][0].toLowerCase();
    if (base === 'đ') return 'd';
    return base.length === 1 ? base : ' ';
  }).join('');
  const lower = chars.map((char) => {
    const small = char.toLowerCase();
    return small.length === 1 ? small : ' ';
  }).join('');
  return { chars, folded, lower };
}

const NUMBER = /(?<![a-z\d])(?:([+\-−])\s*)?(\d(?:[\d.,]*\d)?)/g;
const NUMBER_AT = /\s*(\d(?:[\d.,]*\d)?)/y;
const UNIT_AT = /\s*(ty|trieu|tr|tram|nghin|ngan|k)(?![a-z])/y;
const THOUSAND_AT = /\s*(?:nghin|ngan|k)(?![a-z])/y;
const HALF_AT = /\s*ruoi(?![a-z])/y;
// Không nhận "đồng" vì trùng "đồng hồ" ("mua 2 đồng hồ").
const CURRENCY_AT = /\s*(?:vnd|d)(?![a-z])/y;
// Số lẻ cuối cụm ("2 triệu 3") chỉ là phần lẻ của giá khi sau nó là hết câu, dấu câu hoặc từ nối.
const AFTER_TAIL = /\s*(?:$|[^\sa-z\d]|(?:vnd|dong|d|thi|nhe|nha|nhi|duoc|co|khong|hay|hoac|voi|ma|xem|roi|giup|thu|a|vay|ha|ok)(?![a-z]))/y;
// Còn sau nó là từ chỉ số lượng, thời gian ("300k 2 cái") thì số đó không thuộc về giá.
const COUNT_AT = /\s*(?:cai|chiec|quyen|cuon|doi|bo|cay|hop|goi|thung|ly|coc|chai|lon|dia|suat|phan|mon|ve|nguoi|ngay|tuan|thang|nam|ky|lan|gio|phut|tuoi|%)(?![a-z])/y;
// Giá viết bằng chữ ngay sau cụm số ("1 triệu hai trăm"): chưa đọc được, phải hỏi lại.
const WORD_AMOUNT_AT = /\s*(?:(?:mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|linh|le)\s+(?:tram|muoi|chuc|nghin|ngan|trieu|le|linh)|tram|muoi|chuc|le|linh|ruoi)(?![a-z])/y;
const NEXT_WORD_AT = /\s*[a-z]+/y;
const LEVEL = { ty: 1e9, trieu: 1e6, tr: 1e6, nghin: 1e3, ngan: 1e3, k: 1e3 };
const PRICE_CUE = /(?:gia|chi|het|tam|khoang|mat|tra)\s*(?:la\s*)?$/;

/**
 * Đọc trọn một cụm giá bắt đầu ở match, gồm cả cách nói nhiều phần: "15 triệu 500 nghìn", "6 triệu rưỡi",
 * "2 triệu 3" (2.300.000 đ), "1tr5", "1 triệu 2 trăm". Không lấy phần đầu rồi bỏ phần sau: cụm đọc không
 * chắc thì trả error='unclear'.
 * @returns {{start: number, end: number, result: object | null}} result null: số này thuộc về tên món.
 */
function readPrice(folded, match) {
  const [, sign, firstDigits] = match;
  const start = match.index;
  let end = start + match[0].length;
  const at = (pattern, from) => {
    pattern.lastIndex = from;
    const found = pattern.exec(folded);
    return found && { found, next: pattern.lastIndex };
  };
  const done = (result) => ({ start, end, result });
  const unclear = (to) => {
    end = to;
    return done({ ok: false, error: 'unclear' });
  };

  let total = 0;
  let level = Infinity;
  let parts = 0;
  let digits = firstDigits;
  let afterDigits = end;
  let tail = null;
  for (;;) {
    const unit = at(UNIT_AT, afterDigits);
    if (!unit) {
      tail = parts > 0 ? { digits, afterDigits } : null;
      break;
    }
    let { next } = unit;
    let amount;
    let unitLevel;
    if (unit.found[1] === 'tram') {
      // "2 trăm nghìn"; sau "triệu" thì "2 trăm" là 200.000 đ. "5 trăm" đứng riêng không rõ đồng hay nghìn.
      const thousand = at(THOUSAND_AT, next);
      if (thousand) next = thousand.next;
      if (!/^[1-9]$/.test(digits) || (!thousand && level !== 1e6)) return unclear(next);
      amount = Number(digits) * 100_000;
      unitLevel = 1e5;
    } else {
      unitLevel = LEVEL[unit.found[1]];
      const parsed = parseAmountToken(`${digits}${unit.found[1]}`);
      if (!parsed.ok) {
        end = next;
        return done(parsed);
      }
      amount = parsed.value;
    }
    // Bậc không giảm ("850k 1,1 triệu"): phần sau là một giá khác.
    if (unitLevel >= level) break;
    // Số thập phân chỉ đứng ở phần đầu ("1,5 triệu 200 nghìn"); "1 triệu 2,5 trăm" thì hỏi lại.
    if (parts > 0 && /[.,]/.test(digits)) return unclear(next);
    total += amount;
    level = unitLevel;
    parts += 1;
    end = next;
    const more = at(NUMBER_AT, end);
    if (!more) break;
    digits = more.found[1];
    afterDigits = more.next;
  }

  if (parts === 0) {
    // Số trần: nhỏ hơn 1.000 mà không có "đ", không đứng sau "giá", "chi"... thì là một phần tên món.
    const currency = at(CURRENCY_AT, end);
    if (currency) end = currency.next;
    else if (/[a-z]/.test(folded[end] ?? '')) return done(null);
    const cue = PRICE_CUE.test(folded.slice(0, start).trimEnd());
    if (!(sign || currency || cue || Number(firstDigits.replace(/[^\d]/g, '')) >= 1000)) return done(null);
    return done(sign ? { ok: false, error: 'format' } : parseAmountToken(firstDigits));
  }

  // Phần đầu là số thập phân mà còn phần lẻ hay "rưỡi" ("1,5 triệu 3"): không rõ, hỏi lại.
  const decimal = /[.,]/.test(firstDigits);
  if (tail && !at(COUNT_AT, tail.afterDigits)) {
    // Phần lẻ chỉ đọc sau tỷ, triệu, nghìn; "1 triệu 2 trăm 5" thì hỏi lại.
    if (decimal || !/^\d{1,3}$/.test(tail.digits) || !at(AFTER_TAIL, tail.afterDigits) || level === 1e5) {
      // Kèm từ ngay sau để câu hỏi lại trích đủ chỗ chưa rõ ("2 triệu 3 rưỡi").
      return unclear(at(NEXT_WORD_AT, tail.afterDigits)?.next ?? tail.afterDigits);
    }
    total += Number(tail.digits) * level / 10 ** tail.digits.length;
    end = tail.afterDigits;
  } else if (!tail) {
    const half = at(HALF_AT, end);
    if (half && decimal) return unclear(half.next);
    if (half) {
      total += level / 2;
      end = half.next;
    }
  }
  const currency = at(CURRENCY_AT, end);
  if (currency) end = currency.next;
  const words = at(WORD_AMOUNT_AT, end);
  if (words) return unclear(words.next);
  if (sign) return done({ ok: false, error: 'format' });
  if (total > MAX_INPUT_VND) return done({ ok: false, error: 'too_large' });
  const parsed = parseVnd(String(total));
  return done(parsed.ok ? parsed : { ok: false, error: parsed.error });
}

/** Các cụm giá theo thứ tự trong câu; bỏ qua số thuộc tên món ("iPhone 15", "128GB", "20000mAh"). */
function findPriceTokens(folded) {
  const tokens = [];
  NUMBER.lastIndex = 0;
  for (let match = NUMBER.exec(folded); match; match = NUMBER.exec(folded)) {
    const token = readPrice(folded, match);
    NUMBER.lastIndex = Math.max(token.end, match.index + match[0].length);
    if (token.result) tokens.push(token);
  }
  return tokens;
}

/**
 * Đọc một số tiền trong câu; không đọc một phần của số sai thành giá hợp lệ.
 * Không có giá: error='empty'; nhiều mức giá khác nhau: error='multiple' kèm values;
 * cách nói giá chưa đọc chắc được: error='unclear'; sai số: error theo parseVnd, kèm thông báo.
 * @returns {{ok: true, value: number} | {ok: false, error: string, message: string, values?: number[]}}
 */
export function extractAmountFromQuery(text) {
  if (typeof text !== 'string') return amountError('format');
  const { chars, folded } = foldWithPositions(text);
  const tokens = findPriceTokens(folded);
  if (tokens.length === 0) return amountError('empty');
  const bad = tokens.find(({ result }) => !result.ok);
  if (bad) return amountError(bad.result.error, chars.slice(bad.start, bad.end).join('').trim());
  const results = tokens.map(({ result }) => result);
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
  // Bỏ lời trích trước; tên đặt trong ngoặc kép ("Thử khoản ‘bàn học’ giá 850k") được lấy nguyên văn.
  const { outer } = withoutCitations(text);
  for (const { inner } of quotedParts(outer)) {
    const name = cleanName(inner);
    if (name) return name;
  }
  const { chars, folded, lower } = foldWithPositions(outer);
  const tokens = findPriceTokens(folded);
  const cut = (start) => cleanName(chars.slice(start, nameEnd(folded, lower, tokens, start)).join(''));
  NAME_VERB.lastIndex = 0;
  const verb = NAME_VERB.exec(folded);
  if (verb) {
    const name = cut(skipLead(lower, verb.index + verb[0].length));
    if (name) return name;
  }
  // Không có "mua", hoặc sau "mua" không có tên ("Thử xem mua thì sao?"): nhận "<tên> giá <số>",
  // "<tên> có nơi bán <số>" ở đầu câu, sau các từ đệm như "Mình đang phân vân giữa".
  const start = skipLead(lower, 0);
  const end = nameEnd(folded, lower, tokens, start);
  HEAD_STOP.lastIndex = end;
  HEAD_STOP_MARKED.lastIndex = end;
  if (!HEAD_STOP.test(folded) && !HEAD_STOP_MARKED.test(lower)) return null;
  return cut(start);
}

const NAME_VERB = /(?:^|[^a-z])(?:mua|sam|chi cho|tieu cho)\s+/g;
// Tên dừng trước giá hoặc các từ sau. Từ cần có dấu ("bán" khác "bàn", "ở" khác "ô") xét trên bản giữ dấu.
const NAME_STOP = /\s*(?:(?:voi\s+)?gia\b|co\s+gia\b|co\s+(?:noi|cho|shop|tiem|cua hang|web|trang)\s+ban\b|khoang\b|tam\b|het\b|thi\b|duoc\s+khong|co\s+nen|nhe\b|\?|,|\.\s|!|$)/g;
const NAME_STOP_MARKED = /\s+(?:đang bán|bán|ở|trên|tại)(?=\s|$|[,.!?:])/gu;
const HEAD_STOP = /\s*(?:(?:voi\s+)?gia|co\s+gia|co\s+(?:noi|cho|shop|tiem|cua hang|web|trang)\s+ban)(?![a-z])/y;
const HEAD_STOP_MARKED = /\s+(?:đang bán|bán|ở|trên|tại)(?=\s|$|[,.!?:])/uy;
// Từ đệm đứng trước tên món.
const LEAD = /\s*(?:nếu|mình|tôi|em|tớ|tui|đang|định|muốn|phân vân|cân nhắc|giữa|thử|xem|khoản|món|cho|hỏi|nên|có|chọn|so sánh|một|1|cái|chiếc|đôi|là|vậy|ơi|thấy|giúp|hãy)(?=\s)/uy;
// Đọc ra chỉ có từ chung chung thì không phải tên món.
const FILLER_NAME = /^(?:chi|khoan|khoan chi|khoan nay|mon nay|cai nay|nay|no|do|gi|thu|them|chi them|tieu them|tien)$/;

function skipLead(lower, start) {
  let position = start;
  for (LEAD.lastIndex = position; LEAD.test(lower); LEAD.lastIndex = position) position = LEAD.lastIndex;
  while (lower[position] === ' ') position += 1;
  return position;
}

function nameEnd(folded, lower, tokens, start) {
  let end = tokens.find((token) => token.start >= start)?.start ?? folded.length;
  for (const [pattern, text] of [[NAME_STOP, folded], [NAME_STOP_MARKED, lower]]) {
    pattern.lastIndex = start;
    const match = pattern.exec(text);
    if (match && match.index < end) end = match.index;
  }
  return end;
}

function cleanName(text) {
  const name = text.trim()
    .replace(/^(?:(?:một|1|cái|chiếc|bộ|đôi)\s+)+/i, '')
    .replace(/^["'“”‘’«]+|["'“”‘’».,:;!?]+$/g, '')
    .trim();
  if (FILLER_NAME.test(normalize(name))) return null;
  const parsed = parseName(name);
  return parsed.ok ? parsed.value : null;
}

const QUOTED = /“([^“”]+)”|‘([^‘’]+)’|"([^"]+)"|'([^']+)'|«([^«»]+)»/gu;
const SALE_VERB = /(?:^|\s)(?:mua|sắm|bán|hết)(?=\s|$|[,.!?])/u;

function quotedParts(text) {
  return [...text.matchAll(QUOTED)].map((match) => ({ inner: match.slice(1).find((part) => part !== undefined) }));
}

/** Đoạn trong ngoặc có giá hoặc yêu cầu thao tác được xem là lời trích. */
function isCitation(quoted) {
  const { folded, lower } = foldWithPositions(quoted);
  return findPriceTokens(folded).length > 0 || SALE_VERB.test(lower)
    || detectIntent(quoted).intent === 'meal_replan' || Boolean(mealChatIntent(quoted));
}

/** Câu sau khi bỏ các lời trích; cited là số đoạn đã bỏ. Tên món trong ngoặc được giữ. */
function withoutCitations(text) {
  let cited = 0;
  const outer = text.replace(QUOTED, (whole, ...groups) => {
    if (!isCitation(groups.slice(0, 5).find((part) => part !== undefined))) return whole;
    cited += 1;
    return ' ';
  });
  return { outer, cited };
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

function mealReplanAnswer(scope, menu, trial7) {
  if (scope !== 'trial7') return {
    text: 'Bạn muốn đổi một bữa cụ thể hay xếp lại các bữa còn lại theo kỳ thử 7 ngày? '
      + 'Nếu muốn dùng kỳ thử, hãy nói “Xếp lại các bữa còn lại cho vừa ngân sách 7 ngày”.',
  };
  if (!menu) return {
    text: 'Bạn cần lập Thực đơn để có các bữa có thể điều chỉnh. Sau đó mở Thử ngân sách 7 ngày, '
      + 'nhập hạn mức và ngày bắt đầu, bấm Thử rồi hỏi lại.',
    action: { type: 'NAVIGATE', page: 'menu', label: 'Mở Thực đơn' },
  };
  if (!trial7) return {
    text: 'Cần có kỳ thử 7 ngày đang mở. Hãy nhập hạn mức và ngày bắt đầu, bấm Thử, rồi hỏi lại ngay tại màn đó.',
    action: { type: 'NAVIGATE', page: 'trial7', label: 'Mở Thử ngân sách 7 ngày' },
  };
  return {
    text: `Dùng kỳ thử đang mở với hạn mức ${formatVnd(trial7.limit)}, bắt đầu ngày ${formatDate(trial7.startDate)}. `
      + 'Bấm để xem đề xuất cho các bữa còn lại. Thực đơn chỉ được cập nhật khi bạn bấm Áp dụng.',
    action: { type: 'OPEN_TRIAL7_REPLAN', label: 'Xem đề xuất điều chỉnh bữa còn lại', trial7 },
  };
}

/**
 * Chỉ đọc snapshot từ store; không lưu, không phụ thuộc DOM hay gọi API.
 * Trả {intent, text, suggestions, metrics?, action?, actions?, error?}. actions có khi phải hỏi lại người dùng
 * chọn một trong nhiều mức giá.
 * metrics giữ số nguyên từ bộ tính; mọi số tiền trong text dùng formatVnd.
 */
export function answerUserQuery(question, state, {
  trial7 = null, communication = 'detailed', mealRequest = null, menuCatalog,
} = {}) {
  const reply = (intent, result) => ({ intent, ...result, suggestions: suggestions(state) });
  // Xét mục đích của cả câu trước mọi từ khóa: lời trích trong ngoặc ("đề bài có câu ‘mua 3 quyển vở hết 45k’")
  // không phải khoản của người dùng, nên tên, giá và từ khóa chỉ đọc từ phần còn lại.
  const { outer, cited } = withoutCitations(typeof question === 'string' ? question : '');
  const query = normalize(outer);
  const explicitMeal = mealChatIntent(outer);
  const model = detectIntent(mealRequest || explicitMeal
    ? outer.replace(/không cần tránh/giu, 'không tránh') : outer);
  if (model.reason === 'citation' || (cited > 0 && findPriceTokens(foldWithPositions(outer).folded).length === 0)) {
    return reply('help', {
      text: 'Có vẻ đây là đề bài hoặc nội dung trích dẫn, không phải khoản bạn định mua, nên tôi không mô phỏng. '
        + 'Fishstream chỉ thử khoản chi của bạn và giải thích ngân sách hiện tại; tôi không giải bài tập. '
        + `Nếu muốn thử một khoản, gõ tên và giá không kèm ngoặc, ví dụ "Thử mua tai nghe ${formatVnd(800_000)}".`,
      classifier: model.intent,
    });
  }
  const genericReplan = model.intent === 'meal_replan' && !explicitMeal;
  if (!model.blocked && model.scope !== 'trial7' && menuCatalog && !genericReplan) {
    const meal = answerMealChat(outer, state.plan, { previous: mealRequest, extractAmount: extractAmountFromQuery, menuCatalog });
    if (meal) return { ...meal, suggestions: suggestions(state) };
  }
  if (model.intent === 'meal_replan') {
    if (model.blocked) return reply('help', {
      text: 'Khi muốn xếp lại bữa, bạn có thể yêu cầu xem đề xuất theo kỳ thử 7 ngày.',
    });
    return reply('meal_replan', {
      ...mealReplanAnswer(model.scope, state.plan.menu, trial7),
      ...(model.scope === null && /\b(?:doi|thay) mon\b/.test(query) ? { mealRequest: { kind: 'meal_swap' } } : {}),
    });
  }
  if (model.reason === 'defer') return reply('help', {
    text: 'Chat chưa hỗ trợ dời khoản mua sang kỳ sau. Tôi không mô phỏng mua ngay và kế hoạch không đổi. '
      + 'Bảng thử chỉ tính kỳ hiện tại; khoản đã có trong kế hoạch thì bạn tự sửa hoặc xóa ở trang Tổng quan.',
    classifier: model.intent,
  });
  // "lãi" và "lại" bỏ dấu đều thành "lai": xét câu gốc trước, gõ không dấu thì câu có "mua" là hỏi mua.
  const raw = outer.normalize('NFC').toLowerCase();
  const asksInterest = raw.includes('lãi') || (/\blai\b/.test(query) && !/mua|sam\b/.test(query));

  // Mục tiêu và thanh toán đứng trước từ "mua" để không bị hiểu thành thử giá.
  if (/muc tieu|lo trinh|tiet kiem/.test(query) && !asksInterest && !/so sanh/.test(query)) {
    if (!state.goal) return reply('goal', {
      text: 'Lập mục tiêu và số đã dành, rồi tính ngược từ thu nhập, chi thiết yếu, dự phòng mỗi kỳ '
        + 'và các khoản tùy chọn để xem mỗi tháng dành được bao nhiêu, cần bao nhiêu tháng. '
        + 'Chọn phương án và chốt lộ trình; số dư và số đã dành thực tế không đổi.',
      action: { type: 'START_GOAL', label: 'Lập lộ trình mục tiêu' },
    });
    const { result, selected, milestones, progress } = state.goal;
    const option = selected ? describeOption(selected, result) : null;
    // Có tiến độ thì dùng số đã dành thực tế (gồm các lần ghi nhận) và mốc dự kiến theo số thực tế.
    const saved = progress?.saved ?? result.saved;
    const remaining = progress?.remaining ?? result.remaining;
    return reply('goal', {
      text: [`Mục tiêu ${state.plan.goal.name}: ${formatVnd(result.target)}.`,
        `Đã dành ${formatVnd(saved)}, còn cần ${formatVnd(remaining)}.`,
        ...(selected ? [`Phương án ${optionTitle(selected)}: ${option.saving}. ${option.time}. ${option.gap}`,
          ...(progress ? [`${describeReach(progress)}.`, ...progress.milestones.map(describeProgressMilestone)]
            : milestones.map(describeMilestone))] : ['Chưa chọn phương án.']),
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

  // Chặn câu nhờ làm thay hoặc phủ định; Naive Bayes nhận ra câu thử chi, hỏi ngân sách viết theo kiểu khác.
  if (model.blocked) return reply('help', {
    text: 'Fishstream không chuyển tiền, đặt hàng hay tự thay đổi kế hoạch thay bạn. Tôi có thể mô phỏng một '
      + `khoản mua, ví dụ "Nếu mua tai nghe ${formatVnd(800_000)} thì sao?", hoặc giải thích ngân sách hiện tại.`,
    classifier: model.intent,
  });

  const amount = extractAmountFromQuery(outer);
  if (model.intent === 'simulate' || /mua|thu\b|khoan chi|chi\s+[+\-−\d]|\bgia\b/.test(query)) {
    const name = extractItemName(outer);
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
    // Câu có giá chưa đọc chắc được thì hỏi lại trước, không trả số ngân sách.
    if (amount.error === 'unclear') return reply('budget', { text: amount.message, error: amount.error });
    const b = state.budget;
    const answer = budgetAnswer(b);
    const steps = communication === 'brief' && !/cach tinh|tung buoc/.test(query) ? [] : [
      `Số dư thực tế: ${formatVnd(b.balance)}`,
      `Trừ dự kiến trong kỳ: ${formatVnd(b.expected)}`,
      `Còn trước dự phòng: ${formatVnd(b.beforeReserve)}`,
      `Trừ dự phòng muốn giữ: ${formatVnd(b.reserve)}`,
      `Có thể chia cho chi thêm: ${formatVnd(b.available)}`,
      `Số ngày, tính cả hôm nay: ${b.days}`,
      `Mức mỗi ngày, làm tròn xuống, thấp nhất ${formatVnd(0)}: ${formatPerDay(b.perDay)}`,
    ];
    return reply('budget', {
      ...answer, text: [answer.text, ...steps].join('\n'),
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
