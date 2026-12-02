import { createStore } from '../src/app/store.js';
import { calculateBudget } from '../src/core/budget.js';
import { addPayment, assertLedger, hasPayments } from '../src/core/ledger.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { dismissItem, startEditItem } from '../src/simulation/draft.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const KEY = 'fishstream:v1:demo-student:2026-12-22';

function setup() {
  const storage = createFakeStorage();
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `id-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
function add(store, priceText, name = 'Tai nghe') {
  store.startNewTrial({ name, priceText });
  const result = store.requestCommit();
  return (result.status === 'needs_confirmation' ? store.confirmCommit(result.confirmation) : result).itemId;
}
function setupItem(priceText = '400.000') {
  const all = setup();
  return { ...all, itemId: add(all.store, priceText) };
}
/** Một lần thanh toán như trên giao diện; không nêu số tiền thì trả hết phần còn lại. */
function payPart(store, itemId, text) {
  const result = store.startPayment(itemId);
  if (result.status !== 'ready') return result;
  return store.recordPayment(result.request, text ?? String(result.request.remaining));
}
const payAll = (store, itemId) => payPart(store, itemId);
const itemOf = (store, id) => store.getState().plan.plannedItems.find((item) => item.id === id);
const saved = (storage) => JSON.parse(storage.data.get(KEY));

// Ca nghiệm thu, hồ sơ mẫu số dư 4.000.000

test('thanh toán: trước khi xác nhận, số dư 4.000.000, khoản còn phải trả, chưa có giao dịch', () => {
  const { store, itemId } = setupItem();
  const { plan, budget } = store.getState();
  deepEqual([plan.balance, budget.expected, plan.transactions], [4_000_000, 3_400_000, []]);
  equal(itemOf(store, itemId).status, 'confirmed');
});

test('thanh toán 400.000: số dư 3.600.000, dự kiến giảm 400.000, một giao dịch liên kết, một lần ghi', () => {
  const { store, storage, itemId } = setupItem();
  const before = store.getState();
  const { writes } = storage;
  deepEqual(payAll(store, itemId), {
    status: 'committed', itemId, name: 'Tai nghe', amount: 400_000, remaining: 0, persisted: true,
  });
  const { plan, budget } = store.getState();
  equal(plan.balance, 3_600_000);
  equal(budget.expected, before.budget.expected - 400_000);
  equal(itemOf(store, itemId).status, 'paid');
  equal(plan.transactions.length, 1);
  const { id, ...transaction } = plan.transactions[0];
  equal(id.length > 0 && id !== itemId, true);
  deepEqual(transaction, {
    type: 'expense', name: 'Tai nghe', amount: 400_000, date: '2026-12-22', plannedItemId: itemId,
  });
  equal(storage.writes, writes + 1);
  equal(plan.revision, before.plan.revision + 1);
});

test('thanh toán không tính hai lần: mức mỗi ngày và phần còn trước dự phòng giữ nguyên', () => {
  const { store, itemId } = setupItem();
  const before = store.getState().budget;
  payAll(store, itemId);
  const after = store.getState().budget;
  for (const key of ['beforeReserve', 'available', 'perDay', 'shortCost', 'shortTotal', 'status']) {
    equal(after[key], before[key], key);
  }
});

test('thanh toán lại cùng khoản nhiều lần: không đổi gì, không ghi', () => {
  const { store, storage, itemId, open } = setupItem();
  payAll(store, itemId);
  const state = store.getState();
  const { writes } = storage;
  for (let n = 0; n < 3; n += 1) deepEqual(payAll(store, itemId), { status: 'already_paid' });
  deepEqual(store.getState(), state);
  deepEqual(payAll(open(), itemId), { status: 'already_paid' });
  equal(storage.writes, writes);
});

test('gọi lại ngay trong lúc store đang báo thay đổi vẫn chỉ ghi một giao dịch', () => {
  const { store, storage, itemId } = setupItem();
  const { writes } = storage;
  const results = [];
  const stop = store.subscribe(() => { if (results.length < 3) results.push(payAll(store, itemId).status); });
  equal(payAll(store, itemId).status, 'committed');
  stop();
  deepEqual(results, ['already_paid']);
  equal(storage.writes, writes + 1);
  equal(store.getState().plan.balance, 3_600_000);
});

test('tải lại: số dư, trạng thái và lịch sử khớp, khoản đã trả không vào phần còn phải trả', () => {
  const { store, storage, itemId, open } = setupItem();
  payAll(store, itemId);
  const reopened = open();
  deepEqual(reopened.getState(), store.getState());
  equal(reopened.getState().budget.expected, 3_000_000);
  const data = saved(storage);
  deepEqual([data.schemaVersion, data.plan.balance, data.plan.transactions.length], [4, 3_600_000, 1]);
});

// Quy tắc trong store

test('dùng giá và tên mới nhất của khoản; sửa sau khi trả bị từ chối', () => {
  const { store, storage, itemId } = setupItem();
  store.startEditTrial(itemId);
  store.changeName('Giày');
  store.changePrice('250.000');
  equal(payAll(store, itemId).status, 'draft_in_progress');
  store.requestCommit();
  payAll(store, itemId);
  const { plan } = store.getState();
  deepEqual([plan.balance, plan.transactions[0].name, plan.transactions[0].amount], [3_750_000, 'Giày', 250_000]);
  const { writes } = storage;
  deepEqual(store.startEditTrial(itemId), { status: 'already_paid' });
  deepEqual(store.removeItem(itemId), { status: 'already_paid' });
  equal(store.getState().trial, null);
  equal(storage.writes, writes);
});

test('không ghi nhận khoản của hồ sơ, khoản lạ, khoản đã xóa hoặc chưa chốt', () => {
  const { store, storage, itemId, open } = setupItem();
  deepEqual(payAll(store, 'rent'), { status: 'item_protected' });
  deepEqual(payAll(store, 'living'), { status: 'item_protected' });
  deepEqual(payAll(store, 'unknown'), { status: 'item_unavailable' });
  store.removeItem(itemId);
  deepEqual(payAll(store, itemId), { status: 'item_unavailable' });
  const data = saved(storage);
  data.plan.plannedItems[2].status = 'pending';
  storage.data.set(KEY, JSON.stringify(data));
  const { writes } = storage;
  deepEqual(payAll(open(), itemId), { status: 'item_unavailable' });
  equal(storage.writes, writes);
});

test('đang có nháp thử giá hoặc mục tiêu thì chưa ghi nhận', () => {
  const { store, itemId } = setupItem();
  store.startNewTrial({ priceText: '1' });
  equal(payAll(store, itemId).status, 'draft_in_progress');
  store.cancelTrial();
  store.startGoalDraft();
  equal(payAll(store, itemId).status, 'draft_in_progress');
  store.cancelGoal();
  equal(store.getState().plan.balance, 4_000_000);
});

test('số dư bằng đúng số tiền thì về 0; thiếu 1 đồng thì từ chối, không đổi gì', () => {
  const { store, storage, itemId, open } = setupItem();
  store.saveSettings({ balanceText: '399.999', reserveText: '0' });
  const state = store.getState();
  const { writes } = storage;
  deepEqual(payAll(store, itemId), { status: 'invalid_amount', error: 'over_balance' });
  deepEqual(store.getState(), state);
  equal(storage.writes, writes);
  store.saveSettings({ balanceText: '400.000', reserveText: '0' });
  equal(payAll(store, itemId).status, 'committed');
  equal(open().getState().plan.balance, 0);
});

test('hai khoản: mỗi khoản một giao dịch, trừ đúng tổng', () => {
  const { store, open } = setup();
  const a = add(store, '400.000', 'Sách');
  const b = add(store, '100.000', 'Sách');
  payAll(store, b);
  equal(store.getState().budget.expected, 3_400_000);
  payAll(store, a);
  const { plan } = open().getState();
  equal(plan.balance, 3_500_000);
  deepEqual(plan.transactions.map(({ plannedItemId }) => plannedItemId), [b, a]);
  equal(new Set(plan.transactions.map(({ id }) => id)).size, 2);
});

test('không đổi lộ trình, số đã dành, dự phòng và khoản khác', () => {
  const { store, itemId } = setupItem();
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  store.commitGoal();
  const before = store.getState();
  payAll(store, itemId);
  const after = store.getState();
  deepEqual(after.goal, before.goal);
  deepEqual(after.plan.goal, before.plan.goal);
  equal(after.plan.reserve, 300_000);
  deepEqual(after.plan.plannedItems.slice(0, 2), before.plan.plannedItems.slice(0, 2));
});

test('thử, chốt, lộ trình và thiết lập sau đó không làm mất giao dịch', () => {
  const { store, itemId, open } = setupItem();
  payAll(store, itemId);
  const { transactions } = store.getState().plan;
  add(store, '100.000', 'Sách');
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  store.commitGoal();
  store.saveSettings({ balanceText: '5.000.000', reserveText: '0' });
  const { plan, budget } = open().getState();
  deepEqual(plan.transactions, transactions);
  deepEqual([plan.balance, budget.expected], [5_000_000, 3_100_000]);
});

test('ghi nhận thanh toán làm hết hiệu lực hoàn tác xóa', () => {
  const { store } = setup();
  const a = add(store, '100.000');
  const b = add(store, '400.000');
  store.removeItem(a);
  payAll(store, b);
  equal(store.undoRemove().status, 'nothing_to_undo');
});

test('sửa trạng thái nhận được không làm hỏng sổ', () => {
  const { store, itemId } = setupItem();
  payAll(store, itemId);
  const { plan } = store.getState();
  plan.transactions.pop();
  equal(store.getState().plan.transactions.length, 1);
  equal(payAll(store, itemId).status, 'already_paid');
});

// Lỗi lưu, hai tab

test('không lưu được: ghi trong phiên, báo persisted false, không ghi trùng, bản lưu cũ còn nguyên', () => {
  const { store, storage, itemId, open } = setupItem();
  const raw = storage.data.get(KEY);
  storage.failWrite = true;
  equal(payAll(store, itemId).persisted, false);
  deepEqual([store.getState().source, store.getState().notice], ['session', 'session_only']);
  equal(payAll(store, itemId).status, 'already_paid');
  equal(store.getState().plan.balance, 3_600_000);
  equal(storage.data.get(KEY), raw);
  const reopened = open().getState();
  deepEqual([reopened.plan.balance, reopened.plan.transactions, reopened.budget.expected], [4_000_000, [], 3_400_000]);
});

test('lưu lại được sau lần lỗi: bản lưu có đúng một giao dịch', () => {
  const { store, storage, itemId, open } = setupItem();
  storage.failWrite = true;
  payAll(store, itemId);
  storage.failWrite = false;
  add(store, '1.000', 'Bút');
  const { plan } = open().getState();
  deepEqual([plan.balance, plan.transactions.length], [3_600_000, 1]);
});

test('hai tab cùng ghi nhận một khoản: tab sau báo xung đột, tải lại thì đã thanh toán', () => {
  const { store, storage, itemId, open } = setupItem();
  payAll(open(), itemId);
  const raw = storage.data.get(KEY);
  for (let n = 0; n < 2; n += 1) equal(payAll(store, itemId).status, 'conflict');
  equal(store.getState().notice, 'changed_elsewhere');
  equal(store.getState().plan.balance, 4_000_000);
  equal(storage.data.get(KEY), raw);
  store.reload();
  deepEqual([store.getState().plan.balance, store.getState().plan.transactions.length], [3_600_000, 1]);
  equal(payAll(store, itemId).status, 'already_paid');
});

test('tab khác đổi giá trước: không trừ theo giá cũ', () => {
  const { store, itemId, open } = setupItem();
  const other = open();
  other.startEditTrial(itemId);
  other.changePrice('500.000');
  other.requestCommit();
  equal(payAll(store, itemId).status, 'conflict');
  store.reload();
  equal(payAll(store, itemId).amount, 500_000);
  equal(store.getState().plan.balance, 3_500_000);
});

test('dữ liệu của bản mới hơn không bị ghi đè khi thanh toán', () => {
  const { storage, open } = setup();
  const raw = JSON.stringify({ schemaVersion: 7 });
  storage.data.set(KEY, raw);
  const store = open();
  equal(payAll(store, add(store, '400.000')).persisted, false);
  equal(storage.data.get(KEY), raw);
});

// Bản lưu cũ và bản lưu hỏng

for (const version of [1, 2]) {
  test(`bản lưu phiên bản ${version}: mở không tự ghi, thanh toán được rồi mở lại đúng`, () => {
    const { storage, itemId, open } = setupItem();
    const data = saved(storage);
    data.schemaVersion = version;
    delete data.plan.transactions;
    if (version === 1) delete data.plan.goal;
    const raw = JSON.stringify(data);
    storage.data.set(KEY, raw);
    const old = open();
    deepEqual([old.getState().source, old.getState().notice, old.getState().plan.transactions], ['saved', null, []]);
    equal(storage.data.get(KEY), raw);
    equal(payAll(old, itemId).persisted, true);
    deepEqual([open().getState().plan.balance, saved(storage).schemaVersion], [3_600_000, 4]);
  });
}

for (const [label, change] of [
  ['thiếu danh sách giao dịch', ({ plan }) => { delete plan.transactions; }],
  ['khoản đã trả mất giao dịch', ({ plan }) => { plan.transactions = []; }],
  ['hai giao dịch cho một khoản', ({ plan }) => { plan.transactions.push({ ...plan.transactions[0], id: 'khac' }); }],
  ['giao dịch của khoản chưa trả', ({ plan }) => { plan.plannedItems[2].status = 'confirmed'; }],
  ['giao dịch của khoản lạ', ({ plan }) => { plan.transactions[0].plannedItemId = 'la'; }],
  ['số tiền lệch với khoản', ({ plan }) => { plan.transactions[0].amount = 399_999; }],
  ['số tiền sai kiểu ở cả hai', ({ plan }) => { plan.transactions[0].amount = '1'; plan.plannedItems[2].amount = '1'; }],
  ['loại lạ', ({ plan }) => { plan.transactions[0].type = 'income'; }],
  ['mã rỗng', ({ plan }) => { plan.transactions[0].id = ''; }],
  ['tên sai kiểu', ({ plan }) => { plan.transactions[0].name = 5; }],
  ['ngày sai', ({ plan }) => { plan.transactions[0].date = '2026-02-30'; }],
  ['phiên bản 2 có khoản đã trả', (data) => { data.schemaVersion = 2; }],
  ['phiên bản 0', (data) => { data.schemaVersion = 0; }],
]) {
  test(`bản lưu thanh toán hỏng (${label}): mở hồ sơ mẫu, giữ bản sao`, () => {
    const { store, storage, itemId, open } = setupItem();
    payAll(store, itemId);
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

test('bản lưu phiên bản 0 bị coi là hỏng dù chưa có giao dịch', () => {
  const { storage, open } = setupItem();
  const data = saved(storage);
  data.schemaVersion = 0;
  storage.data.set(KEY, JSON.stringify(data));
  equal(open().getState().notice, 'corrupt_data');
});

// Hàm thuần

test('hasPayments: đúng khi khoản đã đánh dấu hoặc đã có giao dịch', () => {
  const plan = planWith();
  const paid = payInFull(plan, 'x', 't');
  equal(hasPayments(plan, 'x'), false);
  equal(hasPayments({ ...paid, transactions: [] }, 'x'), true);
  equal(hasPayments({ ...paid, plannedItems: plan.plannedItems }, 'x'), true);
});

const payInFull = (plan, itemId, id) => (
  addPayment(plan, itemId, plan.plannedItems.find((item) => item.id === itemId)?.amount, id)
);
const planWith = (change = {}) => {
  const plan = createStudentPlan();
  plan.plannedItems.push({ id: 'x', name: 'Món', amount: 400_000, dueDate: '2026-12-22', status: 'confirmed', ...change });
  return deepFreeze(plan);
};

test('addPayment trả đủ không sửa kế hoạch cũ, sổ kết quả hợp lệ, từ chối trả lần hai', () => {
  const plan = planWith();
  const paid = deepFreeze(payInFull(plan, 'x', 't1'));
  assertLedger(paid);
  equal(calculateBudget(paid).expected, 3_000_000);
  throws(() => payInFull(paid, 'x', 't2'), /để thanh toán/);
  throws(() => payInFull({ ...paid, plannedItems: plan.plannedItems }, 'x', 't2'), /còn phải trả/);
});

test('addPayment từ chối trạng thái sai và số dư thiếu', () => {
  for (const status of ['pending', 'dismissed', 'paid']) {
    throws(() => payInFull(planWith({ status }), 'x', 't'), /để thanh toán/);
  }
  throws(() => payInFull(planWith(), 'la', 't'), /để thanh toán/);
  throws(() => payInFull(planWith({ amount: 4_000_001 }), 'x', 't'), /Số dư không đủ/);
});

test('sổ có hai giao dịch trùng mã bị từ chối', () => {
  const plan = planWith();
  const two = payInFull({ ...plan, plannedItems: [...plan.plannedItems, { ...plan.plannedItems[2], id: 'y' }] }, 'x', 't');
  throws(() => payInFull(two, 'y', 't'), /đã được ghi/);
  const paid = payInFull(two, 'y', 't2');
  throws(() => assertLedger({
    ...paid, transactions: paid.transactions.map((transaction) => ({ ...transaction, id: 't' })),
  }), /mã giao dịch/);
});

test('khoản đã trả không sửa, không bỏ được ở lớp nháp', () => {
  const paid = payInFull(planWith(), 'x', 't');
  throws(() => startEditItem(paid, 'x'), /đã thanh toán/);
  throws(() => dismissItem(paid, 'x'), /để bỏ/);
});
