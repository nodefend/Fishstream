/** @import { Cashflow, GoalOption, GoalResult } from './types.js' */
import { assertVnd } from './money.js';

export const MAX_PERIODS = 600;

/** Chia lấy phần nguyên, làm tròn lên, luôn ở số nguyên. */
function divideUp(amount, by) {
  const rest = amount % by;
  return (amount - rest) / by + (rest > 0 ? 1 : 0);
}

export function assertTarget(target) {
  assertVnd(target, 'Số tiền mục tiêu');
  if (target === 0) throw new RangeError('Số tiền mục tiêu phải lớn hơn 0');
}

export function assertDeadline(deadline) {
  if (deadline !== null && (!Number.isInteger(deadline) || deadline < 1 || deadline > MAX_PERIODS)) {
    throw new RangeError(`Thời hạn phải là số kỳ nguyên từ 1 đến ${MAX_PERIODS}`);
  }
}

function assertIds(list, label) {
  const ids = list.map(({ id }) => id);
  if (ids.some((id) => typeof id !== 'string' || id === '')) throw new TypeError(`${label} phải có id`);
  if (new Set(ids).size !== ids.length) throw new Error(`${label} bị trùng id`);
}

/** Phần còn lại mỗi kỳ sau mọi khoản đã khai báo. Có thể âm. */
function leftPerPeriod({ income, essentials, monthlyReserve, optional }) {
  assertVnd(income, 'Thu nhập mỗi kỳ');
  assertVnd(essentials, 'Chi thiết yếu mỗi kỳ');
  assertVnd(monthlyReserve, 'Dự phòng mỗi kỳ');
  assertIds(optional, 'Khoản tùy chọn');
  for (const item of optional) assertVnd(item.amount, `Khoản tùy chọn ${item.id}`);
  return optional.reduce((left, { amount }) => left - amount, income - essentials - monthlyReserve);
}

/** Một phương án: các khoản giảm và phần còn lại mỗi kỳ sau khi giảm. */
function buildOption({ optional }, left, { id, cuts }) {
  const items = new Map(optional.map((item) => [item.id, item]));
  const used = new Set();
  const adjustments = cuts.map(({ itemId, amount }) => {
    const item = items.get(itemId);
    if (!item) throw new Error(`Phương án ${id} giảm khoản không tồn tại: ${itemId}`);
    if (used.has(itemId)) throw new Error(`Phương án ${id} giảm khoản ${itemId} hai lần`);
    used.add(itemId);
    assertVnd(amount, `Mức giảm ${itemId}`);
    if (amount > item.amount) throw new RangeError(`Mức giảm ${itemId} lớn hơn mức đang chi`);
    return { itemId, name: item.name, before: item.amount, limit: item.amount - amount, cut: amount };
  });
  const totalCut = adjustments.reduce((sum, { cut }) => sum + cut, 0);
  return { id, adjustments, totalCut, left: left + totalCut };
}

/** @returns {GoalOption} */
function evaluateOption({ id, adjustments, totalCut, left }, remaining, deadline, required) {
  const perPeriod = Math.max(0, left);
  const reachable = remaining === 0 || perPeriod > 0;
  let periods = null;
  if (remaining === 0) periods = 0;
  else if (perPeriod > 0) periods = divideUp(remaining, perPeriod);

  let status = 'no_deadline';
  if (remaining === 0) status = 'reached';
  else if (!reachable) status = 'unreachable';
  else if (deadline !== null) status = periods <= deadline ? 'on_time' : 'late';

  return {
    id,
    adjustments,
    totalCut,
    perPeriod,
    // Các khoản đã khai báo vượt thu nhập bao nhiêu mỗi kỳ.
    deficit: Math.max(0, -left),
    periods,
    lastAmount: periods > 0 ? remaining - perPeriod * (periods - 1) : 0,
    status,
    latePeriods: status === 'late' ? periods - deadline : 0,
    shortPerPeriod: required === null ? null : Math.max(0, required - perPeriod),
    shortAtDeadline: deadline === null ? null : Math.max(0, remaining - perPeriod * deadline),
  };
}

/**
 * Lộ trình đến mục tiêu, tính từ thu chi mỗi kỳ đã khai báo.
 * Tiền đã dành nằm ngoài số dư nên hàm này không nhận số dư hay quỹ dự phòng giữ lại.
 *
 * @param {{target: number, saved: number, deadline: number | null, cashflow: Cashflow}} goal
 * @returns {GoalResult}
 */
export function calculateGoal({ target, saved, deadline, cashflow }) {
  assertTarget(target);
  assertVnd(saved, 'Số đã dành');
  assertDeadline(deadline);
  if (!Array.isArray(cashflow.options) || cashflow.options.length === 0) {
    throw new TypeError('Phải có ít nhất một phương án');
  }
  assertIds(cashflow.options, 'Phương án');

  const left = leftPerPeriod(cashflow);
  const currentPerPeriod = Math.max(0, left);
  const remaining = Math.max(0, target - saved);
  const required = deadline === null ? null : divideUp(remaining, deadline);
  return {
    target,
    saved,
    remaining,
    deadline,
    currentPerPeriod,
    required,
    extraNeeded: required === null ? null : Math.max(0, required - currentPerPeriod),
    options: cashflow.options.map((option) => (
      evaluateOption(buildOption(cashflow, left, option), remaining, deadline, required)
    )),
  };
}

/** Số dự kiến có ở kỳ đầu, giữa và cuối. Kỳ cuối không vượt số tiền mục tiêu. */
export function listMilestones({ target, saved }, { perPeriod, periods }) {
  if (!periods) return [];
  const middle = Math.max(1, (periods - (periods % 2)) / 2);
  return [...new Set([1, middle, periods])].map((period) => ({
    period,
    amount: Math.min(target, saved + perPeriod * period),
  }));
}
