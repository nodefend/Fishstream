import { createStore } from '../src/app/store.js';
import { FOOD_CATEGORY } from '../src/core/ledger.js';
import { calculateTrial7 } from '../src/core/trial7.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const period = { limit: 630_000, startDate: '2026-12-28' };
const expense = (id, date, amount) => ({
  id, date, amount, type: 'expense', name: 'Mua thực phẩm', category: FOOD_CATEGORY,
});

test('thử 7 ngày: đã chi 450.000 đ trong hạn mức 630.000 đ, còn 180.000 đ', () => {
  const transactions = [
    expense('first', '2026-12-29', 200_000),
    expense('second', '2027-01-02', 250_000),
  ];
  deepEqual(calculateTrial7({ ...period, transactions }), {
    ...period, endDate: '2027-01-03', spent: 450_000, remaining: 180_000, overLimit: 0,
    transactions, progress: null,
  });
});

test('thử 7 ngày: tính ngày 1 và 7, loại khoản ngoài kỳ và khoản thanh toán không có danh mục Ăn uống', () => {
  const transactions = [
    expense('before', '2026-12-27', 300_000),
    expense('day-1', '2026-12-28', 50_000),
    expense('day-7', '2027-01-03', 60_000),
    expense('day-8', '2027-01-04', 400_000),
    expense('later', '2027-01-05', 500_000),
    {
      id: 'payment', type: 'expense', name: 'Thanh toán sách',
      date: '2026-12-30', amount: 150_000, plannedItemId: 'book',
    },
    { ...expense('other-type', '2026-12-30', 90_000), type: 'income' },
  ];
  const result = calculateTrial7({ ...period, transactions });
  deepEqual([result.spent, result.remaining, result.overLimit], [110_000, 520_000, 0]);
  deepEqual(result.transactions.map(({ id }) => id), ['day-1', 'day-7']);
});

test('thử 7 ngày: đã chi 700.000 đ thì vượt 70.000 đ', () => {
  const result = calculateTrial7({ ...period, transactions: [expense('more', '2026-12-28', 700_000)] });
  deepEqual([result.spent, result.remaining, result.overLimit], [700_000, 0, 70_000]);
});

test('thử 7 ngày: dùng một giao dịch ghi từ Thực đơn, tính lại không đổi sổ hoặc số dư', () => {
  const storage = createFakeStorage();
  const store = createStore({
    basePlan: createStudentPlan(), getStorage: () => storage, createId: () => 'meal-expense',
  });
  const startDate = '2026-12-22';
  equal(store.createMenu({
    budgetText: '1.000.000', startDate, days: 7, slots: ['lunch'],
  }).status, 'committed');
  const { id: mealId } = store.getState().menu.meals[0];
  const { request } = store.startFoodExpense(mealId);
  equal(store.recordFoodExpense(request, {
    nameText: 'Chi bữa trưa', amountText: '450.000', date: startDate,
  }).status, 'committed');

  const before = store.getState();
  const saved = [...storage.data];
  const writes = storage.writes;
  deepEqual(before.plan.transactions.map(({ id, mealId: linked }) => [id, linked]), [['meal-expense', mealId]]);
  equal(before.menu.summary.spent, 450_000);
  equal(before.plan.balance, 3_550_000);

  const input = deepFreeze({ limit: 630_000, startDate, transactions: before.plan.transactions });
  const first = calculateTrial7(input);
  equal(first.spent, before.menu.summary.spent);
  equal(first.remaining, 180_000);
  deepEqual(calculateTrial7(input), first);
  deepEqual(store.getState(), before);
  deepEqual([...storage.data], saved);
  equal(storage.writes, writes);
});

test('thử 7 ngày: kỳ chưa có chi, vừa chạm hạn mức và hạn mức 0 đ', () => {
  const empty = calculateTrial7({ ...period, transactions: [] });
  deepEqual([empty.spent, empty.remaining, empty.overLimit], [0, 630_000, 0]);
  const transactions = [expense('exact', '2026-12-28', 630_000)];
  const exact = calculateTrial7({ ...period, transactions });
  deepEqual([exact.remaining, exact.overLimit], [0, 0]);
  const zero = calculateTrial7({ ...period, limit: 0, transactions });
  deepEqual([zero.remaining, zero.overLimit], [0, 630_000]);
});

test('thử 7 ngày: dùng quy tắc VND nguyên và ngày ISO của dự án', () => {
  const input = { ...period, transactions: [] };
  throws(() => calculateTrial7({ ...input, limit: 630_000.5 }), /VND nguyên/);
  throws(() => calculateTrial7({ ...input, startDate: '2026-02-30' }), /Ngày không hợp lệ/);
  throws(() => calculateTrial7({ ...input, startDate: '9999-12-31' }), /Ngày không hợp lệ/);
  throws(() => calculateTrial7({
    ...input, transactions: [expense('invalid', '2026-12-28', -10_000)],
  }), /VND nguyên/);
});

test('thử 7 ngày: ngày 5 còn hai ngày sau hôm nay và chi tham khảo 90.000 đ/ngày', () => {
  const transactions = [expense('first', '2026-12-28', 200_000), expense('last', '2027-01-03', 250_000)];
  const result = calculateTrial7({ ...period, transactions, asOf: '2027-01-01' });
  deepEqual(result.progress, { phase: 'active', day: 5, totalDays: 7, daysLeft: 2, perDay: 90_000 });
  equal(result.spent, 450_000);
  deepEqual(result.transactions, transactions);
});

test('thử 7 ngày: phân biệt trước kỳ, ngày cuối và sau kỳ; cuối kỳ vẫn tính đủ tiền', () => {
  const transactions = [expense('last', '2027-01-03', 250_000)];
  for (const [asOf, phase, day, daysLeft] of [
    ['2026-12-27', 'upcoming', 0, 7],
    ['2027-01-03', 'active', 7, 0],
    ['2027-01-04', 'ended', 7, 0],
  ]) {
    const result = calculateTrial7({ ...period, transactions, asOf });
    deepEqual(result.progress, { phase, day, totalDays: 7, daysLeft, perDay: null });
    equal(result.spent, 250_000);
  }
  const result = calculateTrial7({ ...period, limit: 10_000, transactions, asOf: '2027-01-01' });
  equal(result.progress.perDay, null);
});
