/** @import { BudgetResult, Plan, PlannedItem } from './types.js' */
import { daysRemaining, toUtcDay } from './dates.js';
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

/** Tổng khoản đang hoạt động trong kỳ. Mỗi id được tính một lần. */
function sumExpected(items, asOf, periodEnd) {
  const firstDay = toUtcDay(asOf);
  const lastDay = toUtcDay(periodEnd);
  const seen = new Map();
  let total = 0;

  for (const item of items) {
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
    const dueDay = toUtcDay(item.dueDate);
    // Chặng 3 sẽ tính phần còn phải trả của khoản quá hạn (docs/roadmap.md). Trước đó báo lỗi.
    if (dueDay < firstDay) throw new Error(`Khoản ${item.id} đã quá hạn, chưa được hỗ trợ`);
    if (dueDay <= lastDay) total += item.amount;
  }

  if (!Number.isSafeInteger(total)) throw new RangeError('Tổng dự kiến quá lớn');
  return total;
}

/**
 * @param {Pick<Plan, 'balance' | 'reserve' | 'asOf' | 'periodEnd' | 'plannedItems'>} plan
 * @returns {BudgetResult}
 */
export function calculateBudget({ balance, reserve, asOf, periodEnd, plannedItems }) {
  assertVnd(balance, 'Số dư');
  assertVnd(reserve, 'Dự phòng');

  const days = daysRemaining(asOf, periodEnd);
  const expected = sumExpected(plannedItems, asOf, periodEnd);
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
