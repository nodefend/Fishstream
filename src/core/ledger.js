/** @import { Plan, Transaction } from './types.js' */
import { toUtcDay } from './dates.js';
import { assertVnd } from './money.js';

/** Khoản đã thanh toán hoặc đã có giao dịch thì không được ghi thêm. */
export function isPaid(plan, itemId) {
  return plan.plannedItems.some(({ id, status }) => id === itemId && status === 'paid')
    || plan.transactions.some(({ plannedItemId }) => plannedItemId === itemId);
}

/**
 * Trả đủ một khoản đã chốt: thêm một giao dịch chi, trừ số dư và đánh dấu khoản trong cùng kế hoạch mới.
 * @param {Plan} plan @returns {Plan}
 */
export function payInFull(plan, itemId, transactionId) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (item?.status !== 'confirmed' || isPaid(plan, itemId)) throw new Error(`Không có khoản ${itemId} để thanh toán`);
  if (item.amount > plan.balance) throw new RangeError('Số dư không đủ để ghi nhận thanh toán');
  return {
    ...plan,
    balance: plan.balance - item.amount,
    plannedItems: plan.plannedItems.map((current) => (
      current.id === itemId ? { ...current, status: 'paid' } : { ...current }
    )),
    transactions: [...plan.transactions, {
      id: transactionId, type: 'expense', name: item.name, amount: item.amount, date: plan.asOf, plannedItemId: itemId,
    }],
  };
}

/** Mỗi khoản đã thanh toán khớp đúng một giao dịch, và ngược lại. @param {Plan} plan */
export function assertLedger({ plannedItems, transactions }) {
  const paid = new Map(plannedItems.filter(({ status }) => status === 'paid').map((item) => [item.id, item]));
  const ids = new Set();
  for (const { id, type, name, amount, date, plannedItemId } of transactions) {
    if (typeof id !== 'string' || id === '' || ids.has(id)) throw new Error('Sai mã giao dịch');
    ids.add(id);
    if (type !== 'expense') throw new Error('Sai loại giao dịch');
    if (typeof name !== 'string') throw new Error('Sai tên giao dịch');
    assertVnd(amount, 'Số tiền giao dịch');
    toUtcDay(date);
    if (paid.get(plannedItemId)?.amount !== amount) throw new Error('Giao dịch không khớp khoản đã thanh toán');
    paid.delete(plannedItemId);
  }
  if (paid.size > 0) throw new Error('Khoản đã thanh toán thiếu giao dịch');
}
