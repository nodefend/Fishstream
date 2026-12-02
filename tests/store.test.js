import { createStore } from '../src/app/store.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';

const KEY = 'fishstream:v1:demo-student:2026-12-22';

function setup(storage = createFakeStorage()) {
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    getStorage: () => storage,
    createId: () => `item-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
function commit(store, priceText) {
  store.startNewTrial({ priceText });
  const result = store.requestCommit();
  return result.status === 'needs_confirmation' ? store.confirmCommit(result.confirmation) : result;
}
const planOf = (store) => store.getState().plan;
const amountOf = (store) => store.getState().budget.expected;

// Ca 1: bản nháp và hủy

test('thử và hủy khi chưa lưu: về hồ sơ mẫu, không ghi gì', () => {
  const { storage, store } = setup();
  equal(store.startNewTrial({ priceText: '800.000' }).status, 'started');
  store.changePrice('1.200.000');
  equal(store.getState().trial.evaluation.trial.shortTotal, 500_000);
  equal(store.cancelTrial().status, 'cancelled');
  deepEqual(planOf(store), createStudentPlan());
  equal(store.getState().source, 'sample');
  equal(store.getState().trial, null);
  equal(storage.writes, 0);
});

test('thử và hủy khi đã lưu: về kế hoạch đã lưu', () => {
  const { storage, store } = setup();
  commit(store, '800.000');
  const saved = planOf(store);
  store.startNewTrial({ priceText: '50.000' });
  store.cancelTrial();
  deepEqual(planOf(store), saved);
  equal(store.getState().source, 'saved');
  equal(storage.writes, 1);
});

test('đang thử thì không mở đè bản nháp khác', () => {
  const { store } = setup();
  store.startNewTrial({ priceText: '800.000' });
  equal(store.startNewTrial().status, 'draft_in_progress');
  equal(store.startEditTrial('rent').status, 'draft_in_progress');
  equal(store.getState().trial.draft.item.amount, 800_000);
});

test('giá sai: ẩn kết quả, không chốt được, sửa lại thì tiếp tục', () => {
  const { storage, store } = setup();
  store.startNewTrial();
  equal(store.getState().trial.priceError, 'empty');
  for (const text of ['', '-1', '1,5', 'abc', '1.000.000.001']) {
    store.changePrice('100.000');
    equal(store.changePrice(text).status, 'invalid_price');
    equal(store.getState().trial.evaluation, null);
    equal(store.requestCommit().status, 'invalid_price');
  }
  equal(storage.writes, 0);
  equal(store.changePrice('0').status, 'changed');
  equal(store.getState().trial.evaluation.trial.perDay, 70_000);
});

// Ca 2: xác nhận

test('đủ dự phòng thì chốt ngay, kể cả ở biên 700.000', () => {
  for (const price of ['500.000', '700.000']) {
    const { storage, store } = setup();
    store.startNewTrial({ priceText: price });
    equal(store.requestCommit().status, 'committed');
    equal(storage.writes, 1);
  }
});

for (const [label, price, reason, shortCost, shortTotal, expected] of [
  ['thiếu dự phòng', '800.000', 'short_reserve', 0, 100_000, 3_800_000],
  ['thiếu chi phí', '1.200.000', 'short_cost', 200_000, 500_000, 4_200_000],
]) {
  test(`${label}: có cảnh báo và chưa lưu`, () => {
    const { storage, store } = setup();
    store.startNewTrial({ priceText: price });
    const result = store.requestCommit();
    equal(result.status, 'needs_confirmation');
    deepEqual(result.confirmation, {
      planRevision: 0, draftVersion: 2, reason, shortCost, shortTotal,
    });
    deepEqual(store.getState().trial.confirmation, result.confirmation);
    deepEqual(planOf(store), createStudentPlan());
    equal(storage.writes, 0);
  });

  test(`${label}: từ chối thì không lưu, giữ nháp`, () => {
    const { storage, store } = setup();
    store.startNewTrial({ priceText: price });
    const { confirmation } = store.requestCommit();
    equal(store.rejectCommit().status, 'rejected');
    deepEqual(planOf(store), createStudentPlan());
    equal(store.getState().trial.draft.item.amount, Number(price.replaceAll('.', '')));
    equal(store.getState().trial.confirmation, null);
    // Cảnh báo đã từ chối không dùng lại được.
    equal(store.confirmCommit(confirmation).status, 'no_confirmation');
    equal(storage.writes, 0);
  });

  test(`${label}: đồng ý thì lưu, số dư không đổi`, () => {
    const { storage, store } = setup();
    store.startNewTrial({ priceText: price });
    const result = store.confirmCommit(store.requestCommit().confirmation);
    deepEqual(result, { status: 'committed', itemId: 'item-1', persisted: true });
    const { plan, budget, trial } = store.getState();
    equal(plan.balance, 4_000_000);
    equal(budget.expected, expected);
    equal(plan.plannedItems[2].status, 'confirmed');
    equal(trial, null);
    equal(storage.writes, 1);
  });
}

test('không thể xác nhận khi chưa thấy cảnh báo', () => {
  const { storage, store } = setup();
  equal(store.confirmCommit().status, 'no_confirmation');
  store.startNewTrial({ priceText: '800.000' });
  equal(store.confirmCommit({ planRevision: 0, draftVersion: 2 }).status, 'no_confirmation');
  equal(store.rejectCommit().status, 'no_confirmation');
  equal(storage.writes, 0);
});

test('đổi giá sau cảnh báo phải xem cảnh báo mới', () => {
  const { storage, store } = setup();
  store.startNewTrial({ priceText: '800.000' });
  const old = store.requestCommit().confirmation;
  store.changePrice('1.200.000');
  equal(store.confirmCommit(old).status, 'no_confirmation');
  const fresh = store.requestCommit().confirmation;
  equal(store.confirmCommit(old).status, 'no_confirmation');
  equal(storage.writes, 0);
  equal(store.confirmCommit(fresh).status, 'committed');
});

// Ca 3: lưu

test('bấm chốt hai lần chỉ có một khoản và một lần ghi', () => {
  const { storage, store } = setup();
  store.startNewTrial({ priceText: '800.000' });
  const { confirmation } = store.requestCommit();
  equal(store.confirmCommit(confirmation).status, 'committed');
  equal(store.confirmCommit(confirmation).status, 'no_confirmation');
  equal(store.requestCommit().status, 'no_draft');
  equal(planOf(store).plannedItems.length, 3);
  equal(planOf(store).revision, 1);
  equal(storage.writes, 1);
});

test('bản lưu chỉ có dữ liệu kế hoạch, không có nháp hay số dẫn xuất', () => {
  const { storage, store } = setup();
  commit(store, '800.000');
  deepEqual([...storage.data.keys()], [KEY]);
  deepEqual(JSON.parse(storage.data.get(KEY)), {
    schemaVersion: 4,
    profileId: 'demo-student',
    stageId: '2026-12-22',
    plan: {
      profileId: 'demo-student', revision: 1, balance: 4_000_000, reserve: 300_000,
      asOf: '2026-12-22', periodEnd: '2026-12-31',
      plannedItems: [
        ...createStudentPlan().plannedItems,
        { id: 'item-1', name: 'Khoản muốn mua', amount: 800_000, dueDate: '2026-12-22', status: 'confirmed' },
      ],
      transactions: [],
      goal: null,
    },
  });
});

// Ca 4: tải lại

test('mở lại khi đang thử: bỏ nháp', () => {
  const { store, open } = setup();
  store.startNewTrial({ priceText: '800.000' });
  store.requestCommit();
  const reopened = open();
  equal(reopened.getState().trial, null);
  deepEqual(planOf(reopened), createStudentPlan());
});

test('mở lại sau khi chốt: phục hồi phương án đã chốt', () => {
  const { store, open } = setup();
  commit(store, '1.200.000');
  const reopened = open();
  deepEqual(reopened.getState(), store.getState());
  equal(reopened.getState().source, 'saved');
});

test('mở lại khi đang sửa khoản đã chốt: giữ giá đã chốt', () => {
  const { store, open } = setup();
  const { itemId } = commit(store, '800.000');
  store.startEditTrial(itemId);
  store.changePrice('1.200.000');
  equal(amountOf(open()), 3_800_000);
});

// Ca 5: sửa khoản đã chốt

test('sửa 800.000 thành 1.200.000 thay giá của chính khoản đó', () => {
  const { store, open } = setup();
  const { itemId } = commit(store, '800.000');
  equal(store.startEditTrial(itemId).status, 'started');
  store.changePrice('1.200.000');
  equal(amountOf(store), 3_800_000);
  const result = store.confirmCommit(store.requestCommit().confirmation);
  equal(result.itemId, itemId);
  equal(amountOf(store), 4_200_000);
  equal(planOf(store).balance, 4_000_000);
  equal(planOf(store).plannedItems.length, 3);
  equal(planOf(store).revision, 2);
  deepEqual(planOf(open()), planOf(store));
});

test('hủy hoặc từ chối khi sửa: giữ 800.000', () => {
  const { store } = setup();
  const { itemId } = commit(store, '800.000');
  store.startEditTrial(itemId);
  store.changePrice('1.200.000');
  store.requestCommit();
  store.rejectCommit();
  store.cancelTrial();
  equal(amountOf(store), 3_800_000);
});

test('khoản thử mới thứ hai có id riêng', () => {
  const { store } = setup();
  commit(store, '100.000');
  commit(store, '50.000');
  equal(amountOf(store), 3_150_000);
  deepEqual(planOf(store).plannedItems.slice(2).map(({ id }) => id), ['item-1', 'item-2']);
});

test('không sửa được khoản không tồn tại', () => {
  equal(setup().store.startEditTrial('unknown').status, 'item_unavailable');
});

// Lỗi lưu trữ

for (const [label, raw] of [
  ['không phải JSON', '{hỏng'],
  ['null', 'null'],
  ['thiếu plan', JSON.stringify({ schemaVersion: 1, profileId: 'demo-student', stageId: '2026-12-22' })],
  ['số dư âm', null, (data) => { data.plan.balance = -1; }],
  ['revision sai', null, (data) => { data.plan.revision = 0; }],
  ['trùng khoản', null, (data) => { data.plan.plannedItems.push(data.plan.plannedItems[0]); }],
  ['tên sai kiểu', null, (data) => { data.plan.plannedItems[0].name = 5; }],
  ['ngày mốc lệch', null, (data) => { data.plan.asOf = '2026-12-21'; }],
  ['hồ sơ khác', null, (data) => { data.profileId = 'minh'; }],
].map(([label, raw, change]) => {
  if (raw) return [label, raw];
  const { storage, store } = setup();
  commit(store, '800.000');
  const data = JSON.parse(storage.data.get(KEY));
  change(data);
  return [label, JSON.stringify(data)];
})) {
  test(`dữ liệu hỏng (${label}): mở hồ sơ mẫu, giữ bản sao, chốt tiếp được`, () => {
    const { storage, open } = setup();
    storage.data.set(KEY, raw);
    const store = open();
    deepEqual(planOf(store), createStudentPlan());
    equal(store.getState().notice, 'corrupt_data');
    open(); // Mở lại không tạo thêm bản sao.
    commit(store, '800.000');
    equal(storage.data.get(`${KEY}:corrupt:1`), raw);
    equal(storage.data.has(`${KEY}:corrupt:2`), false);
    equal(amountOf(open()), 3_800_000);
  });
}

test('bản hỏng thứ hai không đè bản sao thứ nhất', () => {
  const { storage, open } = setup();
  for (const raw of ['{một', '{hai']) {
    storage.data.set(KEY, raw);
    open();
  }
  equal(storage.data.get(`${KEY}:corrupt:1`), '{một');
  equal(storage.data.get(`${KEY}:corrupt:2`), '{hai');
});

test('không sao lưu được bản hỏng thì không ghi đè', () => {
  const { storage, open } = setup();
  storage.data.set(KEY, '{hỏng');
  storage.failWrite = true;
  const store = open();
  storage.failWrite = false;
  equal(commit(store, '800.000').persisted, false);
  equal(storage.data.get(KEY), '{hỏng');
});

test('dữ liệu của bản mới hơn: không đọc, không ghi đè', () => {
  const { storage, open } = setup();
  const raw = JSON.stringify({ schemaVersion: 6 });
  storage.data.set(KEY, raw);
  const store = open();
  equal(store.getState().notice, 'newer_data');
  equal(commit(store, '800.000').persisted, false);
  equal(store.getState().notice, 'newer_data');
  equal(storage.data.get(KEY), raw);
});

test('không truy cập được bộ lưu: dùng trong phiên', () => {
  const store = createStore({
    basePlan: createStudentPlan(),
    getStorage: () => { throw new Error('Bị chặn'); },
    createId: () => 'item-1',
  });
  equal(store.getState().notice, 'session_only');
  equal(commit(store, '800.000').persisted, false);
  equal(store.getState().source, 'session');
  equal(amountOf(store), 3_800_000);
});

test('ghi lỗi: giữ trong phiên, lần chốt sau ghi lại được', () => {
  const { storage, store, open } = setup();
  storage.failWrite = true;
  equal(commit(store, '100.000').persisted, false);
  equal(store.getState().notice, 'session_only');
  store.startNewTrial({ priceText: '50.000' });
  store.cancelTrial();
  equal(amountOf(store), 3_100_000);
  storage.failWrite = false;
  equal(commit(store, '50.000').persisted, true);
  equal(store.getState().notice, null);
  equal(amountOf(open()), 3_150_000);
});

// Hai tab

test('tab khác đã chốt: không ghi đè, tải lại để lấy bản mới', () => {
  const { storage, store, open } = setup();
  const other = open();
  commit(other, '100.000');
  const result = commit(store, '800.000');
  equal(result.status, 'conflict');
  equal(store.getState().notice, 'changed_elsewhere');
  equal(store.getState().trial.draft.item.amount, 800_000);
  equal(storage.writes, 1);
  store.reload();
  deepEqual(planOf(store), planOf(other));
  equal(store.getState().trial, null);
  equal(store.getState().notice, null);
});

test('hủy khi tab khác đã chốt: mở bản đã lưu', () => {
  const { store, open } = setup();
  store.startNewTrial({ priceText: '800.000' });
  commit(open(), '100.000');
  store.cancelTrial();
  equal(amountOf(store), 3_100_000);
});

test('hủy không làm mất kế hoạch chỉ giữ trong phiên khi tab khác đã chốt', () => {
  const { storage, store, open } = setup();
  storage.failWrite = true;
  commit(store, '200.000');
  storage.failWrite = false;
  commit(open(), '100.000');
  store.startNewTrial({ priceText: '50.000' });
  store.cancelTrial();
  equal(amountOf(store), 3_200_000);
  equal(store.getState().source, 'session');
});

test('hồ sơ khác nhau lưu riêng', () => {
  const { storage, store } = setup();
  commit(store, '800.000');
  const other = createStore({
    basePlan: { ...createStudentPlan(), profileId: 'other' },
    getStorage: () => storage,
  });
  equal(amountOf(other), 3_000_000);
});

// Hợp đồng với giao diện

test('sửa trạng thái nhận được không làm hỏng store', () => {
  const { store } = setup();
  store.startNewTrial({ priceText: '800.000' });
  const state = store.getState();
  state.plan.balance = 0;
  state.trial.draft.item.amount = 0;
  const { confirmation } = store.requestCommit();
  confirmation.shortTotal = 0;
  equal(planOf(store).balance, 4_000_000);
  equal(store.getState().trial.evaluation.trial.expected, 3_800_000);
  equal(store.getState().trial.confirmation.shortTotal, 100_000);
});

test('subscribe nhận trạng thái mới và hủy đăng ký được', () => {
  const { store } = setup();
  const seen = [];
  const unsubscribe = store.subscribe((state) => seen.push(state.trial?.draft.item.amount ?? null));
  store.startNewTrial({ priceText: '800.000' });
  store.changePrice('900.000');
  store.cancelTrial();
  unsubscribe();
  store.startNewTrial();
  deepEqual(seen, [800_000, 900_000, null]);
});
