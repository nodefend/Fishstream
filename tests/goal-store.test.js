import { createStore } from '../src/app/store.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test, throws } from './harness.js';
import { applyGoal, startGoal } from '../src/simulation/goal-draft.js';

const KEY = 'fishstream:v1:demo-student:2026-12-22';

// Bản lưu thật, do mã Chặng 1 ở commit b430102 ghi ra sau khi chốt 800.000 đ.
const STAGE_1_SAVE = '{"schemaVersion":1,"profileId":"demo-student","stageId":"2026-12-22","plan":{"profileId":"demo-student","revision":1,"balance":4000000,"reserve":300000,"asOf":"2026-12-22","periodEnd":"2026-12-31","plannedItems":[{"id":"rent","name":"Tiền trọ","amount":2000000,"dueDate":"2026-12-25","status":"confirmed"},{"id":"living","name":"Tiền ăn và sinh hoạt","amount":1000000,"dueDate":"2026-12-31","status":"confirmed"},{"id":"item-1","name":"Khoản muốn mua","amount":800000,"dueDate":"2026-12-22","status":"confirmed"}]}}';

function setup({ storage = createFakeStorage(), raw } = {}) {
  if (raw) storage.data.set(KEY, raw);
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `new-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
function commitGoal(store, optionId = 'cut-all') {
  store.startGoalDraft();
  store.selectGoalOption(optionId);
  return store.commitGoal();
}
const saved = (storage) => JSON.parse(storage.data.get(KEY));

// Nháp

test('mục tiêu: mở nháp điền sẵn ví dụ mua xe, ra 12, 10, 8 tháng', () => {
  const { store, storage } = setup();
  equal(store.getState().goal, null);
  equal(store.startGoalDraft().status, 'started');
  const { draft, errors, evaluation } = store.getState().goalDraft;
  deepEqual(draft.texts, { name: 'Mua xe', target: '30.000.000', saved: '6.000.000', deadline: '8' });
  deepEqual(errors, {});
  deepEqual(evaluation.result.options.map(({ periods }) => periods), [12, 10, 8]);
  equal(evaluation.selected, null);
  equal(storage.writes, 0);
});

test('mục tiêu: đổi ô nhập tính lại và bỏ phương án đang chọn', () => {
  const { store } = setup();
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  equal(store.changeGoal('target', '18.000.000').status, 'changed');
  const { draft, evaluation } = store.getState().goalDraft;
  equal(draft.optionId, null);
  deepEqual(evaluation.result.options.map(({ periods }) => periods), [6, 5, 4]);
  equal(store.commitGoal().status, 'no_option');
});

for (const [field, text, error] of [
  ['name', '  ', 'empty'], ['name', 'x'.repeat(61), 'too_large'],
  ['target', '', 'empty'], ['target', 'abc', 'format'], ['target', '-1', 'format'], ['target', '1,5', 'format'],
  ['target', '0', 'zero'], ['target', '1.000.000.001', 'too_large'],
  ['saved', '', 'empty'], ['saved', '80.00', 'format'], ['saved', '1.000.000.001', 'too_large'],
  ['deadline', '0', 'format'], ['deadline', '-1', 'format'], ['deadline', '1.5', 'format'],
  ['deadline', '8 tháng', 'format'], ['deadline', '601', 'too_large'],
]) {
  test(`mục tiêu: ô ${field} từ chối "${text.slice(0, 15)}"`, () => {
    const { store, storage } = setup();
    store.startGoalDraft();
    store.selectGoalOption('cut-all');
    equal(store.changeGoal(field, text).status, 'invalid_goal');
    deepEqual(store.getState().goalDraft.errors, { [field]: error });
    equal(store.getState().goalDraft.evaluation, null);
    equal(store.selectGoalOption('cut-all').status, 'invalid_goal');
    equal(store.commitGoal().status, 'no_option');
    equal(storage.writes, 0);
  });
}

test('mục tiêu: số đã dành 0 và hạn trống hợp lệ', () => {
  const { store } = setup();
  store.startGoalDraft();
  equal(store.changeGoal('saved', '0').status, 'changed');
  equal(store.changeGoal('deadline', '').status, 'changed');
  equal(store.getState().goalDraft.evaluation.result.remaining, 30_000_000);
  equal(store.getState().goalDraft.evaluation.result.deadline, null);
});

test('mục tiêu: hủy không lưu và không đổi kế hoạch', () => {
  const { store, storage } = setup();
  store.startGoalDraft();
  store.changeGoal('target', '40.000.000');
  store.selectGoalOption('keep');
  equal(store.cancelGoal().status, 'cancelled');
  deepEqual(store.getState().plan, createStudentPlan());
  equal(store.getState().goalDraft, null);
  equal(storage.writes, 0);
  equal(store.cancelGoal().status, 'no_draft');
});

test('mục tiêu: không mở chồng nháp thử giá hoặc lưu thiết lập', () => {
  const { store } = setup();
  store.startGoalDraft();
  equal(store.startNewTrial({ priceText: '1' }).status, 'draft_in_progress');
  equal(store.startEditTrial('rent').status, 'draft_in_progress');
  equal(store.startGoalDraft().status, 'draft_in_progress');
  equal(store.saveSettings({ balanceText: '1', reserveText: '1' }).status, 'draft_in_progress');
  store.cancelGoal();
  store.startNewTrial({ priceText: '1' });
  equal(store.startGoalDraft().status, 'draft_in_progress');
  equal(store.saveSettings({ balanceText: '1', reserveText: '1' }).status, 'draft_in_progress');
});

test('mục tiêu: không có nháp thì không thao tác được', () => {
  const { store } = setup();
  equal(store.changeGoal('name', 'A').status, 'no_draft');
  equal(store.selectGoalOption('keep').status, 'no_draft');
  equal(store.commitGoal().status, 'no_draft');
  const bare = createStore({ basePlan: createStudentPlan(), getStorage: () => createFakeStorage() });
  equal(bare.startGoalDraft().status, 'no_template');
});

test('mục tiêu: đã đủ tiền hoặc phương án lạ thì không chọn được', () => {
  const { store } = setup();
  store.startGoalDraft();
  equal(store.selectGoalOption('unknown').status, 'option_unavailable');
  store.changeGoal('saved', '30.000.000');
  equal(store.selectGoalOption('cut-all').status, 'option_unavailable');
});

test('mục tiêu: phương án dành 0 không chọn và không chốt được', () => {
  const template = createCarGoalTemplate();
  template.cashflow.income = 10_000_000;
  const store = createStore({
    basePlan: createStudentPlan(), goalTemplate: template, getStorage: () => createFakeStorage(),
  });
  store.startGoalDraft();
  equal(store.selectGoalOption('keep').status, 'option_unavailable');
  equal(store.selectGoalOption('cut-all').status, 'selected');
  throws(() => applyGoal(createStudentPlan(), {
    ...startGoal(createStudentPlan(), template), optionId: 'keep',
  }), /Chưa có phương án/);
});

test('mục tiêu: nháp cũ không áp được vào kế hoạch đã đổi', () => {
  const plan = createStudentPlan();
  const draft = { ...startGoal(plan, createCarGoalTemplate()), optionId: 'cut-all' };
  equal(applyGoal(plan, draft).goal.optionId, 'cut-all');
  throws(() => applyGoal({ ...plan, revision: 1 }, draft), /phiên bản kế hoạch khác/);
});

// Chốt

test('chốt lộ trình 8 tháng: số dư, dự phòng, dự kiến, số đã dành giữ nguyên', () => {
  const { store, storage } = setup();
  const before = store.getState();
  deepEqual(commitGoal(store), { status: 'committed', persisted: true });
  const after = store.getState();
  deepEqual(after.budget, before.budget);
  deepEqual(after.plan, { ...before.plan, revision: 1, goal: after.plan.goal });
  equal(after.goal.result.saved, 6_000_000);
  equal(after.goal.selected.periods, 8);
  equal(after.goal.selected.perPeriod, 3_000_000);
  deepEqual(after.goal.milestones.map(({ amount }) => amount), [9_000_000, 18_000_000, 30_000_000]);
  equal(after.goalDraft, null);
  equal(storage.writes, 1);
});

test('bản lưu chốt lộ trình chỉ có đầu vào, chưa có giao dịch', () => {
  const { store, storage } = setup();
  commitGoal(store);
  const data = saved(storage);
  equal(data.schemaVersion, 4);
  deepEqual(Object.keys(data.plan).sort(), [
    'asOf', 'balance', 'goal', 'periodEnd', 'plannedItems', 'profileId', 'reserve', 'revision', 'transactions',
  ]);
  deepEqual(data.plan.transactions, []);
  deepEqual(data.plan.goal, { ...createCarGoalTemplate(), optionId: 'cut-all', startDate: '2026-12-22' });
});

test('mở lại: phục hồi mục tiêu và lộ trình, bỏ nháp dở', () => {
  const { store, open } = setup();
  commitGoal(store, 'cut-dining');
  const committed = store.getState();
  store.startGoalDraft();
  store.changeGoal('target', '99.000.000');
  deepEqual(open().getState(), committed);
  equal(open().getState().goal.selected.periods, 10);
});

test('chốt lộ trình muộn hạn được phép và nêu phần thiếu', () => {
  const { store } = setup();
  equal(commitGoal(store, 'keep').status, 'committed');
  equal(store.getState().goal.selected.latePeriods, 4);
  equal(store.getState().goal.selected.shortAtDeadline, 8_000_000);
});

test('chốt lại thay lộ trình cũ, nháp mở từ lộ trình đã chốt', () => {
  const { store, storage } = setup();
  commitGoal(store, 'keep');
  store.startGoalDraft();
  store.changeGoal('name', '  Mua laptop ');
  store.changeGoal('target', '18.000.000');
  store.selectGoalOption('cut-dining');
  store.commitGoal();
  const { goal, revision } = store.getState().plan;
  equal(goal.name, 'Mua laptop');
  equal(goal.target, 18_000_000);
  equal(revision, 2);
  store.startGoalDraft();
  equal(store.getState().goalDraft.draft.texts.name, 'Mua laptop');
  equal(storage.writes, 2);
});

test('bấm chốt hai lần chỉ lưu một lần', () => {
  const { store, storage } = setup();
  commitGoal(store);
  equal(store.commitGoal().status, 'no_draft');
  equal(storage.writes, 1);
});

test('thử giá, sửa giá và lộ trình không làm mất nhau', () => {
  const { store, open } = setup();
  commitGoal(store);
  store.startNewTrial({ priceText: '800.000' });
  const { itemId } = store.confirmCommit(store.requestCommit().confirmation);
  store.startEditTrial(itemId);
  store.changePrice('1.200.000');
  store.confirmCommit(store.requestCommit().confirmation);
  const state = open().getState();
  equal(state.budget.expected, 4_200_000);
  equal(state.plan.plannedItems.length, 3);
  equal(state.plan.balance, 4_000_000);
  equal(state.goal.selected.periods, 8);
});

test('thiếu tiền kỳ này không đổi lộ trình đã chốt và số đã dành; chỉ đổi phần dự kiến của tháng 1', () => {
  const { store } = setup();
  commitGoal(store);
  const before = store.getState().goal;
  store.startNewTrial({ priceText: '1.200.000' });
  store.confirmCommit(store.requestCommit().confirmation);
  equal(store.getState().budget.status, 'short_cost');
  const { result, selected, milestones, progress } = store.getState().goal;
  deepEqual({ result, selected, milestones }, { result: before.result, selected: before.selected, milestones: before.milestones });
  deepEqual([progress.saved, progress.remaining], [6_000_000, 24_000_000]);
  deepEqual([progress.current.expected, progress.current.purchases], [1_800_000, 1_200_000]);
  equal(progress.reachedPeriod, 9);
});

// Thiết lập

test('thiết lập: xem trước chỉ đọc, lưu thì tính lại qua bộ tính', () => {
  const { store, storage, open } = setup();
  const texts = { balanceText: '5.000.000', reserveText: '500.000' };
  const { errors, budget } = store.previewSettings(texts);
  deepEqual(errors, {});
  equal(budget.perDay, 150_000);
  equal(store.getState().budget.perDay, 70_000);
  equal(storage.writes, 0);

  deepEqual(store.saveSettings(texts), { status: 'committed', persisted: true });
  deepEqual(open().getState(), store.getState());
  equal(open().getState().budget.perDay, 150_000);
  equal(open().getState().plan.balance, 5_000_000);
  equal(open().getState().plan.reserve, 500_000);
});

test('thiết lập: hạ số dư làm phần thiếu hiện đúng', () => {
  const { store } = setup();
  store.saveSettings({ balanceText: '2.800.000', reserveText: '300.000' });
  const { budget } = store.getState();
  equal(budget.status, 'short_cost');
  equal(budget.shortCost, 200_000);
  equal(budget.shortTotal, 500_000);
});

test('thiết lập: 0 hợp lệ, giá trị sai không lưu', () => {
  const { store, storage } = setup();
  equal(store.saveSettings({ balanceText: '0', reserveText: '0' }).status, 'committed');
  const writes = storage.writes;
  for (const text of ['', '-1', '1,5', 'abc', '1.000.000.001']) {
    const balance = store.saveSettings({ balanceText: text, reserveText: '0' });
    equal(balance.status, 'invalid_settings');
    deepEqual(Object.keys(balance.errors), ['balance']);
    const both = store.previewSettings({ balanceText: text, reserveText: text });
    deepEqual(Object.keys(both.errors), ['balance', 'reserve']);
    equal(both.budget, null);
  }
  equal(storage.writes, writes);
});

test('thiết lập: không đổi lộ trình, khoản đã chốt và số đã dành', () => {
  const { store } = setup({ raw: STAGE_1_SAVE });
  commitGoal(store);
  const before = store.getState();
  store.saveSettings({ balanceText: '9.000.000', reserveText: '0' });
  const after = store.getState();
  deepEqual(after.goal, before.goal);
  deepEqual(after.plan.plannedItems, before.plan.plannedItems);
});

// Bản lưu Chặng 1

test('bản lưu Chặng 1: đọc được, không báo hỏng, không tự ghi lại', () => {
  const { store, storage } = setup({ raw: STAGE_1_SAVE });
  const { source, notice, goal, plan, budget } = store.getState();
  equal(source, 'saved');
  equal(notice, null);
  equal(goal, null);
  equal(plan.balance, 4_000_000);
  equal(plan.plannedItems.length, 3);
  equal(budget.expected, 3_800_000);
  equal(storage.data.get(KEY), STAGE_1_SAVE);
  equal(storage.writes, 0);
});

test('bản lưu Chặng 1: chốt lộ trình, sửa khoản, thiết lập rồi mở lại', () => {
  const { store, storage, open } = setup({ raw: STAGE_1_SAVE });
  equal(commitGoal(store).persisted, true);
  store.startEditTrial('item-1');
  store.changePrice('1.200.000');
  equal(store.confirmCommit(store.requestCommit().confirmation).persisted, true);
  equal(store.saveSettings({ balanceText: '5.000.000', reserveText: '300.000' }).persisted, true);
  equal(saved(storage).schemaVersion, 4);
  const state = open().getState();
  equal(state.budget.expected, 4_200_000);
  equal(state.plan.plannedItems.length, 3);
  equal(state.goal.selected.periods, 8);
  equal(state.plan.revision, 4);
  deepEqual([...storage.data.keys()], [KEY]);
});

test('bản lưu Chặng 1: hủy nháp mục tiêu giữ nguyên bản lưu', () => {
  const { store, storage } = setup({ raw: STAGE_1_SAVE });
  store.startGoalDraft();
  store.cancelGoal();
  equal(storage.data.get(KEY), STAGE_1_SAVE);
});

// Bản lưu hỏng, lỗi lưu, hai tab

for (const [label, change] of [
  ['thiếu goal', ({ plan }) => { delete plan.goal; }],
  ['mục tiêu 0', ({ plan }) => { plan.goal.target = 0; }],
  ['số đã dành âm', ({ plan }) => { plan.goal.saved = -1; }],
  ['số lẻ', ({ plan }) => { plan.goal.cashflow.income = 1.5; }],
  ['hạn sai', ({ plan }) => { plan.goal.deadline = 0; }],
  ['tên rỗng', ({ plan }) => { plan.goal.name = ''; }],
  ['tên khoản sai kiểu', ({ plan }) => { plan.goal.cashflow.optional[0].name = 5; }],
  ['phương án lạ', ({ plan }) => { plan.goal.optionId = 'unknown'; }],
  ['phương án không thể đủ', ({ plan }) => { plan.goal.cashflow.income = 0; }],
  ['ngày bắt đầu sai', ({ plan }) => { plan.goal.startDate = '2026-13-01'; }],
  ['thiếu thu chi', ({ plan }) => { delete plan.goal.cashflow; }],
]) {
  test(`lộ trình lưu bị hỏng (${label}): mở hồ sơ mẫu, giữ bản sao`, () => {
    const { store, storage, open } = setup();
    commitGoal(store);
    const data = saved(storage);
    change(data);
    const raw = JSON.stringify(data);
    storage.data.set(KEY, raw);
    const reopened = open().getState();
    equal(reopened.notice, 'corrupt_data');
    deepEqual(reopened.plan, createStudentPlan());
    equal(storage.data.get(`${KEY}:corrupt:1`), raw);
  });
}

test('lộ trình và thiết lập khi không lưu được: giữ trong phiên', () => {
  const { store, storage, open } = setup();
  storage.failWrite = true;
  deepEqual(commitGoal(store), { status: 'committed', persisted: false });
  equal(store.getState().source, 'session');
  equal(store.getState().notice, 'session_only');
  equal(store.saveSettings({ balanceText: '1', reserveText: '0' }).persisted, false);
  equal(open().getState().goal, null);
  storage.failWrite = false;
  equal(store.saveSettings({ balanceText: '5.000.000', reserveText: '0' }).persisted, true);
  equal(open().getState().goal.selected.periods, 8);
});

test('hai tab: chốt lộ trình và lưu thiết lập không ghi đè bản mới hơn', () => {
  const { store, storage, open } = setup();
  commitGoal(open(), 'keep');
  equal(store.saveSettings({ balanceText: '1', reserveText: '0' }).status, 'conflict');
  equal(commitGoal(store).status, 'conflict');
  equal(store.getState().notice, 'changed_elsewhere');
  equal(store.getState().goalDraft.draft.optionId, 'cut-all');
  equal(storage.writes, 1);
  store.reload();
  equal(store.getState().goalDraft, null);
  equal(store.getState().goal.selected.id, 'keep');
});

test('hủy nháp mục tiêu khi tab khác đã chốt: mở bản đã lưu', () => {
  const { store, open } = setup();
  store.startGoalDraft();
  commitGoal(open(), 'keep');
  store.cancelGoal();
  equal(store.getState().goal.selected.id, 'keep');
});

test('sửa trạng thái mục tiêu nhận được không làm hỏng store', () => {
  const { store } = setup();
  commitGoal(store);
  store.startGoalDraft();
  const state = store.getState();
  state.plan.goal.target = 1;
  state.goal.result.saved = 0;
  state.goalDraft.draft.cashflow.income = 0;
  equal(store.getState().plan.goal.target, 30_000_000);
  equal(store.getState().goal.result.saved, 6_000_000);
  equal(store.getState().goalDraft.draft.cashflow.income, 12_000_000);
});
