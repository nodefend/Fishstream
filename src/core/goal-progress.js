/** @import { Goal, GoalContribution, GoalProgress, Plan } from './types.js' */
import { toUtcDay } from './dates.js';
import { calculateGoal, MAX_PERIODS } from './goal.js';
import { assertVnd } from './money.js';

// Tiến độ thực tế của lộ trình đã chốt (mục 3.3). Theo G5, tiền đã dành nằm ngoài số dư: ghi nhận một khoản
// đã để riêng không trừ số dư và không tạo giao dịch chi.

/**
 * Kỳ (tháng) của lộ trình chứa ngày date. Tháng 1 là từ ngày bắt đầu đến trước cùng ngày tháng sau.
 * Ngày trước ngày bắt đầu thuộc tháng 1.
 */
export function periodOf(startDate, date) {
  toUtcDay(startDate);
  toUtcDay(date);
  const [y1, m1, d1] = startDate.split('-').map(Number);
  const [y2, m2, d2] = date.split('-').map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return Math.max(1, months + 1);
}

/** Kiểm tra các lần ghi nhận đã lưu. @param {Goal} goal */
export function assertContributions(goal) {
  const contributions = goal.contributions ?? [];
  if (!Array.isArray(contributions)) throw new TypeError('Sai danh sách tiền đã dành');
  const ids = new Set();
  let total = goal.saved;
  for (const { id, amount, date } of contributions) {
    if (typeof id !== 'string' || id === '' || ids.has(id)) throw new Error('Sai mã lần ghi nhận');
    ids.add(id);
    assertVnd(amount, 'Tiền đã dành');
    if (amount === 0) throw new RangeError('Tiền đã dành phải lớn hơn 0');
    toUtcDay(date);
    if (date < goal.startDate) throw new RangeError('Ngày ghi nhận trước ngày bắt đầu lộ trình');
    total += amount;
  }
  if (!Number.isSafeInteger(total)) throw new RangeError('Tổng đã dành quá lớn');
}

/**
 * Khoản mua thêm của kế hoạch, theo kỳ đến hạn. Khoản bị bỏ và các khoản có sẵn của hồ sơ (tiền trọ, tiền ăn,
 * đã nằm trong chi thiết yếu của lộ trình) không tính. Khoản đã trả vẫn tính đúng một lần theo giá.
 * @param {Plan} plan @param {Set<string>} baseIds
 */
export function goalPurchases(plan, baseIds) {
  if (!plan.goal) return [];
  return plan.plannedItems
    .filter(({ id, status }) => status !== 'dismissed' && !baseIds.has(id))
    .map(({ id, name, amount, dueDate }) => ({ id, name, amount, period: periodOf(plan.goal.startDate, dueDate) }));
}

const sumBy = (list, key) => {
  const sums = new Map();
  for (const item of list) sums.set(item.period, (sums.get(item.period) ?? 0) + item[key]);
  return sums;
};

/**
 * Tiến độ thực tế và mốc dự kiến của lộ trình đã chốt.
 * - Đã dành thực tế = số đã dành ban đầu + các lần ghi nhận.
 * - Kỳ đã có ghi nhận dùng số thực góp. Khoản mua của kỳ đó đã nằm trong số thực góp nên không trừ lần nữa.
 * - Kỳ hiện tại chưa ghi và các kỳ sau dùng mức dự kiến của phương án, trừ khoản mua đến hạn trong kỳ, không âm.
 * - Kỳ đã qua mà chưa ghi thì tính 0 đ.
 *
 * @param {Goal} goal
 * @param {{asOf: string, purchases?: {amount: number, period: number}[]}} context
 * @returns {GoalProgress}
 */
export function trackGoal(goal, { asOf, purchases = [] }) {
  const result = calculateGoal(goal);
  const option = result.options.find(({ id }) => id === goal.optionId);
  if (!option) throw new Error('Lộ trình chưa chọn phương án');
  const contributions = (goal.contributions ?? []).map((item) => ({
    ...item, period: periodOf(goal.startDate, item.date),
  }));
  const actual = sumBy(contributions, 'amount');
  const bought = sumBy(purchases, 'amount');
  const contributed = contributions.reduce((total, { amount }) => total + amount, 0);
  const saved = goal.saved + contributed;
  const current = periodOf(goal.startDate, asOf);
  const expectedOf = (period) => Math.max(0, option.perPeriod - (bought.get(period) ?? 0));

  const periods = [];
  let total = goal.saved;
  let reachedPeriod = goal.saved >= goal.target ? 0 : null;
  const lastKnown = Math.max(current, ...bought.keys(), ...actual.keys());
  for (let period = 1; reachedPeriod === null && period <= MAX_PERIODS; period += 1) {
    let kind = 'expected';
    let amount = expectedOf(period);
    if (actual.has(period)) {
      kind = 'actual';
      amount = actual.get(period);
    } else if (period < current) {
      kind = 'missed';
      amount = 0;
    }
    total += amount;
    periods.push({ period, kind, amount, purchases: bought.get(period) ?? 0, total });
    if (total >= goal.target) reachedPeriod = period;
    // Sau các kỳ đã biết, mỗi kỳ dành đúng mức của phương án; mức 0 thì không bao giờ đủ.
    else if (period >= lastKnown && option.perPeriod === 0) break;
  }

  const plannedPeriods = option.periods;
  return {
    target: goal.target,
    initial: goal.saved,
    contributed,
    saved,
    remaining: Math.max(0, goal.target - saved),
    perPeriod: option.perPeriod,
    currentPeriod: current,
    current: {
      period: current,
      recorded: actual.get(current) ?? null,
      expected: expectedOf(current),
      purchases: bought.get(current) ?? 0,
    },
    plannedPeriods,
    reachedPeriod,
    delay: reachedPeriod === null || plannedPeriods === null ? null : reachedPeriod - plannedPeriods,
    periods,
    contributions: contributions.map(({ id, amount, date, period }) => ({ id, amount, date, period })),
    milestones: progressMilestones(goal, periods, reachedPeriod),
  };
}

/** Mốc hiển thị: tháng 1, hạn (nếu trước mốc đạt) hoặc giữa chặng, và tháng đủ tiền. */
function progressMilestones({ target, deadline }, periods, reachedPeriod) {
  const last = reachedPeriod ?? periods.length;
  if (!last) return [];
  const points = new Set([1, last]);
  if (deadline !== null && deadline < last) points.add(deadline);
  else if (last > 2) points.add(Math.floor(last / 2));
  return [...points].sort((a, b) => a - b).map((period) => {
    const { kind, total } = periods[period - 1];
    return { period, kind, amount: Math.min(target, total), reached: total >= target };
  });
}

/**
 * Kế hoạch có thêm một lần ghi nhận tiền đã để riêng cho mục tiêu. Số dư và giao dịch giữ nguyên (G5).
 * @param {Plan} plan @param {{id: string, amount: number}} contribution @returns {Plan}
 */
export function addContribution(plan, { id, amount }) {
  if (!plan.goal) throw new Error('Chưa có lộ trình');
  assertVnd(amount, 'Tiền đã dành');
  if (amount === 0) throw new RangeError('Tiền đã dành phải lớn hơn 0');
  const contributions = plan.goal.contributions ?? [];
  if (contributions.some((item) => item.id === id)) throw new Error('Lần ghi nhận đã có');
  const goal = { ...plan.goal, contributions: [...contributions, { id, amount, date: plan.asOf }] };
  assertContributions(goal);
  return { ...plan, goal };
}
