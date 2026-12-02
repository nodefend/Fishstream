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
export function goalPurchases(plan, baseIds, startDate = plan.goal?.startDate) {
  if (!startDate) return [];
  return plan.plannedItems
    .filter(({ id, status }) => status !== 'dismissed' && !baseIds.has(id))
    .map(({ id, name, amount, dueDate }) => ({ id, name, amount, period: periodOf(startDate, dueDate) }));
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

/** Chia lấy phần nguyên, làm tròn lên, luôn ở số nguyên. */
function divideUp(amount, by) {
  const rest = amount % by;
  return (amount - rest) / by + (rest > 0 ? 1 : 0);
}

/** Lũy kế cuối tháng n theo tiến độ; sau tháng cuối đã tính thì giữ số cuối. */
function totalAt(progress, n) {
  if (n <= 0) return progress.initial;
  return progress.periods[n - 1]?.total ?? progress.periods.at(-1)?.total ?? progress.initial;
}

/** Phương án tính lại theo tiến độ: cùng các trường như GoalOption của calculateGoal. */
function adjustOption(option, progress, deadline, monthsLeft) {
  if (progress.remaining === 0) {
    return {
      ...option, periods: progress.reachedPeriod, status: 'reached', latePeriods: 0, lastAmount: 0,
      shortPerPeriod: deadline === null ? null : 0, shortAtDeadline: deadline === null ? null : 0,
    };
  }
  const periods = progress.reachedPeriod;
  let status = 'unreachable';
  if (periods !== null) {
    if (deadline === null) status = 'no_deadline';
    else status = periods <= deadline ? 'on_time' : 'late';
  }
  const shortAtDeadline = deadline === null ? null : Math.max(0, progress.target - totalAt(progress, deadline));
  return {
    ...option,
    periods,
    status,
    latePeriods: status === 'late' ? periods - deadline : 0,
    lastAmount: periods > 0 ? progress.target - totalAt(progress, periods - 1) : 0,
    shortAtDeadline,
    // Phần thiếu khi đến hạn chia đều cho các tháng chưa ghi nhận còn lại trước hạn.
    shortPerPeriod: deadline === null ? null : (monthsLeft > 0 ? divideUp(shortAtDeadline, monthsLeft) : shortAtDeadline),
  };
}

/**
 * So sánh các phương án của một lộ trình từ tiến độ thực tế: mỗi phương án dùng các lần ghi nhận đã có, cùng
 * ngày bắt đầu và cùng các khoản mua thêm, rồi dùng mức dự kiến của chính nó cho các tháng còn lại.
 * result có cùng dạng với calculateGoal; khi chưa có lần ghi nhận và khoản mua thêm, kết quả trùng calculateGoal.
 *
 * @param {Goal} goal  Đầu vào của lộ trình, optionId không cần
 * @param {{asOf: string, purchases?: {amount: number, period: number}[]}} context
 */
export function trackRoute(goal, { asOf, purchases = [] }) {
  const base = calculateGoal(goal);
  const progress = Object.fromEntries(base.options.map(({ id }) => (
    [id, trackGoal({ ...goal, optionId: id }, { asOf, purchases })])));
  const first = progress[base.options[0].id];
  // Các tháng đã có số (đã ghi nhận hoặc đã qua) giống nhau ở mọi phương án.
  const fixed = first.periods.reduce((last, { period, kind }) => (kind === 'expected' ? last : period), 0);
  const { deadline } = goal;
  const monthsLeft = deadline === null ? null : Math.max(0, deadline - fixed);
  const ahead = purchases
    .filter(({ period }) => period > fixed && (deadline === null || period <= deadline))
    .reduce((total, { amount }) => total + amount, 0);
  let required = null;
  if (deadline !== null && monthsLeft > 0) required = first.remaining === 0 ? 0 : divideUp(first.remaining + ahead, monthsLeft);
  return {
    result: {
      ...base,
      saved: first.saved,
      remaining: first.remaining,
      contributed: first.contributed,
      monthsLeft,
      required,
      extraNeeded: required === null ? null : Math.max(0, required - base.currentPerPeriod),
      options: base.options.map((option) => adjustOption(option, progress[option.id], deadline, monthsLeft)),
    },
    progress,
    basis: {
      startDate: goal.startDate,
      initial: goal.saved,
      contributed: first.contributed,
      saved: first.saved,
      fixedPeriods: fixed,
      purchases: purchases.reduce((total, { amount }) => total + amount, 0),
    },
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

/**
 * Sửa số tiền của một lần ghi nhận; ngày ghi giữ nguyên nên lần ghi vẫn thuộc đúng tháng cũ.
 * Số dư và giao dịch giữ nguyên (G5). @param {Plan} plan @returns {Plan}
 */
export function updateContribution(plan, { id, amount }) {
  const contributions = plan.goal?.contributions ?? [];
  if (!contributions.some((item) => item.id === id)) throw new Error('Không có lần ghi nhận này');
  assertVnd(amount, 'Tiền đã dành');
  if (amount === 0) throw new RangeError('Tiền đã dành phải lớn hơn 0');
  const goal = {
    ...plan.goal,
    contributions: contributions.map((item) => (item.id === id ? { ...item, amount } : { ...item })),
  };
  assertContributions(goal);
  return { ...plan, goal };
}

/** Xóa một lần ghi nhận. Số dư và giao dịch giữ nguyên (G5). @param {Plan} plan @returns {Plan} */
export function removeContribution(plan, id) {
  const contributions = plan.goal?.contributions ?? [];
  if (!contributions.some((item) => item.id === id)) throw new Error('Không có lần ghi nhận này');
  return { ...plan, goal: { ...plan.goal, contributions: contributions.filter((item) => item.id !== id) } };
}
