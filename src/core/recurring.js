import { addDays, toUtcDay } from './dates.js';

function recentRun(history, matchesGap) {
  let start = history.length - 1;
  while (start > 0 && matchesGap(history[start - 1], history[start])) start -= 1;
  return history.slice(start);
}

const gap = (previous, next) => toUtcDay(next.date) - toUtcDay(previous.date);

function median(values) {
  const ordered = values.toSorted((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : Math.round((ordered[middle - 1] + ordered[middle]) / 2);
}

function pattern(history) {
  const monthly = recentRun(history, (a, b) => a.date.slice(-2) === b.date.slice(-2) && gap(a, b) >= 28 && gap(a, b) <= 31);
  if (monthly.length >= 2) return { cadence: 'monthly' };
  const weekly = recentRun(history, (a, b) => gap(a, b) === 7);
  if (weekly.length >= 3) return { cadence: 'weekly', interval: 7 };
  const frequent = recentRun(history, (a, b) => gap(a, b) === 2 || gap(a, b) === 3);
  if (frequent.length >= 3) return { cadence: 'frequent', interval: typicalGap(frequent) };
  const long = recentRun(history, (a, b) => gap(a, b) >= 55 && gap(a, b) <= 65);
  return long.length >= 2 ? { cadence: 'long', interval: typicalGap(long) } : null;
}

const typicalGap = (history) => median(history.slice(1).map((entry, index) => gap(history[index], entry)));

function nextMonth(date, day) {
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

const keyOf = ({ merchantKey, dueDate }) => JSON.stringify([merchantKey, dueDate]);

/** Mỗi lần đến hạn trong kỳ có một mã ổn định. Bằng chứng chỉ gồm lần chi mẫu trước ngày tham chiếu. */
export function detectRecurringExpenses(history, { asOf, periodEnd }) {
  const groups = new Map();
  const seen = new Set();
  for (const transaction of history) {
    const { id, merchantKey, date } = transaction;
    if (!merchantKey || date >= asOf || seen.has(id)) continue;
    seen.add(id);
    if (!groups.has(merchantKey)) groups.set(merchantKey, []);
    groups.get(merchantKey).push(transaction);
  }

  const suggestions = [];
  for (const [merchantKey, group] of groups) {
    const evidence = group.toSorted((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const recognized = pattern(evidence);
    if (!recognized) continue;
    const { cadence, interval } = recognized;
    const { name, date } = evidence.at(-1);
    const amount = median(evidence.map((entry) => entry.amount));
    const nextDue = cadence === 'monthly' ? (current) => nextMonth(current, Number(date.slice(-2)))
      : (current) => addDays(current, interval);
    for (let dueDate = nextDue(date); dueDate <= periodEnd; dueDate = nextDue(dueDate)) {
      if (dueDate < asOf) continue;
      const expense = { merchantKey, dueDate, name, amount };
      suggestions.push({ ...expense, id: `recurring:${encodeURIComponent(merchantKey)}:${dueDate}`, cadence, evidence });
    }
  }
  return suggestions.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.merchantKey.localeCompare(b.merchantKey));
}

export function recurringPlanItem({ id, merchantKey, name, dueDate, amount }, status) {
  return { id, merchantKey, name, dueDate, amount, status };
}

/** Khoản đã khai báo giữ mã và số tiền của nó. Khoản lặp đã lưu giữ phản hồi khi tính lại. */
export function matchRecurringExpenses(suggestions, items) {
  const byKey = new Map(items.filter(({ merchantKey }) => merchantKey !== undefined).map((item) => [keyOf(item), item]));
  return suggestions.map((suggestion) => ({ suggestion, item: byKey.get(keyOf(suggestion)) }));
}

export function addRecurringExpenses(items, suggestions) {
  const pending = matchRecurringExpenses(suggestions, items)
    .filter(({ item, suggestion }) => !item && suggestion.cadence !== 'long')
    .map(({ suggestion }) => recurringPlanItem(suggestion, 'pending'));
  return [...items, ...pending];
}
