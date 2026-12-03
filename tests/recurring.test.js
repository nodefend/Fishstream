import { createStore } from '../src/app/store.js';
import { detectRecurringExpenses } from '../src/core/recurring.js';
import { createRecurringStudentPlan, sampleRecurringHistory } from '../src/data/sample-recurring.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const basePlan = createRecurringStudentPlan();
const recurringHistory = sampleRecurringHistory;
const storageKey = `fishstream:v1:${basePlan.profileId}:${basePlan.asOf}`;
const marketId = 'recurring:market:2026-12-28';
const longId = 'recurring:membership:2026-12-28';
const expected = 3_206_000;
const makeStore = (storage) => createStore({ basePlan, recurringHistory, getStorage: () => storage });
const proposal = (store, id) => store.getState().recurring.find((entry) => entry.id === id);

test('khoản lặp: nhóm theo merchant key, dùng tên mới nhất và trung vị nguyên VND', () => {
  const history = deepFreeze(recurringHistory.toReversed());
  const suggestions = detectRecurringExpenses(history, basePlan);
  const rent = suggestions.find(({ merchantKey }) => merchantKey === 'rent');
  deepEqual([rent.name, rent.amount, rent.cadence, rent.dueDate], ['Tiền phòng tháng 11', 1_965_000, 'monthly', '2026-12-25']);
  const market = suggestions.find(({ merchantKey }) => merchantKey === 'market');
  deepEqual([market.name, market.amount, market.cadence, market.dueDate], ['Chợ cuối tuần', 110_000, 'weekly', '2026-12-28']);
  deepEqual(market.evidence.map(({ date }) => date), ['2026-11-16', '2026-11-23', '2026-11-30']);
  const coffee = suggestions.filter(({ merchantKey }) => merchantKey === 'coffee');
  deepEqual(coffee.map(({ amount, cadence, dueDate }) => [amount, cadence, dueDate]), [
    [32_000, 'frequent', '2026-12-24'], [32_000, 'frequent', '2026-12-27'], [32_000, 'frequent', '2026-12-30'],
  ]);
  const long = suggestions.find(({ merchantKey }) => merchantKey === 'membership');
  deepEqual([long.amount, long.cadence, long.dueDate], [190_000, 'long', '2026-12-28']);
  equal(suggestions.some(({ merchantKey }) => merchantKey === 'mobile'), false);
  deepEqual(detectRecurringExpenses([...history, history[0]], basePlan), suggestions);
});

test('khoản lặp: kiểm ngưỡng tháng, tuần, 2–3 ngày và chu kỳ dài', () => {
  const recognize = (dates) => detectRecurringExpenses(dates.map((date, index) => ({
    id: String(index), name: 'Cùng tên', merchantKey: 'example', date, amount: index + 1,
  })), { asOf: '2026-12-01', periodEnd: '2027-01-31' });
  for (const dates of [
    ['2026-11-10'], ['2026-10-10', '2026-11-09'], ['2026-11-03', '2026-11-10'],
    ['2026-11-05', '2026-11-08'], ['2026-11-05', '2026-11-09', '2026-11-13'],
    ['2026-09-01', '2026-11-06'], ['2026-11-10', '2026-12-10'],
  ]) deepEqual(recognize(dates), [], dates.join(', '));
  equal(recognize(['2026-10-10', '2026-11-10'])[0].amount, 2);
  equal(recognize(['2026-11-05', '2026-11-07', '2026-11-10'])[0].cadence, 'frequent');
  equal(recognize(['2026-09-22', '2026-11-16'])[0].cadence, 'long');
  equal(recognize(['2026-09-12', '2026-11-16'])[0].cadence, 'long');
  const sameName = ['market-a', 'market-b'].map((merchantKey, index) => ({
    id: merchantKey, merchantKey, name: 'Chợ', amount: 25_000, date: index === 0 ? '2026-10-20' : '2026-11-20',
  }));
  deepEqual(detectRecurringExpenses(sameName, basePlan), []);
});

test('khoản lặp: trùng khóa và ngày dùng khoản khai báo, cùng khóa khác ngày vẫn độc lập', () => {
  const storage = createFakeStorage();
  const store = makeStore(storage);
  const { plan, budget } = store.getState();
  const rent = proposal(store, 'rent');
  equal(rent.declared, true);
  equal(rent.evidence.length, 2);
  deepEqual(plan.plannedItems.filter(({ merchantKey }) => merchantKey === 'rent').map(({ id, amount }) => [id, amount]), [['rent', 2_000_000]]);
  equal(plan.plannedItems.filter(({ merchantKey }) => merchantKey === 'coffee').length, 3);
  equal(budget.expected, expected);
  equal(store.respondToRecurring('rent', 'dismiss').status, 'item_unavailable');
  equal(storage.writes, 0);
});

test('khoản lặp: xác nhận, bỏ và khôi phục lặp lại không ghi thêm, đọc lại đúng trạng thái', () => {
  const storage = createFakeStorage();
  let store = makeStore(storage);
  const dismiss = () => store.respondToRecurring(marketId, 'dismiss');
  const restore = () => store.respondToRecurring(marketId, 'restore');
  const confirm = () => store.respondToRecurring(marketId, 'confirm');
  equal(confirm().status, 'committed');
  equal(confirm().status, 'unchanged');
  equal(store.getState().budget.expected, expected);
  equal(dismiss().status, 'committed');
  equal(dismiss().status, 'unchanged');
  equal(confirm().status, 'item_unavailable');
  equal(store.getState().budget.expected, expected - 110_000);
  equal(storage.writes, 2);
  store = makeStore(storage);
  equal(proposal(store, marketId).status, 'dismissed');
  equal(dismiss().status, 'unchanged');
  equal(restore().status, 'committed');
  equal(restore().status, 'unchanged');
  const reopened = makeStore(storage).getState();
  equal(reopened.budget.expected, expected);
  equal(reopened.plan.revision, 3);
  deepEqual(reopened.plan.plannedItems.filter(({ id }) => id === marketId).map(({ status }) => status), ['pending']);
  equal(reopened.plan.balance, basePlan.balance);
  deepEqual(reopened.plan.transactions, []);
  equal(storage.writes, 3);
  equal(JSON.parse(storage.getItem(storageKey)).schemaVersion, 8);
});

test('khoản lặp: chu kỳ dài chỉ vào dự kiến sau khi xác nhận', () => {
  const storage = createFakeStorage();
  let store = makeStore(storage);
  equal(proposal(store, longId).inPlan, false);
  equal(store.respondToRecurring(longId, 'confirm').status, 'committed');
  equal(store.respondToRecurring(longId, 'confirm').status, 'unchanged');
  store = makeStore(storage);
  equal(store.getState().budget.expected, expected + 190_000);
  equal(proposal(store, longId).status, 'confirmed');
  equal(store.respondToRecurring(longId, 'dismiss').status, 'committed');
  store = makeStore(storage);
  equal(proposal(store, longId).status, 'dismissed');
  equal(store.getState().budget.expected, expected);
  equal(store.respondToRecurring(longId, 'restore').status, 'committed');
  equal(store.respondToRecurring(longId, 'restore').status, 'unchanged');
  store = makeStore(storage);
  equal(proposal(store, longId).inPlan, false);
  equal(store.getState().budget.expected, expected);
  equal(storage.writes, 3);
});

test('khoản lặp: đọc bản lưu 7, giữ nguyên sổ và chặn phản hồi từ tab dùng bản cũ', () => {
  const storage = createFakeStorage();
  const transaction = { id: 'income', type: 'income', name: 'Khoản thu', amount: 50_000, date: basePlan.asOf };
  const legacyPlan = { ...createStudentPlan(), revision: 1, balance: 4_050_000, transactions: [transaction] };
  storage.setItem(storageKey, JSON.stringify({ schemaVersion: 7, profileId: basePlan.profileId, stageId: basePlan.asOf, plan: legacyPlan }));
  const open = makeStore(storage);
  const stale = makeStore(storage);
  equal(open.getState().source, 'saved');
  equal(proposal(open, 'rent').declared, true);
  equal(open.respondToRecurring(marketId, 'confirm').status, 'committed');
  const raw = storage.getItem(storageKey);
  equal(stale.respondToRecurring(marketId, 'dismiss').status, 'conflict');
  equal(storage.getItem(storageKey), raw);
  stale.reload();
  equal(proposal(stale, marketId).status, 'confirmed');
  deepEqual(stale.getState().plan.transactions, [transaction]);
  equal(stale.getState().plan.balance, 4_050_000);
});

test('khoản lặp: bản lưu có khóa sai được sao lưu và app mở mẫu', () => {
  const storage = createFakeStorage();
  const plan = { ...basePlan, revision: 1, plannedItems: [{ ...basePlan.plannedItems[0], merchantKey: '' }] };
  const raw = JSON.stringify({ schemaVersion: 8, profileId: basePlan.profileId, stageId: basePlan.asOf, plan });
  storage.setItem(storageKey, raw);
  const state = makeStore(storage).getState();
  equal(state.notice, 'corrupt_data');
  equal(state.budget.expected, expected);
  equal(storage.getItem(`${storageKey}:corrupt:1`), raw);
});

uiTest('khoản lặp: Tổng quan mở bằng chứng, bỏ, tải lại và khôi phục đúng khoản', async (app) => {
  const getRow = (id) => app.$(`[data-item="${id}"]`);
  const rent = getRow('rent');
  rent.querySelector('summary').click();
  equal(rent.querySelector('details').open, true);
  has(rent.textContent, '25/11/2026');
  has(rent.textContent, '1.965.000 đ');
  has(rent.textContent, 'Trùng khoản đã khai báo');
  equal(rent.querySelector('[data-recurring-action]'), null);
  equal(app.main('expected'), '3.206.000 đ');
  has(getRow(longId).textContent, 'Cần xác nhận');

  const respond = (id, action) => getRow(id).querySelector(`[data-recurring-action="${action}"]`).click();
  respond(marketId, 'dismiss');
  equal(app.main('expected'), '3.096.000 đ');
  equal(document.activeElement.dataset.recurringEvidence, marketId);
  app.reopen();
  has(getRow(marketId).textContent, 'Đã bỏ');
  respond(marketId, 'restore');
  equal(app.main('expected'), '3.206.000 đ');
  respond(marketId, 'confirm');
  app.reopen();
  has(getRow(marketId).textContent, 'Đã xác nhận');
  equal(app.main('balance'), '4.000.000 đ');
  await app.go('history');
  deepEqual(app.state().plan.transactions, []);
}, () => ({ basePlan, recurringHistory }));
