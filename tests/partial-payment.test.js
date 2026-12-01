import { createStore } from '../src/app/store.js';
import { calculateBudget } from '../src/core/budget.js';
import { addPayment, assertLedger, parsePayment, summarizePayments } from '../src/core/ledger.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { dismissItem, startEditItem } from '../src/simulation/draft.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const KEY = 'fishstream:v1:demo-student:2026-12-22';
const saved = (storage) => JSON.parse(storage.data.get(KEY));

/** Khoản 400.000 đã chốt, quá hạn một ngày, số dư 4.000.000. */
function setup({ dueDate = '2026-12-21' } = {}) {
  const storage = createFakeStorage();
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `id-${nextId += 1}`,
  });
  const first = open();
  first.startNewTrial({ name: 'Tai nghe', priceText: '400.000' });
  const { itemId } = first.requestCommit();
  const data = saved(storage);
  data.plan.plannedItems[2].dueDate = dueDate;
  storage.data.set(KEY, JSON.stringify(data));
  return { storage, open, itemId, store: open() };
}
const request = (store, itemId) => store.startPayment(itemId).request;
const pay = (store, itemId, text) => store.recordPayment(request(store, itemId), text);
/** [số dư, tổng còn phải trả, còn phải trả của khoản, số giao dịch, trạng thái] */
function figures(store, itemId) {
  const { plan, budget, payments } = store.getState();
  return [
    plan.balance, budget.expected, payments[itemId].remaining, plan.transactions.length,
    plan.plannedItems.find(({ id }) => id === itemId).status,
  ];
}
const START = [4_000_000, 3_400_000, 400_000, 0, 'confirmed'];
const PART = [3_850_000, 3_250_000, 250_000, 1, 'confirmed'];
const DONE = [3_600_000, 3_000_000, 0, 2, 'paid'];

// Ca nghiệm thu

test('trả một phần khoản quá hạn: số ban đầu, lần thanh toán nêu đủ số', () => {
  const { store, itemId, storage } = setup();
  const { writes } = storage;
  deepEqual(figures(store, itemId), START);
  const { id, planRevision, ...shown } = request(store, itemId);
  deepEqual(shown, {
    itemId, name: 'Tai nghe', amount: 400_000, paid: 0, remaining: 400_000, balance: 4_000_000,
  });
  deepEqual(figures(store, itemId), START);
  equal(storage.writes, writes);
});

test('trả 150.000 và gửi lại cùng lần xác nhận: một giao dịch, một lần ghi', () => {
  const { store, itemId, storage } = setup();
  const { writes } = storage;
  const first = request(store, itemId);
  deepEqual(store.recordPayment(first, '150.000'), {
    status: 'committed', itemId, name: 'Tai nghe', amount: 150_000, remaining: 250_000, persisted: true,
  });
  for (const text of ['150.000', '250.000', '']) {
    deepEqual(store.recordPayment(first, text), { status: 'already_recorded' });
  }
  deepEqual(figures(store, itemId), PART);
  deepEqual(store.getState().plan.transactions, [{
    id: first.id, type: 'expense', name: 'Tai nghe', amount: 150_000, date: '2026-12-22', plannedItemId: itemId,
  }]);
  equal(storage.writes, writes + 1);
});

test('tải lại sau khi trả một phần: số đúng, gửi lại lần cũ vẫn bị chặn, trả tiếp được', () => {
  const { store, itemId, open, storage } = setup();
  const first = request(store, itemId);
  store.recordPayment(first, '150.000');
  const reopened = open();
  deepEqual(reopened.getState(), store.getState());
  deepEqual(figures(reopened, itemId), PART);
  equal(saved(storage).schemaVersion, 4);
  equal(reopened.recordPayment(first, '150.000').status, 'already_recorded');
  const next = request(reopened, itemId);
  deepEqual([next.paid, next.remaining], [150_000, 250_000]);
  equal(reopened.recordPayment(next, '250.000').remaining, 0);
  deepEqual(figures(reopened, itemId), DONE);
  deepEqual(figures(open(), itemId), DONE);
  deepEqual(
    open().getState().plan.transactions.map(({ amount, plannedItemId }) => [amount, plannedItemId]),
    [[150_000, itemId], [250_000, itemId]],
  );
  equal(open().startPayment(itemId).status, 'already_paid');
});

test('trả đủ ngay lần đầu vẫn như trước: một giao dịch, khoản đã thanh toán', () => {
  const { store, itemId } = setup();
  pay(store, itemId, '400.000');
  deepEqual(figures(store, itemId), [3_600_000, 3_000_000, 0, 1, 'paid']);
});

for (const dueDate of ['2026-12-21', '2026-12-22', '2026-12-31']) {
  test(`trả từng phần không đổi mức mỗi ngày (hạn ${dueDate})`, () => {
    const { store, itemId } = setup({ dueDate });
    const { perDay, beforeReserve, status } = store.getState().budget;
    for (const text of ['1', '149.999', '250.000']) {
      pay(store, itemId, text);
      const { budget } = store.getState();
      deepEqual([budget.perDay, budget.beforeReserve, budget.status], [perDay, beforeReserve, status]);
    }
    equal(store.getState().plan.balance, 3_600_000);
  });
}

// Số tiền

for (const [text, error] of [
  ['0', 'zero'], ['', 'empty'], ['  ', 'empty'], ['-1', 'format'], ['1,5', 'format'], ['1.5', 'format'],
  ['abc', 'format'], ['15.00', 'format'], ['400.001', 'over_remaining'], ['1.000.000.000', 'over_remaining'],
  ['1.000.000.001', 'too_large'],
]) {
  test(`số tiền "${text}" bị từ chối (${error}), không ghi, cùng lần đó nhập lại được`, () => {
    const { store, itemId, storage } = setup();
    const { writes } = storage;
    const first = request(store, itemId);
    deepEqual(store.checkPayment(first, text), { status: 'invalid_amount', error });
    deepEqual(store.recordPayment(first, text), { status: 'invalid_amount', error });
    deepEqual(figures(store, itemId), START);
    equal(storage.writes, writes);
    equal(store.recordPayment(first, ' 150.000 ').status, 'committed');
  });
}

test('vượt phần còn lại sau khi đã trả một phần bị từ chối, dù không vượt giá', () => {
  const { store, itemId } = setup();
  pay(store, itemId, '150.000');
  deepEqual(pay(store, itemId, '250.001'), { status: 'invalid_amount', error: 'over_remaining' });
  deepEqual(figures(store, itemId), PART);
});

test('thiếu số dư: từ chối phần vượt, vẫn trả được đúng bằng số dư', () => {
  const { store, itemId, storage } = setup();
  store.saveSettings({ balanceText: '100.000', reserveText: '0' });
  const { writes } = storage;
  for (const text of ['400.000', '100.001']) {
    deepEqual(pay(store, itemId, text), { status: 'invalid_amount', error: 'over_balance' });
  }
  equal(storage.writes, writes);
  equal(pay(store, itemId, '100.000').remaining, 300_000);
  deepEqual(figures(store, itemId), [0, 3_300_000, 300_000, 1, 'confirmed']);
  deepEqual(pay(store, itemId, '1'), { status: 'invalid_amount', error: 'over_balance' });
});

test('vượt cả phần còn lại lẫn số dư thì báo phần còn lại', () => {
  deepEqual(parsePayment('401', { remaining: 400, balance: 100 }), { ok: false, error: 'over_remaining' });
  deepEqual(parsePayment('400', { remaining: 400, balance: 400 }), { ok: true, value: 400 });
});

test('kiểm tra số tiền chỉ đọc', () => {
  const { store, itemId, storage } = setup();
  const { writes } = storage;
  let notified = 0;
  store.subscribe(() => { notified += 1; });
  deepEqual(store.checkPayment(request(store, itemId), '150.000'), { status: 'valid' });
  deepEqual([notified, storage.writes], [0, writes]);
});

// Chống ghi trùng

test('hai lần trả riêng cùng số tiền đều được ghi', () => {
  const { store, itemId, open } = setup();
  const ids = [1, 2].map(() => {
    const next = request(store, itemId);
    equal(store.recordPayment(next, '150.000').status, 'committed');
    return next.id;
  });
  equal(ids[0] !== ids[1], true);
  deepEqual(figures(open(), itemId), [3_700_000, 3_100_000, 100_000, 2, 'confirmed']);
});

test('gọi lại cùng lần ngay trong lúc store đang báo thay đổi chỉ ghi một giao dịch', () => {
  const { store, itemId, storage } = setup();
  const { writes } = storage;
  const first = request(store, itemId);
  const results = [];
  store.subscribe(() => results.push(store.recordPayment(first, '150.000').status));
  equal(store.recordPayment(first, '150.000').status, 'committed');
  deepEqual(results, ['already_recorded']);
  equal(storage.writes, writes + 1);
});

test('hai lần thanh toán mở cùng lúc: lần sau thấy số cũ nên bị từ chối', () => {
  const { store, itemId, storage } = setup();
  const [one, two] = [request(store, itemId), request(store, itemId)];
  store.recordPayment(one, '150.000');
  const { writes } = storage;
  deepEqual(store.recordPayment(two, '150.000'), { status: 'plan_changed' });
  deepEqual(figures(store, itemId), PART);
  equal(storage.writes, writes);
});

test('kế hoạch đổi sau khi mở lần thanh toán: từ chối, không trừ theo số cũ', () => {
  const { store, itemId } = setup();
  const first = request(store, itemId);
  store.saveSettings({ balanceText: '5.000.000', reserveText: '0' });
  equal(store.recordPayment(first, '150.000').status, 'plan_changed');
  equal(store.getState().plan.balance, 5_000_000);
});

test('tab khác đã ghi: báo xung đột, không ghi đè; tải bản mới rồi trả tiếp', () => {
  const { store, itemId, open, storage } = setup();
  const first = request(store, itemId);
  const other = open();
  pay(other, itemId, '150.000');
  const raw = storage.data.get(KEY);
  equal(store.recordPayment(first, '250.000').status, 'conflict');
  deepEqual(figures(store, itemId), START);
  equal(storage.data.get(KEY), raw);
  store.reload();
  deepEqual(figures(store, itemId), PART);
  equal(store.recordPayment(first, '250.000').status, 'plan_changed');
  equal(pay(store, itemId, '250.000').status, 'committed');
  deepEqual(figures(open(), itemId), DONE);
});

test('gửi lại từ tab khác cùng lần thanh toán: không ghi thêm', () => {
  const { store, itemId, open } = setup();
  const first = request(store, itemId);
  store.recordPayment(first, '150.000');
  equal(open().recordPayment(first, '150.000').status, 'already_recorded');
  deepEqual(figures(open(), itemId), PART);
});

test('không lưu được: giữ trong phiên, gửi lại không ghi thêm, bản lưu cũ còn nguyên', () => {
  const { store, itemId, open, storage } = setup();
  const raw = storage.data.get(KEY);
  storage.failWrite = true;
  const first = request(store, itemId);
  equal(store.recordPayment(first, '150.000').persisted, false);
  equal(store.recordPayment(first, '150.000').status, 'already_recorded');
  deepEqual(figures(store, itemId), PART);
  equal(store.getState().source, 'session');
  equal(storage.data.get(KEY), raw);
  deepEqual(figures(open(), itemId), START);
  storage.failWrite = false;
  equal(pay(store, itemId, '250.000').persisted, true);
  deepEqual(figures(open(), itemId), DONE);
});

// Bảo vệ khoản

test('khoản trả một phần không sửa, không xóa được; khoản chưa trả vẫn được', () => {
  const { store, itemId, storage } = setup();
  equal(store.startEditTrial(itemId).status, 'started');
  store.cancelTrial();
  pay(store, itemId, '150.000');
  const { writes } = storage;
  deepEqual(store.startEditTrial(itemId), { status: 'has_payments' });
  deepEqual(store.removeItem(itemId), { status: 'has_payments' });
  pay(store, itemId, '250.000');
  deepEqual(store.startEditTrial(itemId), { status: 'already_paid' });
  deepEqual(store.removeItem(itemId), { status: 'already_paid' });
  equal(storage.writes, writes + 1);
});

test('lớp nháp không sửa, không bỏ khoản đã có giao dịch', () => {
  const { store, itemId } = setup();
  pay(store, itemId, '150.000');
  const { plan } = store.getState();
  throws(() => startEditItem(plan, itemId), /trả một phần/);
  throws(() => dismissItem(plan, itemId), /để bỏ/);
});

test('không thanh toán khoản hồ sơ, khoản lạ, khoản đã xóa, khi đang có nháp, khoản giá 0 đ', () => {
  const { store, itemId, storage } = setup();
  const first = request(store, itemId);
  deepEqual(store.startPayment('rent'), { status: 'item_protected' });
  deepEqual(store.startPayment('unknown'), { status: 'item_unavailable' });
  store.startNewTrial({ name: 'Miễn phí', priceText: '0' });
  for (const result of [
    store.startPayment(itemId), store.checkPayment(first, '1'), store.recordPayment(first, '1'),
  ]) equal(result.status, 'draft_in_progress');
  const { itemId: freeId } = store.requestCommit();
  deepEqual(store.startPayment(freeId), { status: 'nothing_to_pay' });
  store.removeItem(itemId);
  const { writes } = storage;
  deepEqual(store.startPayment(itemId), { status: 'item_unavailable' });
  deepEqual(store.recordPayment(first, '1'), { status: 'item_unavailable' });
  equal(storage.writes, writes);
});

test('trả một phần không đổi lộ trình, dự phòng và khoản khác', () => {
  const { store, itemId } = setup();
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  store.commitGoal();
  const before = store.getState();
  pay(store, itemId, '150.000');
  const after = store.getState();
  deepEqual(after.plan.goal, before.plan.goal);
  deepEqual(after.goal, before.goal);
  equal(after.plan.reserve, before.plan.reserve);
  deepEqual(after.plan.plannedItems, before.plan.plannedItems);
});

test('thử khoản mới khi có khoản trả một phần: so đúng phần còn phải trả', () => {
  const { store, itemId } = setup();
  pay(store, itemId, '150.000');
  store.startNewTrial({ priceText: '100.000' });
  const { current, trial } = store.getState().trial.evaluation;
  deepEqual([current.expected, trial.expected], [3_250_000, 3_350_000]);
  store.requestCommit();
  deepEqual([store.getState().budget.expected, store.getState().payments[itemId].remaining], [3_350_000, 250_000]);
});

test('khoản đến hạn sau kỳ: phần còn lại không vào tổng, vẫn trả được', () => {
  const { store, itemId } = setup({ dueDate: '2027-01-01' });
  pay(store, itemId, '150.000');
  deepEqual(figures(store, itemId), [3_850_000, 3_000_000, 250_000, 1, 'confirmed']);
});

// Bản lưu

/** Bản lưu 3: một khoản đã trả đủ, một khoản chưa trả, có lộ trình hoặc không. */
const V3_SAVE = '{"schemaVersion":3,"profileId":"demo-student","stageId":"2026-12-22","plan":{"profileId":"demo-student","revision":3,"balance":3600000,"reserve":300000,"asOf":"2026-12-22","periodEnd":"2026-12-31","plannedItems":[{"id":"rent","name":"Tiền trọ","amount":2000000,"dueDate":"2026-12-25","status":"confirmed"},{"id":"living","name":"Tiền ăn và sinh hoạt","amount":1000000,"dueDate":"2026-12-31","status":"confirmed"},{"id":"old-paid","name":"Tai nghe","amount":400000,"dueDate":"2026-12-22","status":"paid"},{"id":"old-open","name":"Sách","amount":100000,"dueDate":"2026-12-21","status":"confirmed"}],"transactions":[{"id":"t-old","type":"expense","name":"Tai nghe","amount":400000,"date":"2026-12-22","plannedItemId":"old-paid"}],"goal":null}}';

test('bản lưu 3 có khoản đã trả đủ: mở đúng, không tự ghi, lưu lại bằng phiên bản 4', () => {
  const { storage, open } = setup();
  storage.data.set(KEY, V3_SAVE);
  const { writes } = storage;
  const store = open();
  const { source, notice, plan, budget, payments } = store.getState();
  deepEqual([source, notice, plan.balance, budget.expected], ['saved', null, 3_600_000, 3_100_000]);
  deepEqual(payments['old-paid'], { paid: 400_000, remaining: 0 });
  deepEqual([storage.writes, storage.data.get(KEY)], [writes, V3_SAVE]);
  deepEqual(store.startPayment('old-paid'), { status: 'already_paid' });

  equal(pay(store, 'old-open', '40.000').persisted, true);
  const data = saved(storage);
  const expected = JSON.parse(V3_SAVE);
  expected.schemaVersion = 4;
  expected.plan.revision = 4;
  expected.plan.balance = 3_560_000;
  expected.plan.transactions.push({ ...data.plan.transactions[1] });
  deepEqual(data, expected);
  deepEqual(figures(open(), 'old-open'), [3_560_000, 3_060_000, 60_000, 2, 'confirmed']);
  deepEqual([...storage.data.keys()], [KEY]);
});

test('bản lưu 3 có khoản giá 0 đ đã trả vẫn mở được', () => {
  const { storage, open } = setup();
  const data = JSON.parse(V3_SAVE);
  data.plan.balance = 4_000_000;
  data.plan.plannedItems[2].amount = 0;
  data.plan.transactions[0].amount = 0;
  storage.data.set(KEY, JSON.stringify(data));
  equal(open().getState().notice, null);
});

for (const version of [3, 4]) {
  for (const [label, change] of [
    ['tổng giao dịch vượt giá', ({ transactions: [t] }) => { t.amount = 400_001; }],
    ['trả đủ nhưng chưa đánh dấu', (plan) => {
      plan.plannedItems[2].status = 'confirmed'; plan.transactions[0].amount = 400_000;
    }],
    ['đánh dấu đã trả khi còn nợ', (plan) => { plan.plannedItems[2].status = 'paid'; }],
    ['giao dịch của khoản đã bỏ', (plan) => { plan.plannedItems[2].status = 'dismissed'; }],
    ['giao dịch của khoản chưa chốt', (plan) => { plan.plannedItems[2].status = 'pending'; }],
    ['giao dịch 0 đ', (plan) => { plan.transactions.push({ ...plan.transactions[0], id: 'z', amount: 0 }); }],
    ['giao dịch âm', (plan) => { plan.transactions.push({ ...plan.transactions[0], id: 'z', amount: -1 }); }],
    ['giao dịch thừa của khoản lạ', (plan) => {
      plan.transactions.push({ ...plan.transactions[0], id: 'z', plannedItemId: 'la' });
    }],
    ['trùng mã giao dịch', (plan) => { plan.transactions.push({ ...plan.transactions[0], amount: 1 }); }],
  ]) {
    test(`bản lưu ${version} trả một phần bị hỏng (${label}): mở hồ sơ mẫu, giữ bản sao`, () => {
      const { store, itemId, open, storage } = setup();
      pay(store, itemId, '150.000');
      const data = saved(storage);
      data.schemaVersion = version;
      change(data.plan);
      const raw = JSON.stringify(data);
      storage.data.set(KEY, raw);
      equal(open().getState().notice, 'corrupt_data');
      equal(storage.data.get(`${KEY}:corrupt:1`), raw);
    });
  }
}

// Hàm thuần

const planWith = (change = {}) => {
  const plan = createStudentPlan();
  plan.plannedItems.push({ id: 'x', name: 'Món', amount: 400_000, dueDate: '2026-12-21', status: 'confirmed', ...change });
  return deepFreeze(plan);
};

test('addPayment không sửa kế hoạch cũ; tổng tính từ giao dịch', () => {
  const plan = planWith();
  const part = deepFreeze(addPayment(plan, 'x', 150_000, 't1'));
  assertLedger(part);
  deepEqual(summarizePayments(part).x, { paid: 150_000, remaining: 250_000 });
  deepEqual(summarizePayments(part).rent, { paid: 0, remaining: 2_000_000 });
  equal(calculateBudget(part).expected, 3_250_000);
  const full = addPayment(part, 'x', 250_000, 't2');
  assertLedger(full);
  equal(full.plannedItems[2].status, 'paid');
  equal(part.plannedItems[2].status, 'confirmed');
});

test('addPayment từ chối số 0, số âm, số lẻ, vượt phần còn lại, vượt số dư, trùng mã', () => {
  const part = addPayment(planWith(), 'x', 150_000, 't1');
  throws(() => addPayment(part, 'x', 0, 't2'), /còn phải trả/);
  throws(() => addPayment(part, 'x', 250_001, 't2'), /còn phải trả/);
  for (const amount of [-1, 1.5, '1']) throws(() => addPayment(part, 'x', amount, 't2'), /VND nguyên/);
  throws(() => addPayment(part, 'x', 1, 't1'), /đã được ghi/);
  throws(() => addPayment({ ...part, balance: 99 }, 'x', 100, 't2'), /Số dư không đủ/);
});

test('bộ tính không có danh sách giao dịch vẫn tính như cũ', () => {
  const { transactions, ...plan } = planWith();
  equal(calculateBudget(plan).expected, 3_400_000);
});
