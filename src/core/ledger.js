/** @import { Plan, Transaction } from './types.js' */
import { toUtcDay } from './dates.js';
import { assertVnd, parseVnd } from './money.js';

export const FOOD_CATEGORY = 'food';
export const FOOD_LABEL = 'Ăn uống';

/**
 * Danh mục khoản chi. Đặc tả chưa liệt kê danh mục nên dùng bộ tối thiểu; mã giữ ổn định vì nằm trong bản lưu.
 * 'food' là danh mục Thực đơn và Thử ngân sách 7 ngày đọc.
 */
export const EXPENSE_CATEGORIES = [
  { id: FOOD_CATEGORY, label: FOOD_LABEL },
  { id: 'housing', label: 'Nhà ở' },
  { id: 'transport', label: 'Đi lại' },
  { id: 'study', label: 'Học tập' },
  { id: 'other', label: 'Khác' },
];
const CATEGORY_IDS = new Set(EXPENSE_CATEGORIES.map(({ id }) => id));
export const categoryLabel = (id) => EXPENSE_CATEGORIES.find((category) => category.id === id)?.label ?? null;

/** Danh mục của lần thanh toán khoản có sẵn trong hồ sơ: tiền trọ là Nhà ở, tiền ăn là Ăn uống. */
export const ITEM_CATEGORIES = { rent: 'housing', living: FOOD_CATEGORY };

/** Mã giao dịch gốc đã bị đảo, kèm dòng đảo. @param {Transaction[]} transactions */
export function reversals(transactions) {
  const map = new Map();
  for (const transaction of transactions) {
    if (transaction.type === 'reversal') map.set(transaction.reverses, transaction);
  }
  return map;
}

/** Giao dịch đang có hiệu lực: không phải dòng đảo và chưa bị đảo. Mọi phép cộng tổng chỉ dùng tập này. */
export function effectiveTransactions(transactions) {
  const reversed = reversals(transactions);
  return transactions.filter((transaction) => transaction.type !== 'reversal' && !reversed.has(transaction.id));
}

/** Ảnh hưởng của một giao dịch lên số dư: chi trừ, thu cộng. */
const balanceEffect = ({ type, amount }) => (type === 'income' ? amount : -amount);

/** Khoản chi phát sinh dùng cùng sổ với thanh toán khoản dự kiến. */
export function addFoodExpense(plan, { id, name, amount, date, mealId }) {
  assertVnd(amount, 'Số tiền đã chi');
  if (amount === 0 || amount > plan.balance) throw new RangeError('Số tiền đã chi không hợp lệ');
  if (plan.transactions.some((transaction) => transaction.id === id)) throw new Error('Giao dịch đã được ghi');
  toUtcDay(date);
  const transaction = { id, type: 'expense', category: FOOD_CATEGORY, name, amount, date };
  if (mealId !== undefined) transaction.mealId = mealId;
  return { ...plan, balance: plan.balance - amount, transactions: [...plan.transactions, transaction] };
}

/**
 * Ghi khoản thu hoặc khoản chi phát sinh từ Lịch sử. Khoản chi có danh mục; khoản thu thì không.
 * Số dư thay đổi trong cùng kế hoạch mới và không được âm.
 * @param {Plan} plan @returns {Plan}
 */
export function addEntry(plan, { id, type, name, amount, date, category }) {
  assertVnd(amount, 'Số tiền giao dịch');
  if (amount === 0) throw new RangeError('Số tiền giao dịch phải lớn hơn 0');
  if (plan.transactions.some((transaction) => transaction.id === id)) throw new Error('Giao dịch đã được ghi');
  toUtcDay(date);
  if (typeof name !== 'string' || !name.trim()) throw new Error('Thiếu tên giao dịch');
  let transaction;
  if (type === 'income') transaction = { id, type, name, amount, date };
  else if (type === 'expense' && CATEGORY_IDS.has(category)) transaction = { id, type, category, name, amount, date };
  else throw new Error('Sai loại hoặc danh mục giao dịch');
  const balance = plan.balance + balanceEffect(transaction);
  if (balance < 0) throw new RangeError('Số dư không đủ');
  if (!Number.isSafeInteger(balance)) throw new RangeError('Số dư quá lớn');
  return { ...plan, balance, transactions: [...plan.transactions, transaction] };
}

/** Tổng giao dịch còn hiệu lực theo mã khoản. @param {Transaction[]} transactions @returns {Map<string, number>} */
export function sumPayments(transactions) {
  const sums = new Map();
  for (const { plannedItemId, amount } of effectiveTransactions(transactions)) {
    if (plannedItemId === undefined) continue;
    sums.set(plannedItemId, (sums.get(plannedItemId) ?? 0) + amount);
  }
  return sums;
}

/** Đã trả và còn phải trả của từng khoản, tính từ giao dịch liên kết còn hiệu lực. @param {Plan} plan */
export function summarizePayments({ plannedItems, transactions }) {
  const sums = sumPayments(transactions);
  return Object.fromEntries(plannedItems.map(({ id, amount }) => {
    const paid = sums.get(id) ?? 0;
    return [id, { paid, remaining: Math.max(0, amount - paid) }];
  }));
}

/**
 * Khoản đã thanh toán hoặc đã từng có giao dịch thì không sửa, không xóa được. Giao dịch đã đảo vẫn tính,
 * để dấu vết của giao dịch gốc luôn trỏ tới đúng khoản.
 */
export function hasPayments(plan, itemId) {
  return plan.plannedItems.some(({ id, status }) => id === itemId && status === 'paid')
    || plan.transactions.some(({ plannedItemId }) => plannedItemId === itemId);
}

/**
 * Đọc số tiền của một lần trả: nguyên dương, không vượt phần còn phải trả và số dư.
 * @returns {{ok: true, value: number}
 *   | {ok: false, error: 'empty' | 'format' | 'too_large' | 'zero' | 'over_remaining' | 'over_balance'}}
 */
export function parsePayment(text, { remaining, balance }) {
  const parsed = parseVnd(text);
  if (!parsed.ok) return parsed;
  if (parsed.value === 0) return { ok: false, error: 'zero' };
  if (parsed.value > remaining) return { ok: false, error: 'over_remaining' };
  if (parsed.value > balance) return { ok: false, error: 'over_balance' };
  return parsed;
}

/** Trạng thái khoản theo phần đã trả còn hiệu lực. */
function withItemStatus(plan, itemId) {
  const { paid } = summarizePayments(plan)[itemId];
  return plan.plannedItems.map((item) => {
    if (item.id !== itemId) return { ...item };
    return { ...item, status: paid === item.amount ? 'paid' : 'confirmed' };
  });
}

/**
 * Trả một phần hoặc trả hết một khoản đã chốt: giao dịch, số dư và trạng thái nằm trong cùng kế hoạch mới.
 * category có khi thanh toán khoản có danh mục (tiền trọ, tiền ăn).
 * @param {Plan} plan @returns {Plan}
 */
export function addPayment(plan, itemId, amount, transactionId, { category } = {}) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (item?.status !== 'confirmed') throw new Error(`Không có khoản ${itemId} để thanh toán`);
  if (plan.transactions.some(({ id }) => id === transactionId)) throw new Error('Giao dịch đã được ghi');
  if (category !== undefined && !CATEGORY_IDS.has(category)) throw new Error('Sai danh mục');
  const { remaining } = summarizePayments(plan)[itemId];
  assertVnd(amount, 'Số tiền thanh toán');
  if (amount === 0 || amount > remaining) throw new RangeError('Số tiền không khớp phần còn phải trả');
  if (amount > plan.balance) throw new RangeError('Số dư không đủ để ghi nhận thanh toán');
  return {
    ...plan,
    balance: plan.balance - amount,
    plannedItems: plan.plannedItems.map((current) => (
      current.id === itemId && amount === remaining ? { ...current, status: 'paid' } : { ...current }
    )),
    transactions: [...plan.transactions, {
      id: transactionId, type: 'expense', name: item.name, amount, date: plan.asOf, plannedItemId: itemId,
      ...(category !== undefined && { category }),
    }],
  };
}

/**
 * Lý do chưa sửa hoặc đảo được giao dịch; null khi được. Chỉ giao dịch còn hiệu lực mới sửa hoặc đảo được.
 * @param {Plan} plan
 */
export function correctionBlock(plan, transactionId) {
  const original = plan.transactions.find(({ id }) => id === transactionId);
  if (!original) return 'not_found';
  if (original.type === 'reversal') return 'not_editable';
  if (reversals(plan.transactions).has(transactionId)) return 'already_reversed';
  return null;
}

/**
 * Lý do bản sửa chưa hợp lệ với liên kết và số dư; null khi hợp lệ. next là giao dịch thay thế (đã đọc đầu vào),
 * hoặc null khi đảo. Giao dịch của khoản dự kiến không được làm phần đã trả vượt giá khoản; giao dịch của bữa
 * phải ở danh mục Ăn uống và, khi có menuPeriod, trong kỳ thực đơn.
 */
export function correctionError(plan, original, next, { menuPeriod } = {}) {
  if (next) {
    if (next.type !== original.type) return 'type_changed';
    if (next.plannedItemId !== original.plannedItemId || next.mealId !== original.mealId) return 'link_changed';
    if (next.type === 'expense' && next.category !== undefined && !CATEGORY_IDS.has(next.category)) return 'invalid_category';
    if (next.type === 'expense' && next.plannedItemId === undefined && next.category === undefined) return 'invalid_category';
    if (next.mealId !== undefined) {
      if (next.category !== FOOD_CATEGORY) return 'meal_link';
      if (menuPeriod && (next.date < menuPeriod.startDate || next.date > menuPeriod.endDate)) return 'outside_menu_period';
    }
    if (next.plannedItemId !== undefined) {
      const item = plan.plannedItems.find(({ id }) => id === next.plannedItemId);
      const paidOthers = (sumPayments(plan.transactions).get(next.plannedItemId) ?? 0) - original.amount;
      if (!item || next.amount > item.amount - paidOthers) return 'over_remaining';
    }
    if (['name', 'amount', 'date', 'category'].every((key) => next[key] === original[key])) return 'no_change';
  }
  const balance = plan.balance - balanceEffect(original) + (next ? balanceEffect(next) : 0);
  if (balance < 0) return 'over_balance';
  if (!Number.isSafeInteger(balance)) return 'too_large';
  return null;
}

/**
 * Đảo một giao dịch, hoặc sửa nó bằng cách đảo rồi ghi giao dịch thay thế, trong cùng một kế hoạch mới.
 * Giao dịch gốc giữ nguyên làm dấu vết. Số dư và trạng thái khoản dự kiến liên kết được tính lại.
 * Gọi correctionBlock và correctionError trước; hàm này ném lỗi khi dữ liệu sai.
 * @param {Plan} plan
 * @param {{transactionId: string, reversalId: string, date: string,
 *   replacement?: {id: string, name: string, amount: number, date: string, category?: string} | null}} change
 * @returns {Plan}
 */
export function correctTransaction(plan, { transactionId, reversalId, date, replacement = null }) {
  const block = correctionBlock(plan, transactionId);
  if (block) throw new Error(`Không sửa được giao dịch: ${block}`);
  const ids = new Set(plan.transactions.map(({ id }) => id));
  if (ids.has(reversalId) || (replacement && (ids.has(replacement.id) || replacement.id === reversalId))) {
    throw new Error('Giao dịch đã được ghi');
  }
  toUtcDay(date);
  const original = plan.transactions.find(({ id }) => id === transactionId);
  const reversal = { id: reversalId, type: 'reversal', name: original.name, amount: original.amount, date, reverses: original.id };
  const next = replacement && {
    id: replacement.id,
    type: original.type,
    name: replacement.name,
    amount: replacement.amount,
    date: replacement.date,
    ...(original.plannedItemId !== undefined && { plannedItemId: original.plannedItemId }),
    ...(replacement.category !== undefined && { category: replacement.category }),
    ...(original.mealId !== undefined && { mealId: original.mealId }),
    replaces: original.id,
  };
  if (next) {
    assertVnd(next.amount, 'Số tiền giao dịch');
    if (next.amount === 0) throw new RangeError('Số tiền giao dịch phải lớn hơn 0');
    toUtcDay(next.date);
  }
  const error = correctionError(plan, original, next);
  if (error) throw new RangeError(`Sửa giao dịch không hợp lệ: ${error}`);
  const candidate = {
    ...plan,
    balance: plan.balance - balanceEffect(original) + (next ? balanceEffect(next) : 0),
    transactions: [...plan.transactions, reversal, ...(next ? [next] : [])],
  };
  if (original.plannedItemId === undefined) return candidate;
  return { ...candidate, plannedItems: withItemStatus(candidate, original.plannedItemId) };
}

/**
 * Sổ hợp lệ: mã không trùng, loại và danh mục đúng, dòng đảo trỏ tới giao dịch trước nó và chỉ đảo một lần,
 * giao dịch thay thế giữ đúng liên kết của giao dịch gốc đã đảo. Theo giao dịch còn hiệu lực: khoản đã thanh toán
 * có tổng bằng giá; khoản trả một phần có tổng nhỏ hơn giá; khoản khác không có giao dịch.
 * @param {Plan} plan
 */
export function assertLedger({ plannedItems, transactions }) {
  const items = new Map(plannedItems.map((item) => [item.id, item]));
  const seen = new Map();
  const reversed = new Set();
  const replaced = new Set();
  const linked = new Set();
  for (const transaction of transactions) {
    const { id, type, name, amount, date, plannedItemId, category, mealId, reverses, replaces } = transaction;
    if (typeof id !== 'string' || id === '' || seen.has(id)) throw new Error('Sai mã giao dịch');
    if (typeof name !== 'string') throw new Error('Sai tên giao dịch');
    assertVnd(amount, 'Số tiền giao dịch');
    toUtcDay(date);

    if (type === 'reversal') {
      const original = seen.get(reverses);
      if (!original || original.type === 'reversal' || reversed.has(reverses) || amount !== original.amount
        || plannedItemId !== undefined || category !== undefined || mealId !== undefined || replaces !== undefined) {
        throw new Error('Sai dòng đảo giao dịch');
      }
      reversed.add(reverses);
      seen.set(id, transaction);
      continue;
    }
    if (reverses !== undefined) throw new Error('Sai dòng đảo giao dịch');
    if (replaces !== undefined) {
      const original = seen.get(replaces);
      if (!original || original.type === 'reversal' || !reversed.has(replaces) || replaced.has(replaces)
        || original.type !== type || original.plannedItemId !== plannedItemId || original.mealId !== mealId) {
        throw new Error('Sai giao dịch thay thế');
      }
      replaced.add(replaces);
    }
    seen.set(id, transaction);

    if (type === 'income') {
      if (plannedItemId !== undefined || category !== undefined || mealId !== undefined || amount === 0 || !name.trim()) {
        throw new Error('Sai khoản thu');
      }
      continue;
    }
    if (type !== 'expense') throw new Error('Sai loại giao dịch');
    if (category !== undefined && !CATEGORY_IDS.has(category)) throw new Error('Sai danh mục giao dịch');
    if (mealId !== undefined && (category !== FOOD_CATEGORY || plannedItemId !== undefined)) {
      throw new Error('Sai liên kết bữa của giao dịch');
    }
    if (plannedItemId === undefined) {
      if (category === undefined || amount === 0 || !name.trim()) throw new Error('Sai danh mục hoặc liên kết giao dịch');
      continue;
    }
    const item = items.get(plannedItemId);
    if (!item) throw new Error('Giao dịch của khoản không có');
    // Bản lưu 3 cho phép trả đủ một khoản giá 0 đ bằng đúng một giao dịch 0 đ.
    if (amount === 0 && (item.amount !== 0 || linked.has(plannedItemId))) throw new Error('Giao dịch 0 đ');
    linked.add(plannedItemId);
  }
  const sums = sumPayments(transactions);
  for (const { id, amount, status } of plannedItems) {
    const paid = sums.get(id);
    if (status === 'paid') {
      if (paid !== amount) throw new Error('Khoản đã thanh toán không khớp giao dịch');
    } else if (paid !== undefined && (status !== 'confirmed' || paid >= amount)) {
      throw new Error('Giao dịch không khớp trạng thái khoản');
    }
  }
}

/** Bản lưu có dạng sổ của phiên bản 7: khoản thu, dòng đảo, bản sửa, danh mục mới hoặc danh mục cho thanh toán. */
export function usesExtendedLedger(transactions) {
  return transactions.some(({ type, category, plannedItemId, reverses, replaces }) => (
    type !== 'expense' || reverses !== undefined || replaces !== undefined
    || (category !== undefined && (category !== FOOD_CATEGORY || plannedItemId !== undefined))
  ));
}
