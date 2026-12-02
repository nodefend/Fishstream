import { outstandingItemsInPeriod } from './budget.js';
import { addDays, daysRemaining, toUtcDay } from './dates.js';
import { hasPayments } from './ledger.js';
import { parseVnd } from './money.js';

function validDate(date) {
  try {
    toUtcDay(date);
    return true;
  } catch {
    return false;
  }
}

function closeDay(openingBalance, income, expense, reserve) {
  const balance = openingBalance + income - expense;
  if (balance < 0) return { income, balance, status: 'short_cost', gap: -balance };
  if (balance < reserve) return { income, balance, status: 'short_reserve', gap: reserve - balance };
  return { income, balance, status: 'ok', gap: 0 };
}

function summarize(days, scenario) {
  return {
    firstShortfall: days.find((day) => day[scenario].status === 'short_cost') ?? null,
    firstReserveGap: days.find((day) => day[scenario].status === 'short_reserve') ?? null,
    endingBalance: days.at(-1)[scenario].balance,
  };
}

function groupDueItems(items, asOf) {
  const dueByDate = new Map();
  for (const item of items) {
    const date = item.dueDate < asOf ? asOf : item.dueDate;
    const due = dueByDate.get(date) ?? [];
    due.push(item);
    dueByDate.set(date, due);
  }
  return dueByDate;
}

const sumDue = (items) => items.reduce((total, item) => total + item.remaining, 0);

/** Hai lịch độc lập, cùng số dư đầu kỳ và quy tắc tính số dư cuối ngày. */
function compareDays(plan, count, { items, shiftedItems = items, salary = 0, expectedDate, delayedDate }) {
  const dueByDate = groupDueItems(items, plan.asOf);
  const shiftedDue = items === shiftedItems ? dueByDate : groupDueItems(shiftedItems, plan.asOf);
  let originalBalance = plan.balance;
  let delayedBalance = plan.balance;
  const days = [];
  for (let index = 0; index < count; index += 1) {
    const date = addDays(plan.asOf, index);
    const due = dueByDate.get(date) ?? [];
    const delayedDue = shiftedDue.get(date) ?? [];
    const original = closeDay(originalBalance, date === expectedDate ? salary : 0, sumDue(due), plan.reserve);
    const delayed = closeDay(delayedBalance, date === delayedDate ? salary : 0, sumDue(delayedDue), plan.reserve);
    days.push({ date, due, delayedDue, original, delayed });
    originalBalance = original.balance;
    delayedBalance = delayed.balance;
  }
  return days;
}

/** So hai lịch của cùng một khoản lương. Chỉ đọc kế hoạch và sổ giao dịch. */
export function simulateSalaryDelay(plan, { salaryText, expectedDate, delayedDate }) {
  const count = daysRemaining(plan.asOf, plan.periodEnd);
  if (count === 0) return { status: 'period_ended' };
  const amount = parseVnd(salaryText);
  if (!amount.ok || amount.value === 0) return { status: 'invalid_salary' };
  if (!validDate(expectedDate) || expectedDate < plan.asOf) return { status: 'invalid_expected_date' };
  if (!validDate(delayedDate) || delayedDate <= expectedDate) return { status: 'invalid_delayed_date' };

  const days = compareDays(plan, count, {
    items: outstandingItemsInPeriod(plan), salary: amount.value, expectedDate, delayedDate,
  });
  return {
    status: 'compared',
    days,
    original: { payDate: expectedDate, outsidePeriod: expectedDate > plan.periodEnd, ...summarize(days, 'original') },
    delayed: { payDate: delayedDate, outsidePeriod: delayedDate > plan.periodEnd, ...summarize(days, 'delayed') },
  };
}

function purchaseChoices(plan, items, protectedIds) {
  const confirmed = new Set(plan.plannedItems.filter(({ status }) => status === 'confirmed').map(({ id }) => id));
  return items.filter(({ id }) => confirmed.has(id) && !protectedIds.includes(id) && !hasPayments(plan, id));
}

/** Khoản mua đã chốt, chưa trả lần nào và còn đến hạn trong kỳ đang xem. */
export function delayablePurchases(plan, protectedIds = []) {
  if (daysRemaining(plan.asOf, plan.periodEnd) === 0) return [];
  return purchaseChoices(plan, outstandingItemsInPeriod(plan), protectedIds);
}

/** Thử chuyển một khoản mua sang ngày khác. Chỉ đổi ngày trong lịch mô phỏng. */
export function simulatePurchaseDelay(plan, { itemId, delayedDate }, protectedIds = []) {
  const count = daysRemaining(plan.asOf, plan.periodEnd);
  if (count === 0) return { status: 'period_ended' };
  const items = outstandingItemsInPeriod(plan);
  const purchase = purchaseChoices(plan, items, protectedIds).find(({ id }) => id === itemId);
  if (!purchase) return { status: 'invalid_purchase' };

  const effectiveDate = purchase.dueDate < plan.asOf ? plan.asOf : purchase.dueDate;
  if (!validDate(delayedDate) || delayedDate <= effectiveDate) return { status: 'invalid_delayed_date' };

  const shiftedItems = items.map((item) => item.id === itemId ? { ...item, dueDate: delayedDate } : item);
  const days = compareDays(plan, count, { items, shiftedItems });
  return {
    status: 'compared',
    days,
    purchase,
    delayedDate,
    outsidePeriod: delayedDate > plan.periodEnd,
    original: summarize(days, 'original'),
    delayed: summarize(days, 'delayed'),
  };
}
