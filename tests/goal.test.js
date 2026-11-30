import { calculateGoal, listMilestones } from '../src/core/goal.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const car = (change = {}, cashflow = {}) => {
  const goal = createCarGoalTemplate();
  return { ...goal, ...change, cashflow: { ...goal.cashflow, ...cashflow } };
};
const byId = (result, id) => result.options.find((option) => option.id === id);

// Số mong đợi viết tay theo đặc tả, không tính lại bằng công thức của bộ tính.

test('mua xe: còn thiếu, cần mỗi tháng và cần dành thêm khi hạn 8 tháng', () => {
  const { options, ...summary } = calculateGoal(car());
  deepEqual(summary, {
    target: 30_000_000, saved: 6_000_000, remaining: 24_000_000, deadline: 8,
    currentPerPeriod: 2_000_000, required: 3_000_000, extraNeeded: 1_000_000,
  });
  equal(options.length, 3);
});

for (const [id, perPeriod, periods, totalCut, status, latePeriods, shortPerPeriod, shortAtDeadline] of [
  ['keep', 2_000_000, 12, 0, 'late', 4, 1_000_000, 8_000_000],
  ['cut-dining', 2_400_000, 10, 400_000, 'late', 2, 600_000, 4_800_000],
  ['cut-all', 3_000_000, 8, 1_000_000, 'on_time', 0, 0, 0],
]) {
  test(`mua xe ${id}: dành ${perPeriod}, đủ sau ${periods} tháng`, () => {
    const { adjustments, ...option } = byId(calculateGoal(car()), id);
    deepEqual(option, {
      id, totalCut, perPeriod, deficit: 0, periods, lastAmount: perPeriod, status,
      latePeriods, shortPerPeriod, shortAtDeadline,
    });
  });
}

test('mua xe: khoản cần điều chỉnh và hạn mức mới', () => {
  const result = calculateGoal(car());
  deepEqual(byId(result, 'keep').adjustments, []);
  deepEqual(byId(result, 'cut-dining').adjustments, [
    { itemId: 'dining', name: 'Ăn ngoài tùy chọn', before: 900_000, limit: 500_000, cut: 400_000 },
  ]);
  deepEqual(byId(result, 'cut-all').adjustments.map(({ before, limit, cut }) => [before, limit, cut]), [
    [900_000, 500_000, 400_000], [600_000, 300_000, 300_000], [500_000, 200_000, 300_000],
  ]);
});

test('mua xe: mốc 9, 18 và 30 triệu', () => {
  const result = calculateGoal(car());
  deepEqual(listMilestones(result, byId(result, 'cut-all')), [
    { period: 1, amount: 9_000_000 }, { period: 4, amount: 18_000_000 }, { period: 8, amount: 30_000_000 },
  ]);
});

test('kết quả đi theo đầu vào, không cố định 12, 10, 8', () => {
  const months = (goal) => calculateGoal(goal).options.map(({ periods }) => periods);
  deepEqual(months(car({ target: 18_000_000 })), [6, 5, 4]);
  deepEqual(months(car({ saved: 0 })), [15, 13, 10]);
  deepEqual(months(car({}, { income: 13_000_000 })), [8, 8, 6]);
  deepEqual(months(car({}, { monthlyReserve: 0 })), [8, 8, 6]);
});

test('làm tròn lên số kỳ, kỳ cuối chỉ dành phần còn lại', () => {
  for (const [target, periods, lastAmount] of [
    [8_000_000, 1, 2_000_000], [8_000_001, 2, 1], [9_999_999, 2, 1_999_999],
    [10_000_000, 2, 2_000_000], [6_000_001, 1, 1],
  ]) {
    const option = byId(calculateGoal(car({ target })), 'keep');
    equal(option.periods, periods, `số kỳ ${target}`);
    equal(option.lastAmount, lastAmount, `kỳ cuối ${target}`);
  }
});

test('mức cần dành mỗi kỳ làm tròn lên', () => {
  const result = calculateGoal(car({ deadline: 7 }));
  equal(result.required, 3_428_572);
  equal(result.extraNeeded, 1_428_572);
  equal(byId(result, 'cut-all').shortPerPeriod, 428_572);
  equal(byId(result, 'cut-all').shortAtDeadline, 3_000_000);
  equal(byId(result, 'cut-all').latePeriods, 1);
});

test('mốc cuối không vượt số tiền mục tiêu', () => {
  const result = calculateGoal(car({ target: 29_000_000 }));
  deepEqual(listMilestones(result, byId(result, 'cut-all')), [
    { period: 1, amount: 9_000_000 }, { period: 4, amount: 18_000_000 }, { period: 8, amount: 29_000_000 },
  ]);
  const short = calculateGoal(car({ target: 7_000_000 }));
  deepEqual(listMilestones(short, byId(short, 'keep')), [{ period: 1, amount: 7_000_000 }]);
});

test('đúng hạn ở biên, hạn rộng hơn vẫn đúng hạn', () => {
  equal(byId(calculateGoal(car({ deadline: 12 })), 'keep').status, 'on_time');
  equal(byId(calculateGoal(car({ deadline: 11 })), 'keep').status, 'late');
  const roomy = calculateGoal(car({ deadline: 24 }));
  equal(roomy.required, 1_000_000);
  equal(roomy.extraNeeded, 0);
});

test('không có hạn: vẫn có số kỳ, không có phần thiếu theo hạn', () => {
  const result = calculateGoal(car({ deadline: null }));
  equal(result.required, null);
  equal(result.extraNeeded, null);
  const option = byId(result, 'keep');
  equal(option.periods, 12);
  equal(option.status, 'no_deadline');
  equal(option.shortPerPeriod, null);
  equal(option.shortAtDeadline, null);
});

for (const saved of [30_000_000, 31_000_000]) {
  test(`mục tiêu đã đủ tiền (đã dành ${saved})`, () => {
    const result = calculateGoal(car({ saved }));
    equal(result.remaining, 0);
    equal(result.required, 0);
    equal(result.extraNeeded, 0);
    for (const option of result.options) {
      equal(option.status, 'reached');
      equal(option.periods, 0);
      equal(option.lastAmount, 0);
      deepEqual(listMilestones(result, option), []);
    }
  });
}

test('mức dành bằng 0: không thể đủ, vẫn chỉ ra phần thiếu', () => {
  const result = calculateGoal(car({}, { income: 10_000_000 }));
  const keep = byId(result, 'keep');
  equal(keep.perPeriod, 0);
  equal(keep.periods, null);
  equal(keep.status, 'unreachable');
  equal(keep.deficit, 0);
  equal(keep.shortPerPeriod, 3_000_000);
  equal(keep.shortAtDeadline, 24_000_000);
  deepEqual(listMilestones(result, keep), []);
  equal(byId(result, 'cut-dining').periods, 60);
  equal(byId(result, 'cut-all').periods, 24);
});

test('chi vượt thu: mức dành 0 và nêu phần vượt', () => {
  const result = calculateGoal(car({}, { income: 9_500_000 }));
  equal(result.currentPerPeriod, 0);
  equal(byId(result, 'keep').deficit, 500_000);
  equal(byId(result, 'cut-dining').deficit, 100_000);
  equal(byId(result, 'cut-all').perPeriod, 500_000);
  equal(byId(result, 'cut-all').periods, 48);
});

test('đã đủ tiền thì mức dành 0 không phải không thể đủ', () => {
  equal(calculateGoal(car({ saved: 30_000_000 }, { income: 0 })).options[0].status, 'reached');
});

test('dự phòng giữ lại và số dư không tham gia lộ trình', () => {
  deepEqual(calculateGoal({ ...car(), balance: 0, reserve: 999_999 }), calculateGoal(car()));
});

test('không sửa dữ liệu đầu vào', () => { calculateGoal(deepFreeze(car())); });

test('từ chối số tiền không hợp lệ', () => {
  for (const value of [-1, 0.5, NaN, '1', null, undefined, 1_000_000_001]) {
    throws(() => calculateGoal(car({ target: value })), /Số tiền mục tiêu/);
    throws(() => calculateGoal(car({ saved: value })), /Số đã dành/);
    throws(() => calculateGoal(car({}, { income: value })), /Thu nhập/);
    throws(() => calculateGoal(car({}, { essentials: value })), /thiết yếu/);
    throws(() => calculateGoal(car({}, { monthlyReserve: value })), /Dự phòng/);
  }
  throws(() => calculateGoal(car({ target: 0 })), /lớn hơn 0/);
});

test('từ chối thời hạn không hợp lệ', () => {
  for (const deadline of [0, -1, 1.5, NaN, '8', undefined, 601]) {
    throws(() => calculateGoal(car({ deadline })), /Thời hạn/);
  }
  calculateGoal(car({ deadline: 600 }));
});

test('từ chối phương án và khoản tùy chọn sai', () => {
  const option = (cuts) => car({}, { options: [{ id: 'x', cuts }] });
  throws(() => calculateGoal(option([{ itemId: 'unknown', amount: 1 }])), /không tồn tại/);
  throws(() => calculateGoal(option([{ itemId: 'dining', amount: 900_001 }])), /lớn hơn mức đang chi/);
  throws(() => calculateGoal(option([{ itemId: 'dining', amount: -1 }])), /Mức giảm/);
  throws(() => calculateGoal(option([
    { itemId: 'dining', amount: 1 }, { itemId: 'dining', amount: 1 },
  ])), /hai lần/);
  throws(() => calculateGoal(car({}, { options: [] })), /ít nhất một/);
  throws(() => calculateGoal(car({}, { options: [{ id: 'x', cuts: [] }, { id: 'x', cuts: [] }] })), /trùng id/);
  throws(() => calculateGoal(car({}, { optional: [{ id: 'dining', name: 'A', amount: -1 }] })), /Khoản tùy chọn/);
  equal(calculateGoal(option([{ itemId: 'dining', amount: 900_000 }])).options[0].adjustments[0].limit, 0);
});
