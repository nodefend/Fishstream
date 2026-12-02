import { delayablePurchases, simulatePurchaseDelay } from '../src/core/cashflow.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const purchase = { id: 'purchase', name: 'Khoản mua', amount: 300_000, dueDate: '2026-12-05', status: 'confirmed' };
const bill = { id: 'rent', name: 'Hóa đơn', amount: 400_000, dueDate: '2026-12-06', status: 'confirmed' };
const basePlan = {
  ...createStudentPlan(), asOf: '2026-12-01', periodEnd: '2026-12-10', balance: 500_000,
  plannedItems: [purchase, bill],
};
const input = { itemId: purchase.id, delayedDate: '2026-12-08' };
const protectedIds = [bill.id, 'living'];

test('hoãn mua: dời khoản 300.000 đ từ ngày 5 sang ngày 8, thiếu 200.000 đ muộn hơn', () => {
  const result = simulatePurchaseDelay(deepFreeze(basePlan), input, protectedIds);
  equal(result.status, 'compared');
  equal(result.original.firstShortfall.date, '2026-12-06');
  equal(result.original.firstShortfall.original.gap, 200_000);
  equal(result.original.firstShortfall.due[0].id, bill.id);
  equal(result.days[5].delayed.balance, 100_000);
  equal(result.delayed.firstShortfall.date, '2026-12-08');
  equal(result.delayed.firstShortfall.delayed.gap, 200_000);
  deepEqual(result.delayed.firstShortfall.delayedDue.map(({ id, dueDate }) => [id, dueDate]), [
    [purchase.id, '2026-12-08'],
  ]);
  equal(result.days[4].delayedDue.length, 0);
  deepEqual([result.original.endingBalance, result.delayed.endingBalance], [-200_000, -200_000]);
  equal(result.days.every(({ original, delayed }) => original.income === 0 && delayed.income === 0), true);
});

test('hoãn mua: chọn khoản đã chốt chưa trả trong kỳ hoặc quá hạn, loại hóa đơn bảo vệ và khoản trả một phần', () => {
  const plan = {
    ...basePlan,
    plannedItems: [
      ...basePlan.plannedItems,
      { ...purchase, id: 'overdue', dueDate: '2026-11-30' },
      { ...purchase, id: 'future', dueDate: '2026-12-11' },
      { ...purchase, id: 'draft', status: 'pending' },
      { ...purchase, id: 'dismissed', status: 'dismissed' },
      { ...purchase, id: 'paid', status: 'paid' },
      { ...purchase, id: 'partial' },
      { ...purchase, id: 'zero', amount: 0 },
    ],
    transactions: [{ plannedItemId: 'partial', amount: 100_000 }],
  };
  deepEqual(delayablePurchases(plan, protectedIds).map(({ id }) => id), [purchase.id, 'overdue']);
  for (const itemId of [bill.id, 'future', 'draft', 'dismissed', 'paid', 'partial', 'zero', 'unknown']) {
    equal(simulatePurchaseDelay(plan, { ...input, itemId }, protectedIds).status, 'invalid_purchase', itemId);
  }
  const result = simulatePurchaseDelay(plan, { itemId: 'overdue', delayedDate: '2026-12-02' }, protectedIds);
  equal(result.days[0].original.balance, 200_000);
  equal(result.days[0].delayed.balance, 500_000);
  equal(result.days[4].delayedDue.find(({ id }) => id === 'partial').remaining, 200_000);
});

test('hoãn mua: ngoài kỳ loại khoản khỏi lịch hoãn và giữ nguyên khoản trong lịch gốc', () => {
  const result = simulatePurchaseDelay(basePlan, { ...input, delayedDate: '2026-12-11' }, protectedIds);
  equal(result.status, 'compared');
  equal(result.outsidePeriod, true);
  equal(result.original.endingBalance, -200_000);
  equal(result.delayed.endingBalance, 100_000);
  equal(result.delayed.firstShortfall, null);
  equal(result.days.some(({ delayedDue }) => delayedDue.some(({ id }) => id === purchase.id)), false);
});

test('hoãn mua: từ chối ngày sai, ngày đến hạn và kỳ đã kết thúc', () => {
  for (const delayedDate of ['', '2026-12-32', '2026-12-04', purchase.dueDate]) {
    equal(simulatePurchaseDelay(basePlan, { ...input, delayedDate }, protectedIds).status, 'invalid_delayed_date');
  }
  const overdue = { ...basePlan, plannedItems: [{ ...purchase, dueDate: '2026-11-30' }] };
  equal(simulatePurchaseDelay(overdue, { ...input, delayedDate: basePlan.asOf }).status, 'invalid_delayed_date');
  const ended = { ...basePlan, periodEnd: '2026-11-30' };
  equal(simulatePurchaseDelay(ended, input).status, 'period_ended');
  deepEqual(delayablePurchases(ended), []);
});

async function openPurchaseDelay(app) {
  await app.click('try');
  await app.click('try-purchase-delay');
  equal(app.dialog('trial').open, false);
  equal(app.dialog('purchase-delay').open, true);
}

const profile = createStudentPlan();
const storageKey = `fishstream:v1:${profile.profileId}:${profile.asOf}`;
const snapshot = JSON.stringify({
  schemaVersion: 5, profileId: profile.profileId, stageId: profile.asOf,
  plan: { ...profile, revision: 1, balance: 500_000, plannedItems: [
    { ...purchase, dueDate: '2026-12-26' },
    { ...bill, dueDate: '2026-12-27' },
  ] },
});

uiTest('hoãn mua: so sánh hai lịch, sửa ngày, Hủy và tải lại giữ nguyên bản lưu', async (app) => {
  await openPurchaseDelay(app);
  equal(app.state().trial, null);
  const choices = app.$('#purchase-delay-item');
  deepEqual([...choices.options].map(({ value }) => value), ['', purchase.id]);
  equal(document.activeElement, choices);
  await app.click('purchase-delay-compare');
  has(app.$('#purchase-delay-error').textContent, 'Chọn khoản mua');
  await app.fill('purchase-delay-item', purchase.id);
  await app.fill('purchase-delay-date', '2026-12-26');
  await app.click('purchase-delay-compare');
  has(app.$('#purchase-delay-error').textContent, 'Chọn ngày hợp lệ');
  await app.fill('purchase-delay-date', '2026-12-29');
  await app.click('purchase-delay-compare');
  const original = app.$('[data-purchase-summary="original"]');
  const delayed = app.$('[data-purchase-summary="delayed"]');
  has(original.textContent, '27/12/2026 · Thiếu 200.000 đ');
  has(delayed.textContent, '29/12/2026 · Thiếu 200.000 đ');
  has(delayed.textContent, 'Khoản đến hạn hôm đó: Khoản mua · 300.000 đ');
  for (const summary of [original, delayed]) has(summary.textContent, 'Số dư cuối kỳ: -200.000 đ');
  equal(app.$('[data-purchase-day="2026-12-27"] td:last-child strong').textContent, '100.000 đ');
  equal(app.storage.getItem(storageKey), snapshot);

  await app.fill('purchase-delay-date', '2027-01-01');
  equal(app.$('[data-purchase-summary="delayed"]'), null);
  await app.click('purchase-delay-compare');
  has(app.$('[data-purchase-summary="delayed"]').textContent, 'được dời ra ngoài kỳ này');
  has(app.$('[data-purchase-summary="delayed"]').textContent, 'Số dư cuối kỳ: 100.000 đ');

  await app.click('purchase-delay-cancel');
  equal(app.dialog('purchase-delay').open, false);
  equal(app.main('balance'), '500.000 đ');
  equal(app.storage.getItem(storageKey), snapshot);
  await openPurchaseDelay(app);
  equal(app.$('#purchase-delay-item').value, '');
  equal(app.$('#purchase-delay-date').value, '');
  app.reopen();
  equal(app.dialog('purchase-delay').open, false);
  deepEqual(app.state().plan.transactions, []);
  equal(app.storage.writes, 1);
  equal(app.storage.getItem(storageKey), snapshot);
}, () => {
  const storage = createFakeStorage();
  storage.setItem(storageKey, snapshot);
  return { storage };
});

uiTest('hoãn mua: hồ sơ mẫu chỉ có chi phí bảo vệ, giải thích thiếu khoản phù hợp', async (app) => {
  await openPurchaseDelay(app);
  has(app.$('#purchase-delay-error').textContent, 'Chưa có khoản mua đã chốt, chưa trả lần nào');
  equal(app.$('[data-action="purchase-delay-compare"]').hidden, true);
  equal(document.activeElement, app.$('[data-action="purchase-delay-cancel"]'));
  await app.click('purchase-delay-cancel');
  equal(app.storage.writes, 0);
});
