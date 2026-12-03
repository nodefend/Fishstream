import { calculateBudget } from '../src/core/budget.js';
import { daysRemaining, toUtcDay } from '../src/core/dates.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const item = (amount, extra = {}) => ({
  id: 'laptop', name: 'Món thử', amount, dueDate: '2026-12-22', status: 'pending', ...extra,
});
const planWith = (...items) => {
  const plan = createStudentPlan();
  plan.plannedItems.push(...items);
  return plan;
};
const expectedOf = (...items) => calculateBudget(planWith(...items)).expected;

// Số mong đợi viết tay theo đặc tả, không tính lại bằng công thức của bộ tính.
const table = [
  // giá, E, B-E, có thể chia, mỗi ngày, thiếu chi phí, thiếu tổng, trạng thái
  [0, 3_000_000, 1_000_000, 700_000, 70_000, 0, 0, 'ok'],
  [5, 3_000_005, 999_995, 699_995, 69_999, 0, 0, 'ok'],
  [700_000, 3_700_000, 300_000, 0, 0, 0, 0, 'ok'],
  [700_001, 3_700_001, 299_999, -1, 0, 0, 1, 'short_reserve'],
  [800_000, 3_800_000, 200_000, -100_000, 0, 0, 100_000, 'short_reserve'],
  [1_000_000, 4_000_000, 0, -300_000, 0, 0, 300_000, 'short_reserve'],
  [1_000_001, 4_000_001, -1, -300_001, 0, 1, 300_001, 'short_cost'],
  [1_200_000, 4_200_000, -200_000, -500_000, 0, 200_000, 500_000, 'short_cost'],
];
for (const [price, expected, beforeReserve, available, perDay, shortCost, shortTotal, status] of table) {
  test(`giá ${price}: đúng mọi chỉ số`, () => deepEqual(calculateBudget(planWith(item(price))), {
    balance: 4_000_000, reserve: 300_000, days: 10,
    expected, beforeReserve, available, perDay, shortCost, shortTotal, status,
  }));
}

test('kế hoạch gốc còn 70.000 đ/ngày', () => deepEqual(calculateBudget(createStudentPlan()), {
  balance: 4_000_000, expected: 3_000_000, reserve: 300_000, days: 10,
  beforeReserve: 1_000_000, available: 700_000, perDay: 70_000,
  shortCost: 0, shortTotal: 0, status: 'ok',
}));

test('tăng giá không làm tăng mức mỗi ngày hoặc giảm phần thiếu', () => {
  let previous = calculateBudget(createStudentPlan());
  for (let price = 0; price <= 1_500_000; price += 7_919) {
    const next = calculateBudget(planWith(item(price)));
    equal(next.perDay <= previous.perDay, true, `mức ngày ở giá ${price}`);
    equal(next.shortTotal >= previous.shortTotal, true, `phần thiếu ở giá ${price}`);
    previous = next;
  }
});

test('không sửa dữ liệu đầu vào', () => {
  calculateBudget(deepFreeze(planWith(item(800_000))));
});

test('khoản đến hạn hôm nay và ngày cuối kỳ được tính', () => {
  equal(expectedOf(item(1, { dueDate: '2026-12-22' })), 3_000_001);
  equal(expectedOf(item(1, { dueDate: '2026-12-31' })), 3_000_001);
});

test('khoản sau kỳ và khoản đã bỏ không được tính', () => {
  equal(expectedOf(item(1, { dueDate: '2027-01-01' })), 3_000_000);
  equal(expectedOf(item(1, { status: 'dismissed' })), 3_000_000);
});

test('bỏ rồi khôi phục trả về đúng kết quả', () => {
  equal(expectedOf(item(800_000, { status: 'dismissed' })), 3_000_000);
  equal(expectedOf(item(800_000, { status: 'pending' })), 3_800_000);
});

test('trùng id giống nhau tính một lần, khác nhau thì báo lỗi', () => {
  equal(expectedOf(item(800_000), item(800_000)), 3_800_000);
  throws(() => expectedOf(item(800_000), item(1_200_000)), /hai lần/);
});

test('khoản quá hạn chưa trả vẫn được tính một lần, khoản đã trả hoặc đã bỏ thì không', () => {
  const overdue = item(400_000, { dueDate: '2026-12-21' });
  equal(expectedOf(overdue, overdue), 3_400_000);
  equal(expectedOf({ ...overdue, status: 'confirmed' }), 3_400_000);
  equal(expectedOf({ ...overdue, status: 'paid' }), 3_000_000);
  equal(expectedOf({ ...overdue, status: 'dismissed' }), 3_000_000);
});

test('từ chối tiền, trạng thái và id không hợp lệ', () => {
  for (const value of [-1, 0.5, NaN, '800000', null, 1_000_000_001]) {
    throws(() => expectedOf(item(value)), /Số tiền khoản laptop/);
    throws(() => calculateBudget({ ...createStudentPlan(), balance: value }), /Số dư/);
    throws(() => calculateBudget({ ...createStudentPlan(), reserve: value }), /Dự phòng/);
  }
  throws(() => expectedOf(item(1, { status: 'unknown' })), /Trạng thái/);
  throws(() => expectedOf(item(1, { id: '' })), /phải có id/);
});

test('số dư 0 vẫn hiện đủ phần thiếu', () => {
  const result = calculateBudget({ ...createStudentPlan(), balance: 0 });
  equal(result.shortCost, 3_000_000);
  equal(result.shortTotal, 3_300_000);
  equal(result.perDay, 0);
});

test('đếm ngày tính cả hai đầu', () => {
  equal(daysRemaining('2026-12-22', '2026-12-31'), 10);
  equal(daysRemaining('2026-12-31', '2026-12-31'), 1);
  equal(daysRemaining('2026-12-01', '2026-12-31'), 31);
  equal(daysRemaining('2026-12-31', '2027-01-01'), 2);
  equal(daysRemaining('2028-02-28', '2028-03-01'), 3);
  equal(daysRemaining('2027-01-01', '2026-12-31'), 0);
});

test('ngày cuối kỳ chia cho 1, hết kỳ không chia cho 0', () => {
  const base = { ...createStudentPlan(), plannedItems: [] };
  equal(calculateBudget({ ...base, asOf: '2026-12-31' }).perDay, 3_700_000);
  const ended = calculateBudget({ ...base, asOf: '2027-01-01' });
  equal(ended.days, 0);
  equal(ended.perDay, null);
});

test('từ chối ngày không có thật hoặc sai định dạng', () => {
  for (const value of ['2026-02-29', '2026-13-01', '2026-1-1', '22/12/2026', '', null]) {
    throws(() => toUtcDay(value), /Ngày không hợp lệ/);
  }
});
