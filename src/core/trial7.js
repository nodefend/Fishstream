/** @import { Transaction } from './types.js' */
import { addDays, toUtcDay } from './dates.js';
import { foodExpenses } from './menu.js';
import { assertVnd } from './money.js';

const DAYS = 7;

export function trial7EndDate(startDate) {
  const endDate = addDays(startDate, DAYS - 1);
  toUtcDay(endDate);
  return endDate;
}

function calculateProgress(startDate, asOf, remaining) {
  const position = toUtcDay(asOf) - toUtcDay(startDate) + 1;
  const phase = position <= 0 ? 'upcoming' : position > DAYS ? 'ended' : 'active';
  const day = Math.max(0, Math.min(position, DAYS));
  const daysLeft = DAYS - day;
  const perDay = phase === 'active' && daysLeft > 0 && remaining > 0
    ? Math.floor(remaining / daysLeft) : null;
  return { phase, day, totalDays: DAYS, daysLeft, perDay };
}

/**
 * Tính thử hạn mức Ăn uống trong 7 ngày, tính cả ngày đầu và ngày cuối.
 * Đọc giao dịch đã ghi từ cùng sổ với Thực đơn.
 * Ngày tham chiếu dùng để tính tiến độ. Danh sách giao dịch bao gồm cả kỳ.
 * @param {{limit: number, startDate: string, transactions: Transaction[], asOf?: string}} input
 */
export function calculateTrial7({ limit, startDate, transactions, asOf }) {
  assertVnd(limit, 'Hạn mức');
  const endDate = trial7EndDate(startDate);

  let spent = 0;
  const counted = [];
  for (const entry of foodExpenses(transactions, { startDate, days: DAYS })) {
    if (entry.type !== 'expense') continue;
    assertVnd(entry.amount, 'Số tiền giao dịch');
    spent += entry.amount;
    counted.push({ ...entry });
  }
  if (!Number.isSafeInteger(spent)) throw new RangeError('Tổng đã chi quá lớn');

  const remaining = Math.max(0, limit - spent);
  return {
    startDate,
    endDate,
    limit,
    spent,
    remaining,
    overLimit: Math.max(0, spent - limit),
    transactions: counted,
    progress: asOf === undefined ? null : calculateProgress(startDate, asOf, remaining),
  };
}
