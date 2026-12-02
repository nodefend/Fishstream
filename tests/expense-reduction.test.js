import { reducibleExpenses, simulateExpenseReduction } from '../src/core/cashflow.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const expense = { id: 'optional', name: 'Khoản tùy chọn', amount: 300_000, dueDate: '2026-12-26', status: 'confirmed' };
const bill = { id: 'rent', name: 'Hóa đơn', amount: 400_000, dueDate: '2026-12-27', status: 'confirmed' };
const basePlan = {
  ...createStudentPlan(), balance: 500_000, plannedItems: [expense, bill],
};
const input = { itemId: expense.id, reductionText: '150.000' };

test('giảm chi: giảm 150.000 đ vẫn thiếu 50.000 đ ngày 6, giảm 200.000 đ đủ trả', () => {
  const plan = deepFreeze(basePlan);
  const reduced = simulateExpenseReduction(plan, input);
  equal(reduced.status, 'compared');
  equal(reduced.original.firstShortfall.date, '2026-12-27');
  equal(reduced.original.firstShortfall.original.gap, 200_000);
  equal(reduced.delayed.firstShortfall.date, '2026-12-27');
  equal(reduced.delayed.firstShortfall.delayed.gap, 50_000);
  deepEqual(reduced.delayed.firstShortfall.delayedDue, [{ id: bill.id, name: bill.name, dueDate: bill.dueDate, remaining: 400_000 }]);
  deepEqual([reduced.original.endingBalance, reduced.delayed.endingBalance], [-200_000, -50_000]);
  const purchaseDay = reduced.days.find(({ date }) => date === expense.dueDate);
  deepEqual([purchaseDay.due[0].remaining, purchaseDay.delayedDue[0].remaining], [300_000, 150_000]);
  equal(purchaseDay.delayedDue[0].dueDate, expense.dueDate);

  const enough = simulateExpenseReduction(plan, { ...input, reductionText: '200000' });
  equal(enough.delayed.firstShortfall, null);
  equal(enough.delayed.endingBalance, 0);
  equal(enough.original.endingBalance, -200_000);
  deepEqual(simulateExpenseReduction(plan, input), reduced);
});

test('giảm chi: có thể bỏ toàn bộ chi phí trong lịch thử, từ chối số tiền sai hoặc vượt giá', () => {
  for (const reductionText of ['', '0', '-100', '1,5', 'abc']) {
    equal(simulateExpenseReduction(basePlan, { ...input, reductionText }).status, 'invalid_reduction', reductionText);
  }
  deepEqual(simulateExpenseReduction(basePlan, { ...input, reductionText: '300.001' }),
    { status: 'reduction_exceeds_price', maximum: 300_000 });
  const full = simulateExpenseReduction(basePlan, { ...input, reductionText: '300.000' });
  equal(full.reducedAmount, 0);
  deepEqual(full.days.find(({ date }) => date === expense.dueDate).delayedDue, []);
  equal(full.delayed.endingBalance, 100_000);
});

test('giảm chi: chỉ chọn khoản đã chốt chưa trả trong kỳ, gồm ngày đầu và ngày cuối', () => {
  const plan = {
    ...basePlan,
    plannedItems: [
      ...basePlan.plannedItems,
      { ...expense, id: 'living' },
      { ...expense, id: 'today', dueDate: basePlan.asOf },
      { ...expense, id: 'last-day', dueDate: basePlan.periodEnd },
      { ...expense, id: 'overdue', dueDate: '2026-12-21' },
      { ...expense, id: 'future', dueDate: '2027-01-01' },
      { ...expense, id: 'pending', status: 'pending' },
      { ...expense, id: 'dismissed', status: 'dismissed' },
      { ...expense, id: 'paid', status: 'paid' },
      { ...expense, id: 'partial' },
      { ...expense, id: 'free', amount: 0 },
    ],
    transactions: [{ plannedItemId: 'partial', amount: 100_000 }],
  };
  deepEqual(reducibleExpenses(plan).map(({ id }) => id), [expense.id, 'today', 'last-day']);
  for (const itemId of ['rent', 'living', 'overdue', 'future', 'pending', 'dismissed', 'paid', 'partial', 'free', 'missing']) {
    equal(simulateExpenseReduction(plan, { ...input, itemId }).status, 'invalid_expense', itemId);
  }
  const compared = simulateExpenseReduction(plan, input);
  equal(compared.days[0].delayedDue.find(({ id }) => id === 'overdue').remaining, 300_000);
  equal(compared.days.find(({ date }) => date === expense.dueDate).delayedDue.find(({ id }) => id === 'partial').remaining, 200_000);
  const ended = { ...plan, periodEnd: '2026-12-21' };
  deepEqual(reducibleExpenses(ended), []);
  equal(simulateExpenseReduction(ended, input).status, 'period_ended');
});

const storageKey = `fishstream:v1:${basePlan.profileId}:${basePlan.asOf}`;
const snapshot = JSON.stringify({
  schemaVersion: 5, profileId: basePlan.profileId, stageId: basePlan.asOf,
  plan: { ...basePlan, revision: 1, transactions: [{
    id: 'food', type: 'expense', category: 'food', name: 'Bữa đã ghi', amount: 50_000, date: basePlan.asOf,
  }] },
});

async function openExpenseReduction(app) {
  await app.click('try');
  await app.click('try-expense-reduction');
  equal(app.dialog('trial').open, false);
  equal(app.dialog('expense-reduction').open, true);
}

uiTest('giảm chi: so sánh, thử lại, Hủy và tải lại giữ nguyên kế hoạch, Lịch sử và số dư', async (app) => {
  await app.go('history');
  const history = app.main('history');
  has(history, 'Bữa đã ghi');
  await app.go('overview');
  await openExpenseReduction(app);
  equal(app.state().trial, null);
  const select = app.$('#expense-reduction-item');
  deepEqual([...select.options].map(({ value }) => value), ['', expense.id]);
  equal(document.activeElement, select);
  const error = app.$('#expense-reduction-error');
  await app.click('expense-reduction-compare');
  has(error.textContent, 'Chọn khoản chi muốn giảm');
  await app.fill('expense-reduction-item', expense.id);
  await app.fill('expense-reduction-amount', '-100');
  await app.click('expense-reduction-compare');
  has(error.textContent, 'lớn hơn 0 đ');
  equal(app.$('#expense-reduction-amount').getAttribute('aria-invalid'), 'true');
  await app.fill('expense-reduction-amount', '300.001');
  await app.click('expense-reduction-compare');
  has(error.textContent, 'Mức giảm tối đa là 300.000 đ');

  await app.fill('expense-reduction-amount', '150.000');
  await app.click('expense-reduction-compare');
  const original = '[data-expense-reduction-summary="original"]';
  const reduced = '[data-expense-reduction-summary="delayed"]';
  has(app.$(original).textContent, '27/12/2026 · Thiếu 200.000 đ');
  has(app.$(reduced).textContent, '27/12/2026 · Thiếu 50.000 đ');
  has(app.$(reduced).textContent, 'Số dư cuối kỳ: -50.000 đ');
  await app.fill('expense-reduction-amount', '200.000');
  equal(app.$(reduced), null);
  await app.click('expense-reduction-compare');
  has(app.$(reduced).textContent, 'Đủ trả các khoản trong kỳ');
  has(app.$(reduced).textContent, 'Số dư cuối kỳ: 0 đ');
  equal(app.storage.getItem(storageKey), snapshot);

  await app.click('expense-reduction-cancel');
  equal(app.main('balance'), '500.000 đ');
  equal(app.storage.getItem(storageKey), snapshot);
  await openExpenseReduction(app);
  equal(app.$('#expense-reduction-amount').value, '');
  await app.fill('expense-reduction-item', expense.id);
  await app.fill('expense-reduction-amount', '150.000');
  app.reopen();
  equal(app.dialog('expense-reduction').open, false);
  equal(app.main('balance'), '500.000 đ');
  await app.go('history');
  equal(app.main('history'), history);
  equal(app.storage.getItem(storageKey), snapshot);
  equal(app.storage.writes, 1);
}, () => {
  const storage = createFakeStorage();
  storage.setItem(storageKey, snapshot);
  return { storage };
});

uiTest('giảm chi: giải thích khi hồ sơ chỉ có khoản thiết yếu', async (app) => {
  await openExpenseReduction(app);
  has(app.$('#expense-reduction-error').textContent, 'Chưa có khoản chi tùy chọn đã chốt');
  equal(app.$('[data-action=expense-reduction-compare]').hidden, true);
  equal(document.activeElement, app.$('[data-action=expense-reduction-cancel]'));
  await app.click('expense-reduction-cancel');
  equal(app.storage.writes, 0);
});
