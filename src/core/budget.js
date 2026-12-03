/** @import { BudgetResult, Plan, PlannedItem } from './types.js' */
import { daysRemaining, toUtcDay } from './dates.js';
import { sumPayments } from './ledger.js';
import { assertVnd } from './money.js';

const STATUSES = new Set(['pending', 'confirmed', 'paid', 'dismissed']);

/** @param {PlannedItem} item */
function assertItem(item) {
  if (typeof item.id !== 'string' || item.id === '') {
    throw new TypeError('Khoản dự kiến phải có id');
  }
  if (!STATUSES.has(item.status)) {
    throw new TypeError(`Trạng thái không hợp lệ ở khoản ${item.id}`);
  }
  assertVnd(item.amount, `Số tiền khoản ${item.id}`);
  toUtcDay(item.dueDate);
}

/** Khoản còn phải trả đến hết kỳ, kể cả khoản quá hạn. Mỗi id tính một lần. */
export function outstandingItemsInPeriod({ plannedItems, transactions = [], periodEnd }) {
  const lastDay = toUtcDay(periodEnd);
  const payments = sumPayments(transactions);
  const seen = new Map();
  const outstanding = [];

  for (const item of plannedItems) {
    assertItem(item);
    const previous = seen.get(item.id);
    if (previous) {
      const same = previous.amount === item.amount
        && previous.dueDate === item.dueDate
        && previous.status === item.status;
      if (!same) throw new Error(`Khoản ${item.id} xuất hiện hai lần với dữ liệu khác nhau`);
      continue;
    }
    seen.set(item.id, item);

    if (item.status === 'dismissed' || item.status === 'paid') continue;
    const remaining = item.amount - (payments.get(item.id) ?? 0);
    if (remaining > 0 && toUtcDay(item.dueDate) <= lastDay) {
      outstanding.push({ id: item.id, name: item.name, dueDate: item.dueDate, remaining });
    }
  }

  return outstanding;
}

/**
 * @param {Pick<Plan, 'balance' | 'reserve' | 'asOf' | 'periodEnd' | 'plannedItems'> & Partial<Pick<Plan, 'transactions'>>} plan
 * @returns {BudgetResult}
 */
export function calculateBudget({
  balance, reserve, asOf, periodEnd, plannedItems, transactions = [],
}) {
  assertVnd(balance, 'Số dư');
  assertVnd(reserve, 'Dự phòng');

  const days = daysRemaining(asOf, periodEnd);
  const expected = outstandingItemsInPeriod({ plannedItems, transactions, periodEnd })
    .reduce((total, { remaining }) => total + remaining, 0);
  if (!Number.isSafeInteger(expected)) throw new RangeError('Tổng dự kiến quá lớn');
  const beforeReserve = balance - expected;
  const available = beforeReserve - reserve;

  let status = 'ok';
  if (beforeReserve < 0) status = 'short_cost';
  else if (available < 0) status = 'short_reserve';

  const spendable = Math.max(0, available);
  return {
    balance,
    expected,
    reserve,
    days,
    beforeReserve,
    available,
    // Bớt phần dư trước khi chia để phép tính luôn ở số nguyên.
    perDay: days > 0 ? (spendable - (spendable % days)) / days : null,
    shortCost: Math.max(0, expected - balance),
    shortTotal: Math.max(0, expected + reserve - balance),
    status,
  };
}
