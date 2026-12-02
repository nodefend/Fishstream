/** @import { Transaction } from './types.js' */
import { addDays, toUtcDay } from './dates.js';
import { foodExpenses } from './menu.js';
import { assertVnd } from './money.js';

const DAYS = 7;

/**
 * Tính thử hạn mức Ăn uống trong 7 ngày, tính cả ngày đầu và ngày cuối.
 * Đọc giao dịch đã ghi từ cùng sổ với Thực đơn.
 * @param {{limit: number, startDate: string, transactions: Transaction[]}} input
 */
export function calculateTrial7({ limit, startDate, transactions }) {
  assertVnd(limit, 'Hạn mức');
  const endDate = addDays(startDate, DAYS - 1);
  toUtcDay(endDate);

  let spent = 0;
  for (const { type, amount } of foodExpenses(transactions, { startDate, days: DAYS })) {
    if (type !== 'expense') continue;
    assertVnd(amount, 'Số tiền giao dịch');
    spent += amount;
  }
  if (!Number.isSafeInteger(spent)) throw new RangeError('Tổng đã chi quá lớn');

  return {
    startDate,
    endDate,
    limit,
    spent,
    remaining: Math.max(0, limit - spent),
    overLimit: Math.max(0, spent - limit),
  };
}
