import { simulateSalaryDelay } from '../src/core/cashflow.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const bill = { id: 'bill', name: 'Hóa đơn', amount: 800_000, dueDate: '2026-12-05', status: 'confirmed' };
const schedule = { salaryText: '2.000.000', expectedDate: '2026-12-04', delayedDate: '2026-12-08' };
const basePlan = {
  ...createStudentPlan(),
  asOf: '2026-12-01',
  periodEnd: '2026-12-10',
  balance: 500_000,
  plannedItems: [bill],
};

test('lương trễ: ngày 5 thiếu 300.000, ngày 8 hồi về 1.700.000', () => {
  const result = simulateSalaryDelay(deepFreeze(basePlan), schedule);
  equal(result.status, 'compared');
  equal(result.days.length, 10);
  equal(result.original.firstShortfall, null);
  const { date, due, original, delayed } = result.delayed.firstShortfall;
  equal(date, '2026-12-05');
  deepEqual(due, [{ id: bill.id, name: bill.name, dueDate: bill.dueDate, remaining: 800_000 }]);
  deepEqual([original.balance, original.status, delayed.balance, delayed.gap], [1_700_000, 'ok', -300_000, 300_000]);
  equal(result.days[7].delayed.balance, 1_700_000);
  deepEqual([result.original.endingBalance, result.delayed.endingBalance], [1_700_000, 1_700_000]);
  deepEqual(result.days.filter(({ original: day }) => day.income).map(({ date }) => date), ['2026-12-04']);
  deepEqual(result.days.filter(({ delayed: day }) => day.income).map(({ date }) => date), ['2026-12-08']);
});

test('lương trễ: chỉ tính phần còn nợ, khoản quá hạn tính ngày đầu và chi ăn uống đã nằm trong số dư', () => {
  const overdue = { ...bill, dueDate: '2026-11-30' };
  const plan = {
    ...basePlan,
    plannedItems: [
      overdue, { ...overdue },
      { ...bill, id: 'paid', status: 'paid' },
      { ...bill, id: 'dismissed', status: 'dismissed' },
      { ...bill, id: 'next-period', dueDate: '2026-12-11' },
    ],
    transactions: [
      { plannedItemId: 'bill', amount: 600_000 },
      { plannedItemId: 'paid', amount: 800_000 },
      { category: 'food', amount: 200_000 },
    ],
  };
  const result = simulateSalaryDelay(plan, schedule);
  deepEqual(result.days[0].due.map(({ id, remaining }) => [id, remaining]), [['bill', 200_000]]);
  equal(result.days[0].original.balance, 300_000);
  equal(result.days[0].delayed.balance, 300_000);
  equal(result.days.slice(1).flatMap(({ due }) => due).length, 0);
  equal(result.delayed.endingBalance, 2_300_000);
});

test('lương trễ: cộng thu chi cùng ngày trước khi xác định thiếu, tách thiếu dự phòng', () => {
  const sameDay = simulateSalaryDelay(basePlan, { ...schedule, delayedDate: '2026-12-05' });
  equal(sameDay.delayed.firstShortfall, null);
  deepEqual(sameDay.days[4].delayed, { income: 2_000_000, balance: 1_700_000, status: 'ok', gap: 0 });
  const reserveGap = simulateSalaryDelay({
    ...basePlan, plannedItems: [{ ...bill, amount: 300_000 }],
  }, schedule);
  equal(reserveGap.delayed.firstShortfall, null);
  equal(reserveGap.delayed.firstReserveGap.date, '2026-12-05');
  deepEqual(reserveGap.days[4].delayed, { income: 0, balance: 200_000, status: 'short_reserve', gap: 100_000 });
});

test('lương trễ: lương ở ngày cuối được tính, lương ngoài kỳ được đánh dấu và loại khỏi kỳ', () => {
  const result = simulateSalaryDelay(basePlan, {
    ...schedule, expectedDate: '2026-12-10', delayedDate: '2026-12-11',
  });
  deepEqual([result.original.outsidePeriod, result.delayed.outsidePeriod], [false, true]);
  deepEqual([result.original.endingBalance, result.delayed.endingBalance], [1_700_000, -300_000]);
  equal(result.days.some(({ delayed }) => delayed.income > 0), false);
});

test('lương trễ: từ chối tiền, ngày hoặc kỳ không hợp lệ', () => {
  for (const [fields, status] of [
    [{ salaryText: '0' }, 'invalid_salary'],
    [{ salaryText: '-1' }, 'invalid_salary'],
    [{ expectedDate: '2026-11-30' }, 'invalid_expected_date'],
    [{ expectedDate: '2026-12-32' }, 'invalid_expected_date'],
    [{ delayedDate: '2026-12-04' }, 'invalid_delayed_date'],
    [{ delayedDate: '' }, 'invalid_delayed_date'],
  ]) {
    equal(simulateSalaryDelay(basePlan, { ...schedule, ...fields }).status, status);
  }
  equal(simulateSalaryDelay({ ...basePlan, periodEnd: '2026-11-30' }, schedule).status, 'period_ended');
});

const profile = createStudentPlan();
const storageKey = `fishstream:v1:${profile.profileId}:${profile.asOf}`;
const snapshot = JSON.stringify({
  schemaVersion: 5, profileId: profile.profileId, stageId: profile.asOf,
  plan: { ...profile, revision: 1, balance: 500_000, plannedItems: [{ ...bill, dueDate: '2026-12-26' }] },
});

uiTest('lương trễ: so sánh, thử lại, hủy và mở lại giữ nguyên bản lưu', async (app) => {
  const open = async () => {
    await app.click('try');
    await app.click('try-salary-delay');
    equal(app.dialog('trial').open, false);
    equal(app.dialog('salary').open, true);
    equal(app.state().trial, null);
  };
  await open();
  await app.fill('salary-amount', '2.000.000');
  await app.fill('salary-expected', '2026-12-25');
  await app.fill('salary-delayed', '2026-12-29');
  await app.click('salary-compare');
  has(app.$('[data-salary-summary="original"]').textContent, 'Đủ trả các khoản trong kỳ');
  const delayed = app.$('[data-salary-summary="delayed"]');
  has(delayed.textContent, '26/12/2026 · Thiếu 300.000 đ');
  has(delayed.textContent, 'Hóa đơn · 800.000 đ');
  has(delayed.textContent, 'Số dư cuối kỳ: 1.700.000 đ');
  has(app.$('[data-salary-day="2026-12-29"]').textContent, '1.700.000 đ');
  equal(app.storage.getItem(storageKey), snapshot);

  await app.fill('salary-delayed', '2027-01-01');
  equal(app.$('[data-salary-summary="delayed"]'), null);
  await app.click('salary-compare');
  has(app.$('[data-salary-summary="delayed"]').textContent, 'Thu nhập ngoài kỳ');
  has(app.$('[data-salary-summary="delayed"]').textContent, 'Số dư cuối kỳ: -300.000 đ');
  await app.click('salary-cancel');
  equal(app.dialog('salary').open, false);
  equal(app.main('balance'), '500.000 đ');
  deepEqual(app.state().plan.transactions, []);
  equal(app.storage.writes, 1);
  equal(app.storage.getItem(storageKey), snapshot);

  await open();
  equal(app.$('#salary-amount').value, '');
  app.reopen();
  equal(app.dialog('salary').open, false);
  equal(app.main('balance'), '500.000 đ');
  equal(app.storage.getItem(storageKey), snapshot);
}, () => {
  const storage = createFakeStorage();
  storage.setItem(storageKey, snapshot);
  return { storage };
});
