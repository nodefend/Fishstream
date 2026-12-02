import { outstandingItemsInPeriod } from './budget.js';
import { addDays, daysRemaining, toUtcDay } from './dates.js';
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

function summarize(days, scenario, payDate, periodEnd) {
  return {
    payDate,
    outsidePeriod: payDate > periodEnd,
    firstShortfall: days.find((day) => day[scenario].status === 'short_cost') ?? null,
    firstReserveGap: days.find((day) => day[scenario].status === 'short_reserve') ?? null,
    endingBalance: days.at(-1)[scenario].balance,
  };
}

/** So hai lịch của cùng một khoản lương. Chỉ đọc kế hoạch và sổ giao dịch. */
export function simulateSalaryDelay(plan, { salaryText, expectedDate, delayedDate }) {
  const count = daysRemaining(plan.asOf, plan.periodEnd);
  if (count === 0) return { status: 'period_ended' };
  const amount = parseVnd(salaryText);
  if (!amount.ok || amount.value === 0) return { status: 'invalid_salary' };
  if (!validDate(expectedDate) || expectedDate < plan.asOf) return { status: 'invalid_expected_date' };
  if (!validDate(delayedDate) || delayedDate <= expectedDate) return { status: 'invalid_delayed_date' };

  const dueByDate = new Map();
  for (const item of outstandingItemsInPeriod(plan)) {
    const date = item.dueDate < plan.asOf ? plan.asOf : item.dueDate;
    const due = dueByDate.get(date) ?? [];
    due.push(item);
    dueByDate.set(date, due);
  }

  let originalBalance = plan.balance;
  let delayedBalance = plan.balance;
  const days = [];
  for (let index = 0; index < count; index += 1) {
    const date = addDays(plan.asOf, index);
    const due = dueByDate.get(date) ?? [];
    const expense = due.reduce((total, item) => total + item.remaining, 0);
    const original = closeDay(originalBalance, date === expectedDate ? amount.value : 0, expense, plan.reserve);
    const delayed = closeDay(delayedBalance, date === delayedDate ? amount.value : 0, expense, plan.reserve);
    days.push({ date, due, original, delayed });
    originalBalance = original.balance;
    delayedBalance = delayed.balance;
  }

  return {
    status: 'compared',
    days,
    original: summarize(days, 'original', expectedDate, plan.periodEnd),
    delayed: summarize(days, 'delayed', delayedDate, plan.periodEnd),
  };
}
