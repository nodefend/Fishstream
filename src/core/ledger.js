/** @import { Plan, Transaction } from './types.js' */
import { toUtcDay } from './dates.js';
import { assertVnd, parseVnd } from './money.js';

export const FOOD_CATEGORY = 'food';
export const FOOD_LABEL = 'Ăn uống';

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

/** Tổng giao dịch theo mã khoản. @param {Transaction[]} transactions @returns {Map<string, number>} */
export function sumPayments(transactions) {
  const sums = new Map();
  for (const { plannedItemId, amount } of transactions) {
    if (plannedItemId === undefined) continue;
    sums.set(plannedItemId, (sums.get(plannedItemId) ?? 0) + amount);
  }
  return sums;
}

/** Đã trả và còn phải trả của từng khoản, tính từ giao dịch liên kết. @param {Plan} plan */
export function summarizePayments({ plannedItems, transactions }) {
  const sums = sumPayments(transactions);
  return Object.fromEntries(plannedItems.map(({ id, amount }) => {
    const paid = sums.get(id) ?? 0;
    return [id, { paid, remaining: Math.max(0, amount - paid) }];
  }));
}

/** Khoản đã thanh toán hoặc đã có giao dịch thì không sửa, không xóa được. */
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

/**
 * Trả một phần hoặc trả hết một khoản đã chốt: giao dịch, số dư và trạng thái nằm trong cùng kế hoạch mới.
 * @param {Plan} plan @returns {Plan}
 */
export function addPayment(plan, itemId, amount, transactionId) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (item?.status !== 'confirmed') throw new Error(`Không có khoản ${itemId} để thanh toán`);
  if (plan.transactions.some(({ id }) => id === transactionId)) throw new Error('Giao dịch đã được ghi');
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
    }],
  };
}

/**
 * Khoản đã thanh toán có tổng giao dịch bằng giá; khoản trả một phần có tổng nhỏ hơn giá;
 * khoản khác không có giao dịch.
 * @param {Plan} plan
 */
export function assertLedger({ plannedItems, transactions }) {
  const items = new Map(plannedItems.map((item) => [item.id, item]));
  const ids = new Set();
  const linked = new Set();
  for (const { id, type, name, amount, date, plannedItemId, category, mealId } of transactions) {
    if (typeof id !== 'string' || id === '' || ids.has(id)) throw new Error('Sai mã giao dịch');
    ids.add(id);
    if (type !== 'expense') throw new Error('Sai loại giao dịch');
    if (typeof name !== 'string') throw new Error('Sai tên giao dịch');
    assertVnd(amount, 'Số tiền giao dịch');
    toUtcDay(date);
    if (plannedItemId === undefined && category === FOOD_CATEGORY && amount > 0 && name.trim()) continue;
    if (category !== undefined || mealId !== undefined) throw new Error('Sai danh mục hoặc liên kết giao dịch');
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
