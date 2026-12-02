import { createStore } from '../src/app/store.js';
import { calculateBudget } from '../src/core/budget.js';
import {
  addEntry, assertLedger, correctTransaction, effectiveTransactions, usesExtendedLedger,
} from '../src/core/ledger.js';
import { trackGoal } from '../src/core/goal-progress.js';
import { calculateTrial7 } from '../src/core/trial7.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

// Chặng 3: mục 3.1 sổ giao dịch (thu, chi phát sinh, sửa, đảo), 3.2 thanh toán tiền trọ và tiền ăn,
// 3.3 sửa và xóa lần ghi tiền đã dành.

const KEY = 'fishstream:v1:demo-student:2026-12-22';
const AS_OF = '2026-12-22';

function setup(storage = createFakeStorage()) {
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `id-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
const saved = (storage) => JSON.parse(storage.data.get(KEY));
const planOf = (store) => store.getState().plan;
const balanceOf = (store) => planOf(store).balance;
const last = (store) => planOf(store).transactions.at(-1);
const effectiveIds = (store) => effectiveTransactions(planOf(store).transactions).map(({ id }) => id);

function entry(store, fields) {
  const result = store.startEntry();
  return result.status === 'ready' ? store.recordEntry(result.request, fields) : result;
}
const income = (store, amountText, nameText = 'Làm thêm') => entry(store, { type: 'income', nameText, amountText, date: AS_OF });
const spend = (store, amountText, { nameText = 'Sửa xe', category = 'transport', date = AS_OF } = {}) => entry(store, {
  type: 'expense', nameText, amountText, date, category,
});

/** Sửa như trên giao diện: các ô điền sẵn từ giao dịch, chỉ đổi phần được nêu. */
function editChange(transaction, over = {}) {
  return {
    kind: 'edit', nameText: transaction.name, amountText: String(transaction.amount), date: transaction.date,
    category: transaction.category, ...over,
  };
}
function edit(store, id, over) {
  const result = store.startCorrection(id);
  if (result.status !== 'ready') return result;
  return store.applyCorrection(result.request, editChange(result.request.transaction, over));
}
function reverse(store, id) {
  const result = store.startCorrection(id);
  return result.status === 'ready' ? store.applyCorrection(result.request, { kind: 'reverse' }) : result;
}
function buy(store, priceText, name = 'Tai nghe') {
  store.startNewTrial({ name, priceText });
  const result = store.requestCommit();
  return (result.status === 'needs_confirmation' ? store.confirmCommit(result.confirmation) : result).itemId;
}
function pay(store, itemId, text) {
  const result = store.startPayment(itemId);
  if (result.status !== 'ready') return result;
  return store.recordPayment(result.request, text ?? String(result.request.remaining));
}
const remainingOf = (store, itemId) => store.getState().payments[itemId].remaining;
const statusOf = (store, itemId) => planOf(store).plannedItems.find(({ id }) => id === itemId).status;
const trial7 = (store, startDate = '2026-12-18', limit = 630_000) => calculateTrial7({
  limit, startDate, transactions: planOf(store).transactions, asOf: AS_OF,
});
const menuSpent = (store) => store.getState().menu.summary.spent;
const createMenu = (store) => store.createMenu({
  budgetText: '1.000.000', startDate: '2026-12-18', days: 7, slots: ['lunch', 'dinner'],
});

// 3.1 Sổ giao dịch: ca nghiệm thu

test('sổ: 4.000.000 thu 500.000, chi 200.000 → 4.300.000; sửa 250.000 → 4.250.000; đảo → 4.500.000', () => {
  const { store, storage, open } = setup();
  equal(balanceOf(store), 4_000_000);
  equal(income(store, '500.000').status, 'committed');
  equal(balanceOf(store), 4_500_000);
  equal(spend(store, '200.000').status, 'committed');
  equal(balanceOf(store), 4_300_000);
  const spentId = last(store).id;

  // Xem lại trước khi sửa: chỉ đọc, không ghi gì.
  const { request } = store.startCorrection(spentId);
  const change = editChange(request.transaction, { amountText: '250.000' });
  const { writes } = storage;
  const preview = store.previewCorrection(request, change);
  equal(preview.status, 'valid');
  deepEqual(preview.preview.balance, { before: 4_300_000, after: 4_250_000 });
  deepEqual([preview.preview.original.amount, preview.preview.replacement.amount], [200_000, 250_000]);
  equal(storage.writes, writes);

  equal(store.applyCorrection(request, change).status, 'committed');
  equal(balanceOf(store), 4_250_000);
  // Xác nhận lặp cùng lần sửa không ghi thêm.
  deepEqual(store.applyCorrection(request, change), { status: 'already_recorded' });
  equal(balanceOf(store), 4_250_000);
  const replacement = last(store);
  deepEqual([replacement.replaces, replacement.amount, replacement.category], [spentId, 250_000, 'transport']);

  equal(reverse(store, replacement.id).status, 'committed');
  equal(balanceOf(store), 4_500_000);
  const { transactions } = planOf(store);
  deepEqual(transactions.map(({ type, amount }) => [type, amount]), [
    ['income', 500_000], ['expense', 200_000], ['reversal', 200_000], ['expense', 250_000], ['reversal', 250_000],
  ]);
  deepEqual(effectiveIds(store), [transactions[0].id]);
  equal(saved(storage).schemaVersion, 7);

  const reopened = open();
  deepEqual(reopened.getState().plan, planOf(store));
  equal(reopened.getState().budget.balance, 4_500_000);
  equal(reopened.startCorrection(spentId).status, 'already_reversed');
  equal(reopened.startCorrection(transactions[2].id).status, 'not_editable');
  equal(reopened.startCorrection('khong-co').status, 'not_found');
});

test('sổ: mở hộp, xem lại rồi bỏ thì không ghi; Hủy của khoản thu chi cũng không ghi', () => {
  const { store, storage } = setup();
  spend(store, '200.000');
  const before = planOf(store);
  const { writes } = storage;
  const opened = store.startCorrection(last(store).id);
  store.previewCorrection(opened.request, { kind: 'reverse' });
  store.previewCorrection(opened.request, editChange(opened.request.transaction, { amountText: '1' }));
  store.startEntry();
  equal(storage.writes, writes);
  deepEqual(planOf(store), before);
});

test('sổ: kiểm tra đầu vào khi ghi khoản thu chi', () => {
  const { store, storage } = setup();
  const { writes } = storage;
  equal(entry(store, { type: 'gift', nameText: 'A', amountText: '1', date: AS_OF }).status, 'invalid_type');
  equal(entry(store, { type: 'income', nameText: '  ', amountText: '1', date: AS_OF }).status, 'invalid_name');
  deepEqual(entry(store, { type: 'income', nameText: 'A', amountText: '0', date: AS_OF }), { status: 'invalid_amount', error: 'zero' });
  deepEqual(entry(store, { type: 'income', nameText: 'A', amountText: '-5', date: AS_OF }), { status: 'invalid_amount', error: 'format' });
  equal(entry(store, { type: 'income', nameText: 'A', amountText: '1', date: '2026-02-30' }).status, 'invalid_date');
  equal(spend(store, '1', { category: 'shopping' }).status, 'invalid_category');
  deepEqual(spend(store, '4.000.001'), { status: 'invalid_amount', error: 'over_balance' });
  equal(storage.writes, writes);
  // Khoản chi đúng bằng số dư thì ghi được, số dư về 0.
  equal(spend(store, '4.000.000').status, 'committed');
  equal(balanceOf(store), 0);
});

test('sổ: xác nhận lặp, kế hoạch đã đổi, nháp đang mở và tab khác đã lưu đều không ghi thêm', () => {
  const { store, storage, open } = setup();
  const first = store.startEntry().request;
  const fields = { type: 'income', nameText: 'Học bổng', amountText: '300.000', date: AS_OF };
  equal(store.recordEntry(first, fields).status, 'committed');
  deepEqual(store.recordEntry(first, fields), { status: 'already_recorded' });
  equal(balanceOf(store), 4_300_000);

  const stale = store.startCorrection(last(store).id).request;
  spend(store, '10.000');
  deepEqual(store.applyCorrection(stale, { kind: 'reverse' }), { status: 'plan_changed' });
  deepEqual(store.previewCorrection(stale, { kind: 'reverse' }), { status: 'plan_changed' });

  const fresh = store.startCorrection(last(store).id).request;
  store.startNewTrial({ name: 'Nháp', priceText: '1' });
  equal(store.startCorrection(last(store).id).status, 'draft_in_progress');
  equal(store.applyCorrection(fresh, { kind: 'reverse' }).status, 'draft_in_progress');
  equal(store.startEntry().status, 'draft_in_progress');
  store.cancelTrial();

  const other = open();
  income(other, '1.000');
  const raw = storage.data.get(KEY);
  equal(store.applyCorrection(fresh, { kind: 'reverse' }).status, 'conflict');
  equal(storage.data.get(KEY), raw);
});

test('sổ: sửa không đổi gì, tên trống, số 0, ngày sai, danh mục lạ đều bị chặn', () => {
  const { store, storage } = setup();
  spend(store, '200.000');
  const { writes } = storage;
  const id = last(store).id;
  equal(edit(store, id).status, 'no_change');
  equal(edit(store, id, { nameText: ' ' }).status, 'invalid_name');
  deepEqual(edit(store, id, { amountText: '0' }), { status: 'invalid_amount', error: 'zero' });
  equal(edit(store, id, { date: '2026-13-01' }).status, 'invalid_date');
  equal(edit(store, id, { category: 'shopping' }).status, 'invalid_category');
  deepEqual(edit(store, id, { amountText: '4.200.001' }), { status: 'invalid_amount', error: 'over_balance' });
  equal(storage.writes, writes);
  // Đổi tên hoặc danh mục là một lần sửa hợp lệ, số dư giữ nguyên.
  equal(edit(store, id, { category: 'study' }).status, 'committed');
  equal(balanceOf(store), 3_800_000);
  equal(last(store).category, 'study');
});

test('sổ: đảo khoản thu khi số dư không đủ bị chặn, số dư không âm', () => {
  const { store } = setup();
  income(store, '500.000');
  const incomeId = last(store).id;
  spend(store, '4.200.000');
  equal(balanceOf(store), 300_000);
  deepEqual(reverse(store, incomeId), { status: 'invalid_amount', error: 'over_balance' });
  // Sửa khoản thu nhỏ đi trong giới hạn số dư thì được.
  equal(edit(store, incomeId, { amountText: '300.000' }).status, 'committed');
  equal(balanceOf(store), 100_000);
});

// 3.2 Thanh toán khoản dự kiến

test('thanh toán: khoản 400.000 trả 150.000 còn 250.000; đảo thì còn 400.000, số dư tăng lại 150.000', () => {
  const { store, open } = setup();
  const itemId = buy(store, '400.000');
  equal(pay(store, itemId, '150.000').status, 'committed');
  deepEqual([remainingOf(store, itemId), balanceOf(store)], [250_000, 3_850_000]);
  equal(store.getState().budget.expected, 3_250_000);
  const paymentId = last(store).id;

  const { request } = store.startCorrection(paymentId);
  deepEqual(request.item, { id: itemId, name: 'Tai nghe', amount: 400_000, paid: 150_000, remaining: 250_000 });
  const preview = store.previewCorrection(request, { kind: 'reverse' }).preview;
  deepEqual([preview.item.before.remaining, preview.item.after.remaining, preview.item.paidAfter], [250_000, 400_000, false]);
  equal(store.applyCorrection(request, { kind: 'reverse' }).status, 'committed');
  deepEqual([remainingOf(store, itemId), balanceOf(store), statusOf(store, itemId)], [400_000, 4_000_000, 'confirmed']);
  equal(store.getState().budget.expected, 3_400_000);
  // Khoản đã có dấu vết giao dịch vẫn không sửa, không xóa được.
  equal(store.startEditTrial(itemId).status, 'has_payments');
  equal(store.removeItem(itemId).status, 'has_payments');

  // Trả đủ rồi đảo: khoản quay về chưa trả đủ.
  equal(pay(store, itemId).status, 'committed');
  deepEqual([remainingOf(store, itemId), statusOf(store, itemId), balanceOf(store)], [0, 'paid', 3_600_000]);
  equal(reverse(store, last(store).id).status, 'committed');
  deepEqual([remainingOf(store, itemId), statusOf(store, itemId), balanceOf(store)], [400_000, 'confirmed', 4_000_000]);
  const reopened = open();
  deepEqual(reopened.getState().payments[itemId], { paid: 0, remaining: 400_000 });
  equal(reopened.getState().plan.balance, 4_000_000);
});

test('thanh toán: sửa số tiền giữ phần còn phải trả; vượt giá khoản bị chặn; sửa thành đủ thì khoản đã trả', () => {
  const { store, open } = setup();
  const itemId = buy(store, '400.000');
  pay(store, itemId, '150.000');
  equal(edit(store, last(store).id, { amountText: '300.000' }).status, 'committed');
  deepEqual([remainingOf(store, itemId), balanceOf(store)], [100_000, 3_700_000]);
  pay(store, itemId, '50.000');
  // Còn 50.000: lần trả 300.000 chỉ được tăng tới 350.000.
  const firstPayment = effectiveTransactions(planOf(store).transactions)[0];
  deepEqual(edit(store, firstPayment.id, { amountText: '350.001' }), { status: 'invalid_amount', error: 'over_remaining' });
  equal(edit(store, firstPayment.id, { amountText: '350.000' }).status, 'committed');
  deepEqual([remainingOf(store, itemId), statusOf(store, itemId), balanceOf(store)], [0, 'paid', 3_600_000]);
  // Thanh toán khoản mua từ bản cũ chưa có danh mục thì giữ không danh mục khi sửa.
  equal(last(store).category, undefined);
  deepEqual(open().getState().plan, planOf(store));
});

test('tiền trọ, tiền ăn: trả được; tiền ăn dùng một giao dịch cho khoản dự kiến, Thực đơn và kỳ thử 7 ngày', () => {
  const { store, open } = setup();
  equal(pay(store, 'rent').status, 'committed');
  deepEqual([last(store).category, last(store).amount, statusOf(store, 'rent'), balanceOf(store)],
    ['housing', 2_000_000, 'paid', 2_000_000]);
  equal(store.getState().budget.expected, 1_000_000);
  equal(createMenu(store).status, 'committed');
  equal(pay(store, 'living', '300.000').status, 'committed');
  const living = last(store);
  deepEqual([living.category, living.plannedItemId, living.date], ['food', 'living', AS_OF]);
  deepEqual([remainingOf(store, 'living'), balanceOf(store)], [700_000, 1_700_000]);
  equal(menuSpent(store), 300_000);
  deepEqual(trial7(store).transactions.map(({ id }) => id), [living.id]);
  equal(trial7(store).spent, 300_000);
  // Cùng giao dịch: không có dòng Ăn uống thứ hai trong sổ.
  equal(planOf(store).transactions.filter(({ category }) => category === 'food').length, 1);

  // Sửa số tiền: cả ba nơi cùng đổi. Đảo: cả ba nơi cùng bỏ.
  equal(edit(store, living.id, { amountText: '320.000' }).status, 'committed');
  deepEqual([remainingOf(store, 'living'), menuSpent(store), trial7(store).spent, balanceOf(store)],
    [680_000, 320_000, 320_000, 1_680_000]);
  equal(reverse(store, last(store).id).status, 'committed');
  deepEqual([remainingOf(store, 'living'), menuSpent(store), trial7(store).spent, balanceOf(store)],
    [1_000_000, 0, 0, 2_000_000]);
  const reopened = open();
  deepEqual(reopened.getState().plan, planOf(store));
  equal(reopened.getState().menu.summary.spent, 0);
});

// Ăn uống liên kết bữa

test('ăn uống: giao dịch của bữa tính một lần; sửa số tiền, ngày; đổi danh mục bị chặn; đảo đưa bữa về chưa thực hiện', () => {
  const { store, storage, open } = setup();
  createMenu(store);
  const mealId = '2026-12-18:lunch';
  const { request } = store.startFoodExpense(mealId);
  equal(store.recordFoodExpense(request, { nameText: 'Cơm trưa', amountText: '200.000', date: '2026-12-18' }).status, 'committed');
  const meal = () => planOf(store).menu.meals.find(({ id }) => id === mealId);
  deepEqual([menuSpent(store), trial7(store).spent, meal().status, balanceOf(store)], [200_000, 200_000, 'eaten', 3_800_000]);
  const version = planOf(store).menu.version;

  equal(edit(store, last(store).id, { amountText: '250.000' }).status, 'committed');
  deepEqual([menuSpent(store), trial7(store).spent, trial7(store).transactions.length, meal().status],
    [250_000, 250_000, 1, 'eaten']);
  equal(last(store).mealId, mealId);
  equal(edit(store, last(store).id, { date: '2026-12-20' }).status, 'committed');
  deepEqual([menuSpent(store), trial7(store).spent], [250_000, 250_000]);
  const { writes } = storage;
  equal(edit(store, last(store).id, { date: '2026-12-25' }).status, 'outside_menu_period');
  equal(edit(store, last(store).id, { category: 'other' }).status, 'meal_link');
  equal(storage.writes, writes);

  equal(reverse(store, last(store).id).status, 'committed');
  deepEqual([menuSpent(store), trial7(store).spent, meal().status, balanceOf(store)], [0, 0, 'planned', 4_000_000]);
  equal(planOf(store).menu.version, version + 1);
  const reopened = open();
  deepEqual(reopened.getState().plan, planOf(store));
  // Bữa đã quay về chưa thực hiện nên ghi lại được.
  equal(reopened.startFoodExpense(mealId).status, 'ready');
});

test('ăn uống phát sinh: đổi danh mục hoặc ngày thì tổng chỉ tính đúng danh mục và kỳ mới', () => {
  const { store } = setup();
  createMenu(store);
  const { request } = store.startFoodExpense();
  store.recordFoodExpense(request, { nameText: 'Đi chợ', amountText: '100.000', date: '2026-12-20' });
  deepEqual([menuSpent(store), trial7(store).spent], [100_000, 100_000]);
  equal(edit(store, last(store).id, { category: 'other' }).status, 'committed');
  deepEqual([menuSpent(store), trial7(store).spent, balanceOf(store)], [0, 0, 3_900_000]);
  equal(edit(store, last(store).id, { category: 'food', date: '2026-12-26' }).status, 'committed');
  // Kỳ thử 18–24 và thực đơn 18–24 không còn tính; kỳ thử 20–26 tính.
  deepEqual([menuSpent(store), trial7(store).spent, trial7(store, '2026-12-20').spent], [0, 0, 100_000]);
});

// Hàm thuần và bản lưu

test('hàm thuần: không sửa đầu vào; đảo lặp và mã trùng bị từ chối', () => {
  const plan = deepFreeze(addEntry(createStudentPlan(), {
    id: 'a', type: 'expense', name: 'Sách', amount: 50_000, date: AS_OF, category: 'study',
  }));
  const reversed = correctTransaction(plan, { transactionId: 'a', reversalId: 'r', date: AS_OF });
  equal(reversed.balance, 4_000_000);
  throws(() => correctTransaction(reversed, { transactionId: 'a', reversalId: 'r2', date: AS_OF }), /already_reversed/);
  throws(() => correctTransaction(plan, { transactionId: 'a', reversalId: 'a', date: AS_OF }), /đã được ghi/);
  throws(() => correctTransaction(plan, { transactionId: 'a', reversalId: 'r', date: AS_OF,
    replacement: { id: 'r', name: 'Sách', amount: 1, date: AS_OF, category: 'study' } }), /đã được ghi/);
  equal(usesExtendedLedger(plan.transactions), true);
  equal(usesExtendedLedger([{ type: 'expense', category: 'food' }]), false);
  assertLedger(reversed);
  equal(calculateBudget(reversed).balance, 4_000_000);
});

function extendedSave() {
  const ctx = setup();
  const itemId = buy(ctx.store, '400.000');
  pay(ctx.store, itemId, '150.000');
  income(ctx.store, '500.000');
  spend(ctx.store, '200.000');
  edit(ctx.store, last(ctx.store).id, { amountText: '250.000' });
  return { ...ctx, itemId };
}

test('bản lưu 7: ghi khi có sổ mở rộng, đọc lại đúng; bản chỉ có dữ liệu cũ ghi như trước', () => {
  const { storage, open } = extendedSave();
  equal(saved(storage).schemaVersion, 7);
  const reopened = open();
  deepEqual([reopened.getState().source, reopened.getState().notice], ['saved', null]);
  const simple = setup();
  pay(simple.store, buy(simple.store, '400.000'), '100.000');
  equal(saved(simple.storage).schemaVersion, 4);
});

for (const [label, change] of [
  ['bản 6 có khoản thu', (data) => { data.schemaVersion = 6; }],
  ['dòng đảo lệch số tiền', ({ plan }) => { plan.transactions.find(({ type }) => type === 'reversal').amount += 1; }],
  ['dòng đảo trỏ tới giao dịch lạ', ({ plan }) => { plan.transactions.find(({ type }) => type === 'reversal').reverses = 'la'; }],
  ['đảo hai lần', ({ plan }) => { plan.transactions.push({ ...plan.transactions.find(({ type }) => type === 'reversal'), id: 'dao-2' }); }],
  ['bản sửa không có dòng đảo', ({ plan }) => {
    plan.transactions = plan.transactions.filter(({ type }) => type !== 'reversal');
  }],
  ['bản sửa đổi liên kết', ({ plan }) => { plan.transactions.at(-1).plannedItemId = plan.plannedItems[2].id; }],
  // Bản sửa tự nó hợp lệ như một khoản thu; chỉ kiểm tra "giữ loại của giao dịch gốc" bắt được.
  ['bản sửa đổi loại', ({ plan }) => {
    const replacement = plan.transactions.at(-1);
    replacement.type = 'income';
    delete replacement.category;
  }],
  ['khoản thu có danh mục', ({ plan }) => { plan.transactions.find(({ type }) => type === 'income').category = 'food'; }],
  ['danh mục lạ', ({ plan }) => { plan.transactions.at(-1).category = 'shopping'; }],
  ['loại lạ', ({ plan }) => { plan.transactions.at(-1).type = 'transfer'; }],
  ['bữa ở danh mục khác', ({ plan }) => { plan.transactions.at(-1).mealId = 'x'; }],
]) {
  test(`bản lưu sổ mở rộng hỏng (${label}): mở hồ sơ mẫu, giữ bản sao`, () => {
    const { storage, open } = extendedSave();
    const data = saved(storage);
    change(data);
    const raw = JSON.stringify(data);
    storage.data.set(KEY, raw);
    const state = open().getState();
    equal(state.notice, 'corrupt_data');
    deepEqual(state.plan, createStudentPlan());
    equal(storage.data.get(`${KEY}:corrupt:1`), raw);
  });
}

// 3.3 Sửa và xóa lần ghi tiền đã dành

function goalStore() {
  const ctx = setup();
  ctx.store.startGoalDraft();
  ctx.store.selectGoalOption('cut-all');
  ctx.store.commitGoal();
  buy(ctx.store, '800.000', 'Bàn phím');
  return ctx;
}
const progress = (store) => store.getState().goal.progress;
const numbers = (p) => [p.saved, p.remaining, p.periods[7]?.total ?? null, p.reachedPeriod];
function contribute(store, text) {
  const { request } = store.startContribution();
  return store.recordContribution(request, text);
}

test('tiết kiệm: ghi 2.200.000, sửa thành 3.000.000, xóa; tiến độ và mốc tính lại, số dư và sổ không đổi', () => {
  const { store, storage, open } = goalStore();
  const plan0 = planOf(store);
  deepEqual(numbers(progress(store)), [6_000_000, 24_000_000, 29_200_000, 9]);
  contribute(store, '2.200.000');
  deepEqual(numbers(progress(store)), [8_200_000, 21_800_000, 29_200_000, 9]);
  const [{ id, date }] = progress(store).contributions;

  const edit3 = store.startContributionEdit(id);
  deepEqual([edit3.request.amount, edit3.request.date], [2_200_000, date]);
  const check = store.checkContributionEdit(edit3.request, '3.000.000');
  deepEqual(numbers(check.progress), [9_000_000, 21_000_000, 30_000_000, 8]);
  equal(store.checkContributionEdit(edit3.request, '2.200.000').status, 'no_change');
  equal(store.saveContributionEdit(edit3.request, '3.000.000').status, 'committed');
  deepEqual(numbers(progress(store)), [9_000_000, 21_000_000, 30_000_000, 8]);
  deepEqual(progress(store).contributions.map(({ amount, date: day }) => [amount, day]), [[3_000_000, date]]);
  // Xác nhận lặp lần sửa: kế hoạch đã đổi nên không lưu thêm.
  equal(store.saveContributionEdit(edit3.request, '3.500.000').status, 'plan_changed');
  deepEqual(numbers(open().getState().goal.progress), [9_000_000, 21_000_000, 30_000_000, 8]);

  const removal = store.startContributionRemoval(id);
  deepEqual(numbers(removal.request.after), [6_000_000, 24_000_000, 29_200_000, 9]);
  equal(store.removeContribution(removal.request).status, 'committed');
  deepEqual(numbers(progress(store)), [6_000_000, 24_000_000, 29_200_000, 9]);
  deepEqual(store.removeContribution(removal.request), { status: 'not_found' });
  deepEqual(numbers(open().getState().goal.progress), [6_000_000, 24_000_000, 29_200_000, 9]);
  // G5: số dư, sổ giao dịch và khoản dự kiến giữ nguyên ở mọi bước.
  const plan = planOf(store);
  deepEqual([plan.balance, plan.transactions, plan.plannedItems], [plan0.balance, plan0.transactions, plan0.plannedItems]);
  equal(saved(storage).plan.goal.contributions, undefined);
});

test('tiết kiệm: sửa, xóa bị chặn khi có nháp, sai số tiền, lần ghi lạ; vẫn sửa được khi đã đủ tiền', () => {
  const { store, storage } = goalStore();
  contribute(store, '2.200.000');
  const [{ id }] = progress(store).contributions;
  const { writes } = storage;
  equal(store.startContributionEdit('la').status, 'not_found');
  equal(store.startContributionRemoval('la').status, 'not_found');
  const { request } = store.startContributionEdit(id);
  deepEqual(store.saveContributionEdit(request, '0'), { status: 'invalid_amount', error: 'zero' });
  deepEqual(store.saveContributionEdit(request, 'abc'), { status: 'invalid_amount', error: 'format' });
  store.startNewTrial({ name: 'Nháp', priceText: '1' });
  equal(store.startContributionEdit(id).status, 'draft_in_progress');
  equal(store.saveContributionEdit(request, '1.000.000').status, 'draft_in_progress');
  equal(store.startContributionRemoval(id).status, 'draft_in_progress');
  store.cancelTrial();
  equal(storage.writes, writes);

  contribute(store, '22.000.000');
  equal(progress(store).remaining, 0);
  equal(store.startContribution().status, 'goal_reached');
  const again = store.startContributionEdit(id).request;
  equal(store.saveContributionEdit(again, '1.000.000').status, 'committed');
  // 6.000.000 ban đầu + 1.000.000 + 22.000.000 = 29.000.000, còn thiếu 1.000.000.
  equal(progress(store).remaining, 1_000_000);
});

test('tiết kiệm: chốt lại lộ trình và thử khoản mua không đổi số đã dành sau khi sửa', () => {
  const { store } = goalStore();
  contribute(store, '2.200.000');
  const [{ id }] = progress(store).contributions;
  store.saveContributionEdit(store.startContributionEdit(id).request, '3.000.000');
  store.startGoalDraft();
  store.selectGoalOption('cut-dining');
  store.commitGoal();
  equal(progress(store).saved, 9_000_000);
  store.startNewTrial({ name: 'Mua thêm', priceText: '500.000' });
  const { trial } = store.getState();
  deepEqual([trial.goalImpact.before.saved, trial.goalImpact.after.saved], [9_000_000, 9_000_000]);
  store.cancelTrial();
  // Lộ trình chốt lại vẫn tính từ cùng các lần ghi.
  const goal = planOf(store).goal;
  equal(trackGoal(goal, { asOf: AS_OF }).contributed, 3_000_000);
});
