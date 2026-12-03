import { addDays, toUtcDay } from '../core/dates.js';
import { MAX_MENU_DAYS, MAX_PEOPLE } from '../core/menu.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';

const fold = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
const PLAN = /\b(?:lap|len|tao|xay dung)\s+(?:ke hoach\s+)?thuc don\b/;
const SWAP = /\b(?:doi|thay)\s+(?:(?:mon|mon an)\s+(?:cho\s+)?)?(?:(?:mot|1)\s+)?bua\b|\b(?:doi|thay)\s+mon\s+(?:(?:vao\s+)?ngay\b|\d{1,2}\/|\d{4}-)/;
const NEGATED = /\b(?:dung|khong(?: can| muon| nen)?)\s+(?:lap|len|tao|xay dung|doi|thay)\b/;
const SLOT_WORDS = { sang: 'breakfast', trua: 'lunch', toi: 'dinner' };
const SLOT_NAMES = { breakfast: 'sáng', lunch: 'trưa', dinner: 'tối' };
const COUNTS = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10, 'ba muoi': 30, 'ba muoi mot': 31 };
const COUNT = String.raw`([+-]?\d+(?:[.,]\d+)?|${Object.keys(COUNTS).reverse().join('|')})`;
const BARE_COUNT = new RegExp(String.raw`^${COUNT}(?:\s+(?:a|nhe))?[.!]?$`);
const countPattern = (unit) => new RegExp(String.raw`(?<![a-z\d/.-])${COUNT}(?:\s+(?:hay|hoac|den|toi)\s+${COUNT})?\s+${unit}\b`, 'g');
const DURATION = countPattern('ngay');
const PEOPLE = countPattern('nguoi');
const DATE = /(?<![\d/-])(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d+)?)(?![\d/-])/g;
const BUDGET = /\b(?:ngan sach|han muc)\s*[:=]?\s*/;
const NON_TOTAL_BUDGET = /\/\s*(?:nguoi|ngay|bua)|\bmoi\s+(?:nguoi|ngay(?!\s+(?:an|bua)\b)|bua)\b|\d\s*(?:trieu|nghin|k|d)\s+(?:mot|1)\s+(?:nguoi|ngay|bua)\b/;
const PREFERENCES = /\b(khong (?:can )?tranh|khong kieng|khong co (?:mon|nguyen lieu) can tranh|tranh|kieng|khong an|khong dung|loai bo|thich)\b/g;
const NEW_TOPIC = /\b(?:mua|sam|thu khoan chi|so du|du phong|muc tieu|tiet kiem|lai suat|sap xep lai|xep lai)\b/;

export function mealChatIntent(text) {
  const query = fold(text);
  if (NEGATED.test(query)) return null;
  if (PLAN.test(query)) return 'meal_plan';
  if (SWAP.test(query) && !/\bbua con lai\b/.test(query)) return 'meal_swap';
  return null;
}

function countInput(query, pattern, field, max, bare) {
  const values = [...query.matchAll(pattern)].flatMap((match) => match.slice(1).filter(Boolean));
  if (!values.length && bare) {
    const match = BARE_COUNT.exec(query.trim());
    if (match) values.push(match[1]);
  }
  if (!values.length) return {};
  const counts = [...new Set(values.map((value) => COUNTS[value] ?? Number(value)))];
  return { [field]: counts.length === 1 && Number.isInteger(counts[0]) && counts[0] >= 1 && counts[0] <= max
    ? counts[0] : null };
}

function readDate(query, asOf) {
  const dates = [...query.matchAll(DATE)].map(([date]) => date);
  const today = /\b(?:hom nay|ngay mai)\b/.exec(query)?.[0];
  if (today) dates.push(today === 'hom nay' ? asOf : addDays(asOf, 1));
  if (!dates.length) {
    const timing = query.replace(/\b(?:moi|hang) ngay\b/g, '');
    const explicit = /\bbat dau\b|\b(?:ngay|thang)\s+[\d/.-]+|\b(?:tu|vao)\s+(?:ngay|tuan|thang)\b|\b(?:tuan|thang)\s+(?:sau|toi)\b/;
    return explicit.test(timing) ? { date: null } : {};
  }
  const parsed = dates.map((date) => {
    const [first, middle, last] = date.split(/[-/]/);
    const iso = date.includes('-');
    const year = iso ? first : last;
    const month = middle.padStart(2, '0');
    const day = (iso ? last : first).padStart(2, '0');
    if (year && year.length !== 4) return null;
    const suffix = `${month}-${day}`;
    try {
      toUtcDay(`${year ?? '2000'}-${suffix}`);
      return year ? `${year}-${suffix}` : suffix;
    } catch {
      return null;
    }
  });
  return { date: parsed.every((date) => date === parsed[0]) ? parsed[0] : null };
}

function readSlots(query, kind, waiting) {
  const names = String.raw`(?:sang|trua|toi)`;
  const list = String.raw`${names}(?:\s*(?:,|va|hay|hoac|\/|\+)\s*(?:bua\s+)?${names})*`;
  const afterContext = new RegExp(String.raw`\b(?:bua|buoi|an)\s+(?:bua\s+)?(${list})\b`, 'g');
  const bare = new RegExp(String.raw`^(?:chon\s+)?(${list})\s*(?:a|nhe)?[.!?]?$`).exec(query.trim());
  const groups = [...query.matchAll(afterContext)].map((match) => match[1]);
  if (bare && (waiting === 'slots' || !groups.length)) groups.push(bare[1]);
  const slots = [...new Set(groups.flatMap((group) => group.match(/\b(?:sang|trua|toi)\b/g).map((word) => SLOT_WORDS[word])))];
  if (!slots.length) return {};
  const ambiguous = kind === 'meal_swap' ? slots.length > 1 : groups.some((group) => /\b(?:hay|hoac)\b/.test(group));
  return { slots: ambiguous ? null : slots };
}

function readPreferences(query, original, waiting) {
  const cues = [...query.matchAll(PREFERENCES)];
  const fields = {};
  let parameters = query;
  for (const [index, cue] of cues.entries()) {
    const start = cue.index + cue[0].length;
    const next = cues[index + 1];
    const following = query.slice(start, next?.index);
    const stop = /[.!?;]|\s+(?:va\s+)?(?:ngan sach|han muc|moi ngay|bat dau|cho\s+\d+\s+nguoi|an (?:bua )?(?:sang|trua|toi)|giu nguyen)\b/.exec(following);
    const end = start + (stop?.index ?? following.length);
    const field = cue[0] === 'thich' ? 'likes' : 'avoid';
    const names = preferenceNames(original.slice(start, end));
    const none = cue[0].startsWith('khong') && !['khong an', 'khong dung'].includes(cue[0]);
    fields[field] = none && !names.length ? [] : !none && names.length
      ? [...(fields[field] ?? []), ...names] : null;
    parameters = parameters.slice(0, cue.index) + ' '.repeat(end - cue.index) + parameters.slice(end);
  }
  if (!cues.length && ['likes', 'avoid'].includes(waiting) && !/\d|\b(?:nguoi|ngay|bua|ngan sach|han muc)\b/.test(query)) {
    fields[waiting] = /^khong(?: co| can| thich)?[.!]?$/.test(query.trim()) ? [] : preferenceNames(original);
  }
  return { fields, parameters };
}

function preferenceNames(text) {
  return text.split(/[,;+]|\s+và\s+|\s+va\s+/iu)
    .map((name) => name.replace(/\s+(?:(?:giúp|giup)\s+(?:mình|minh|tôi|toi)|nh[eé]|nha|ạ)[.!?]*$/iu, '')
      .replace(/\s+(?:và|va|với|voi)\s*$/iu, '')
      .replace(/^[\s:“”"'‘’]+|[\s:“”"'‘’.!?]+$/gu, ''))
    .filter(Boolean);
}

function listTokens(terms, catalog) {
  const dishes = new Set();
  const ingredients = new Set();
  const unknown = [];
  for (const name of terms) {
    const key = fold(name);
    const matches = catalog.filter((dish) => fold(dish.name) === key || dish.id === key);
    const matchedIngredients = catalog.flatMap((dish) => dish.ingredients.filter((ingredient) => fold(ingredient) === key));
    if (!matches.length && !matchedIngredients.length) unknown.push(name);
    for (const dish of matches) dishes.add(dish.id);
    for (const ingredient of matchedIngredients) ingredients.add(ingredient);
  }
  return { dishes: [...dishes], ingredients: [...ingredients], unknown };
}

function planReply(request, plan, menuCatalog, ask, action) {
  if (!request.days) return ask('days', `Bạn muốn lập thực đơn trong bao nhiêu ngày (1–${MAX_MENU_DAYS})?`);
  if (!request.people) return ask('people', `Thực đơn dành cho bao nhiêu người (1–${MAX_PEOPLE})?`);
  if (!request.budget) return ask('budget', 'Ngân sách tổng cho cả kỳ và tất cả người ăn là bao nhiêu? Nhập một mức lớn hơn 0, ví dụ “3 triệu”.');
  if (!request.slots?.length) return ask('slots', 'Mỗi ngày bạn muốn lên món cho bữa nào: sáng, trưa hay tối? Có thể chọn nhiều bữa.');
  if (request.date === null) return ask('date', 'Bạn muốn bắt đầu ngày nào? Nhập một ngày hợp lệ, ví dụ 23/12/2026.');
  const startDate = request.date?.length === 5 ? `${plan.asOf.slice(0, 4)}-${request.date}` : request.date ?? plan.asOf;
  try {
    toUtcDay(startDate);
    addDays(startDate, request.days - 1);
  } catch {
    return ask('date', 'Ngày bắt đầu chưa hợp lệ. Nhập ngày, tháng và năm, ví dụ 23/12/2026.');
  }
  const budgetText = String(request.budget);
  const catalog = menuCatalog({ budgetText, days: request.days, people: request.people });
  const filters = {};
  for (const [field, label] of [['avoid', 'cần tránh'], ['likes', 'ưa thích']]) {
    if (request[field] === null) return ask(field, `Bạn muốn ghi món hoặc nguyên liệu nào vào mục ${label}?`);
    const { unknown, ...filter } = listTokens(request[field] ?? [], catalog);
    if (unknown.length) {
      const knownTerms = request[field].filter((name) => !unknown.includes(name));
      return ask(field, `Danh mục chưa nhận diện “${unknown.join('”, “')}”. Hãy ghi rõ tên món hoặc nguyên liệu này, hoặc nói “không” để bỏ mục chưa rõ.`, knownTerms);
    }
    filters[field] = filter;
  }
  return action('OPEN_MENU_PLAN', 'Xem trước thực đơn', {
    input: { budgetText, startDate, days: request.days, people: request.people, slots: request.slots, ...filters },
  }, `Thực đơn từ ${formatDate(startDate)} đến ${formatDate(addDays(startDate, request.days - 1))} `
    + `cho ${request.people} người, bữa ${request.slots.map((slot) => SLOT_NAMES[slot]).join(', ')}. `
    + `Ngân sách ${formatVnd(request.budget)} là tổng cho cả kỳ và tất cả người ăn.`);
}

function swapReply(request, plan, ask, action) {
  if (!plan.menu) return { text: 'Bạn cần có Thực đơn đã lưu để đổi một bữa. Hãy lập thực đơn trước.' };
  if (!request.date) return ask('date', 'Bạn muốn đổi bữa ngày nào? Ví dụ 23/12 hoặc 23/12/2026.');
  if (!request.slots?.length) return ask('slots', 'Bạn muốn đổi bữa sáng, trưa hay tối? Chọn một buổi.');
  const matches = plan.menu.meals.filter(({ date, slot }) => (
    slot === request.slots[0] && (date === request.date || date.slice(5) === request.date)
  ));
  if (matches.length > 1) {
    return ask('date', `Có nhiều bữa khớp: ${matches.map(({ date }) => formatDate(date)).join(', ')}. Bạn muốn đổi ngày nào? Nhập cả năm.`);
  }
  if (!matches.length) return ask('date', 'Không có bữa khớp ngày và buổi này trong Thực đơn đã lưu. Bạn muốn chọn ngày hoặc buổi nào khác?');
  const [meal] = matches;
  if (meal.status !== 'planned') return {
    text: `Bữa ${SLOT_NAMES[meal.slot]} ngày ${formatDate(meal.date)} đã ${meal.status === 'eaten' ? 'ăn' : 'bỏ'}, nên không thể đổi món.`,
  };
  return action('OPEN_CHAT_MEAL_SWAP', 'Xem trước đổi món', { mealId: meal.id },
    `Có thể xem đề xuất đổi món cho bữa ${SLOT_NAMES[meal.slot]} ngày ${formatDate(meal.date)} (${meal.name}).`);
}

/** Tích lũy câu trả lời trong hội thoại. Các thao tác được gắn với phiên bản kế hoạch đang đọc. */
export function answerMealChat(text, plan, { previous, extractAmount, menuCatalog }) {
  const original = text.normalize('NFC').trim();
  const query = fold(original.replace(/\btôi(?=\s|$|[,.!?])/giu, '   '));
  const intent = mealChatIntent(query);
  if (NEGATED.test(query) || !intent && (!previous || NEW_TOPIC.test(query) && query.search(PREFERENCES) < 0)) return null;
  const prior = intent && (intent !== previous?.kind || !previous.waiting) ? null : previous;
  const kind = intent ?? prior.kind;
  const waiting = prior?.waiting;
  const request = { ...prior, kind };
  const ask = (field, message, knownTerms) => ({
    intent: kind, text: message, mealRequest: { ...request, waiting: field, knownTerms },
  });
  const action = (type, label, options, message) => ({
    intent: kind, text: `${message} Bấm để xem trước rồi chọn Áp dụng nếu muốn lưu.`,
    action: { type, label, ...options, basis: { profileId: plan.profileId, asOf: plan.asOf, revision: plan.revision } },
  });

  const { fields, parameters } = kind === 'meal_plan'
    ? readPreferences(query, original, waiting) : { fields: {}, parameters: query };
  Object.assign(request, readDate(parameters, plan.asOf), readSlots(parameters, kind, waiting));
  if (kind === 'meal_swap') return { intent: kind, ...swapReply(request, plan, ask, action) };

  Object.assign(request, countInput(parameters, DURATION, 'days', MAX_MENU_DAYS, waiting === 'days'),
    countInput(parameters, PEOPLE, 'people', MAX_PEOPLE, waiting === 'people'));
  const budget = BUDGET.exec(parameters);
  const amountText = budget ? parameters.slice(budget.index + budget[0].length)
    .split(/;|\b(?:moi ngay|hang ngay)\s+(?:an|bua)\b/, 1)[0] : parameters;
  const amountInput = amountText.replace(DATE, ' ').replace(DURATION, ' ').replace(PEOPLE, ' ');
  if (budget || waiting === 'budget' || /\d\s*(?:trieu|tr\b|nghin|ngan|k\b|d\b)/.test(amountInput)) {
    const amount = extractAmount(`gia ${amountInput.replace(/\b(?:dong|vnd)\b/g, 'd')}`);
    request.budget = amount.ok && !NON_TOTAL_BUDGET.test(amountText) ? amount.value : null;
  }
  if (prior?.knownTerms && Array.isArray(fields[waiting])) {
    fields[waiting] = [...new Set([...prior.knownTerms, ...fields[waiting]])];
  }
  Object.assign(request, fields);
  return planReply(request, plan, menuCatalog, ask, action);
}
