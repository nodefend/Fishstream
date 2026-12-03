import { createStore } from '../src/app/store.js';
import { calculateGoal } from '../src/core/goal.js';
import {
  addContribution, assertContributions, goalPurchases, periodOf, trackGoal, trackRoute,
} from '../src/core/goal-progress.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { applyGoal, startGoal } from '../src/simulation/goal-draft.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test, throws } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

// Mục 3.3, Tiết kiệm thực tế. Ví dụ trong project-plan.md: mua xe 30.000.000 đ, đã dành 6.000.000 đ, dành
// 3.000.000 đ/tháng thì đạt ở tháng 8. Khoản mua 800.000 đ làm tháng 1 chỉ dành được 2.200.000 đ, không bù lại:
// đã dành 8.200.000 đ, còn thiếu 21.800.000 đ, cuối tháng 8 có 29.200.000 đ, mốc đạt sang tháng 9.

const KEY = 'fishstream:v1:demo-student:2026-12-22';
const START = '2026-12-22';
const carGoal = (extra = {}) => ({ ...createCarGoalTemplate(), optionId: 'cut-all', startDate: START, ...extra });
const purchase800 = [{ amount: 800_000, period: 1 }];
const at = (progress, period) => progress.periods[period - 1];

// Kỳ của lộ trình

for (const [date, period] of [
  ['2026-12-22', 1], ['2026-12-31', 1], ['2027-01-21', 1], ['2027-01-22', 2], ['2027-08-21', 8],
  ['2027-08-22', 9], ['2026-12-01', 1],
]) {
  test(`tiến độ: ngày ${date} thuộc tháng ${period} của lộ trình bắt đầu ${START}`, () => {
    equal(periodOf(START, date), period);
  });
}

// Bộ tính

test('tiến độ: chưa ghi nhận, chưa mua thêm: đúng lộ trình đã chốt, tháng 8, mốc 9, 18, 30 triệu', () => {
  const progress = trackGoal(carGoal(), { asOf: START });
  deepEqual([progress.saved, progress.remaining, progress.reachedPeriod, progress.plannedPeriods, progress.delay],
    [6_000_000, 24_000_000, 8, 8, 0]);
  deepEqual(progress.milestones.map(({ period, amount }) => [period, amount]),
    [[1, 9_000_000], [4, 18_000_000], [8, 30_000_000]]);
  equal(calculateGoal(carGoal()).options.find(({ id }) => id === 'cut-all').periods, 8);
});

test('tiến độ: khoản mua 800.000 đ tháng 1 chỉ đổi phần dự kiến: tháng 1 dành 2.200.000 đ, đạt tháng 9', () => {
  const progress = trackGoal(carGoal(), { asOf: START, purchases: purchase800 });
  // Số đã dành thực tế không đổi.
  deepEqual([progress.saved, progress.contributed, progress.remaining], [6_000_000, 0, 24_000_000]);
  deepEqual(progress.current, { period: 1, recorded: null, expected: 2_200_000, purchases: 800_000 });
  deepEqual([at(progress, 1).kind, at(progress, 1).amount, at(progress, 8).total], ['expected', 2_200_000, 29_200_000]);
  deepEqual([progress.reachedPeriod, progress.delay], [9, 1]);
});

test('tiến độ: ca nghiệm thu: ghi nhận 2.200.000 đ tháng 1 → đã dành 8.200.000, còn 21.800.000, tháng 8 có 29.200.000, đạt tháng 9', () => {
  const goal = carGoal({ contributions: [{ id: 'c1', amount: 2_200_000, date: START }] });
  for (const purchases of [[], purchase800]) {
    const progress = trackGoal(goal, { asOf: START, purchases });
    deepEqual([progress.saved, progress.contributed, progress.remaining], [8_200_000, 2_200_000, 21_800_000]);
    // Đã có số thực góp của tháng 1 thì không trừ khoản mua của tháng đó thêm lần nữa.
    deepEqual([at(progress, 1).kind, at(progress, 1).amount], ['actual', 2_200_000]);
    deepEqual(progress.current, { period: 1, recorded: 2_200_000, expected: purchases.length ? 2_200_000 : 3_000_000,
      purchases: purchases.length ? 800_000 : 0 });
    equal(at(progress, 8).total, 29_200_000);
    deepEqual([progress.reachedPeriod, progress.plannedPeriods, progress.delay], [9, 8, 1]);
    deepEqual(progress.milestones.map(({ period, kind, amount, reached }) => [period, kind, amount, reached]),
      [[1, 'actual', 8_200_000, false], [8, 'expected', 29_200_000, false], [9, 'expected', 30_000_000, true]]);
  }
});

test('tiến độ: nhiều lần ghi trong cùng tháng cộng lại; ghi đủ 3.000.000 đ thì về lại tháng 8', () => {
  const goal = carGoal({ contributions: [
    { id: 'a', amount: 1_000_000, date: START }, { id: 'b', amount: 2_000_000, date: '2026-12-30' }] });
  const progress = trackGoal(goal, { asOf: START, purchases: purchase800 });
  deepEqual([progress.saved, at(progress, 1).amount, progress.reachedPeriod], [9_000_000, 3_000_000, 8]);
});

test('tiến độ: khoản mua của tháng sau chỉ trừ vào tháng đó', () => {
  const goal = carGoal({ contributions: [{ id: 'c1', amount: 3_000_000, date: START }] });
  const progress = trackGoal(goal, { asOf: START, purchases: [{ amount: 800_000, period: 2 }] });
  deepEqual([at(progress, 1).amount, at(progress, 2).amount, at(progress, 8).total, progress.reachedPeriod],
    [3_000_000, 2_200_000, 29_200_000, 9]);
});

test('tiến độ: khoản mua lớn hơn mức dành thì tháng đó dành 0 đ, không âm', () => {
  const progress = trackGoal(carGoal(), { asOf: START, purchases: [{ amount: 5_000_000, period: 1 }] });
  deepEqual([progress.current.expected, at(progress, 1).total, progress.reachedPeriod], [0, 6_000_000, 9]);
});

test('tiến độ: tháng đã qua mà chưa ghi nhận thì tính 0 đ', () => {
  const progress = trackGoal(carGoal(), { asOf: '2027-02-22' });
  deepEqual(progress.periods.slice(0, 3).map(({ kind, amount }) => [kind, amount]),
    [['missed', 0], ['missed', 0], ['expected', 3_000_000]]);
  deepEqual([progress.currentPeriod, progress.reachedPeriod], [3, 10]);
});

test('tiến độ: ghi nhận đủ số tiền thì còn thiếu 0 đ và đã đạt', () => {
  const progress = trackGoal(carGoal({ contributions: [{ id: 'c', amount: 24_000_000, date: START }] }), { asOf: START });
  deepEqual([progress.saved, progress.remaining, progress.reachedPeriod], [30_000_000, 0, 1]);
});

test('tiến độ: khoản mua thêm không gồm tiền trọ, tiền ăn của hồ sơ và khoản đã bỏ; khoản đã trả vẫn tính một lần', () => {
  const plan = { ...createStudentPlan(), goal: carGoal() };
  plan.plannedItems = [...plan.plannedItems,
    { id: 'a', name: 'Tai nghe', amount: 800_000, dueDate: '2026-12-22', status: 'paid' },
    { id: 'b', name: 'Bỏ', amount: 500_000, dueDate: '2026-12-22', status: 'dismissed' },
    { id: 'c', name: 'Tháng sau', amount: 300_000, dueDate: '2027-01-25', status: 'confirmed' }];
  deepEqual(goalPurchases(plan, new Set(['rent', 'living'])).map(({ id, period }) => [id, period]), [['a', 1], ['c', 2]]);
});

test('tiến độ: ghi nhận không đổi số dư, giao dịch và các trường khác của lộ trình', () => {
  const plan = { ...createStudentPlan(), goal: carGoal() };
  const next = addContribution(plan, { id: 'c1', amount: 2_200_000 });
  deepEqual([next.balance, next.transactions, next.reserve], [plan.balance, plan.transactions, plan.reserve]);
  deepEqual(next.goal, { ...plan.goal, contributions: [{ id: 'c1', amount: 2_200_000, date: START }] });
  throws(() => addContribution(next, { id: 'c1', amount: 1 }), /đã có/);
  throws(() => addContribution(plan, { id: 'c2', amount: 0 }), /lớn hơn 0/);
  throws(() => addContribution({ ...plan, goal: null }, { id: 'c3', amount: 1 }), /Chưa có lộ trình/);
});

for (const [label, contributions, pattern] of [
  ['không phải danh sách', {}, /Sai danh sách/],
  ['trùng mã', [{ id: 'x', amount: 1, date: START }, { id: 'x', amount: 1, date: START }], /Sai mã/],
  ['mã trống', [{ id: '', amount: 1, date: START }], /Sai mã/],
  ['số tiền 0', [{ id: 'x', amount: 0, date: START }], /lớn hơn 0/],
  ['số tiền âm', [{ id: 'x', amount: -1, date: START }], /Tiền đã dành/],
  ['số tiền lẻ', [{ id: 'x', amount: 1.5, date: START }], /Tiền đã dành/],
  ['ngày sai', [{ id: 'x', amount: 1, date: '2026-13-01' }], /./],
  ['trước ngày bắt đầu', [{ id: 'x', amount: 1, date: '2026-12-21' }], /trước ngày bắt đầu/],
]) {
  test(`tiến độ: lần ghi nhận lỗi bị từ chối: ${label}`, () => (
    throws(() => assertContributions(carGoal({ contributions })), pattern)));
}

// Store và bản lưu

function setup({ storage = createFakeStorage(), raw } = {}) {
  if (raw) storage.data.set(KEY, raw);
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(), goalTemplate: createCarGoalTemplate(), getStorage: () => storage,
    createId: () => `id-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
function commitGoal(store) {
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  return store.commitGoal();
}
function buy(store, priceText) {
  store.startNewTrial({ name: 'Bàn phím', priceText });
  const result = store.requestCommit();
  return result.status === 'needs_confirmation' ? store.confirmCommit(result.confirmation) : result;
}
const progressOf = (store) => store.getState().goal.progress;
const numbers = (progress) => [progress.saved, progress.remaining, at(progress, 8).total, progress.reachedPeriod];

test('ghi nhận: ca nghiệm thu qua store, xác nhận lặp chỉ ghi một lần, mở lại vẫn đúng, số dư không đổi', () => {
  const { store, storage, open } = setup();
  commitGoal(store);
  deepEqual(numbers(progressOf(store)), [6_000_000, 24_000_000, 30_000_000, 8]);
  equal(buy(store, '800.000').status, 'committed');
  // Khoản mua chỉ đổi phần dự kiến.
  deepEqual(numbers(progressOf(store)), [6_000_000, 24_000_000, 29_200_000, 9]);
  equal(progressOf(store).current.expected, 2_200_000);

  const { request } = store.startContribution();
  const writes = storage.writes;
  const preview = store.checkContribution(request, '2.200.000');
  deepEqual([preview.status, ...numbers(preview.progress)], ['valid', 8_200_000, 21_800_000, 29_200_000, 9]);
  equal(storage.writes, writes);
  deepEqual(progressOf(store).saved, 6_000_000);

  const first = store.recordContribution(request, '2.200.000');
  deepEqual([first.status, first.persisted, first.amount], ['committed', true, 2_200_000]);
  equal(store.recordContribution(request, '2.200.000').status, 'already_recorded');
  equal(store.recordContribution(request, '3.000.000').status, 'already_recorded');
  equal(storage.writes, writes + 1);

  for (const state of [store.getState(), open().getState()]) {
    deepEqual(numbers(state.goal.progress), [8_200_000, 21_800_000, 29_200_000, 9]);
    deepEqual(state.plan.goal.contributions, [{ id: request.id, amount: 2_200_000, date: START }]);
    deepEqual([state.plan.balance, state.plan.transactions.length, state.budget.expected], [4_000_000, 0, 3_800_000]);
  }
  equal(JSON.parse(storage.data.get(KEY)).schemaVersion, 6);
});

test('ghi nhận: xem trước rồi bỏ (Hủy) không ghi gì', () => {
  const { store, storage } = setup();
  commitGoal(store);
  const before = store.getState();
  const writes = storage.writes;
  const { request } = store.startContribution();
  store.checkContribution(request, '2.200.000');
  deepEqual(store.getState(), before);
  equal(storage.writes, writes);
});

for (const [text, error] of [['', 'empty'], ['0', 'zero'], ['abc', 'format'], ['-1', 'format'],
  ['1.000.000.001', 'too_large']]) {
  test(`ghi nhận: số tiền "${text}" bị từ chối (${error}), không ghi`, () => {
    const { store, storage } = setup();
    commitGoal(store);
    const writes = storage.writes;
    const { request } = store.startContribution();
    deepEqual(store.checkContribution(request, text), { status: 'invalid_amount', error });
    deepEqual(store.recordContribution(request, text), { status: 'invalid_amount', error });
    equal(storage.writes, writes);
  });
}

test('ghi nhận: chưa có lộ trình, đang có nháp, kế hoạch đã đổi hoặc đã đủ tiền thì không ghi', () => {
  const { store } = setup();
  equal(store.startContribution().status, 'no_goal');
  commitGoal(store);
  const { request } = store.startContribution();
  store.startNewTrial({ priceText: '100.000' });
  equal(store.startContribution().status, 'draft_in_progress');
  equal(store.recordContribution(request, '1.000.000').status, 'draft_in_progress');
  store.cancelTrial();
  buy(store, '100.000');
  equal(store.recordContribution(request, '1.000.000').status, 'plan_changed');
  const fresh = store.startContribution().request;
  equal(store.recordContribution(fresh, '24.000.000').status, 'committed');
  equal(progressOf(store).remaining, 0);
  equal(store.startContribution().status, 'goal_reached');
});

test('ghi nhận: chốt lại lộ trình giữ nguyên tiền thực góp và ngày bắt đầu, không ghi thêm', () => {
  const { store, open } = setup();
  commitGoal(store);
  buy(store, '800.000');
  store.recordContribution(store.startContribution().request, '2.200.000');
  const before = store.getState().plan.goal;
  equal(commitGoal(store).status, 'committed');
  const after = store.getState().plan.goal;
  deepEqual([after.contributions, after.startDate, after.saved], [before.contributions, before.startDate, 6_000_000]);
  deepEqual(numbers(progressOf(store)), [8_200_000, 21_800_000, 29_200_000, 9]);
  // Đổi phương án chậm hơn: chỉ phần dự kiến đổi, số đã dành thực tế giữ nguyên.
  store.startGoalDraft();
  store.selectGoalOption('keep');
  store.commitGoal();
  deepEqual([progressOf(store).saved, progressOf(store).perPeriod], [8_200_000, 2_000_000]);
  deepEqual(open().getState().plan.goal.contributions, before.contributions);
});

test('ghi nhận: thử khoản chi sau khi đã ghi tháng 1 không đổi mốc, không tăng tiền thực góp', () => {
  const { store } = setup();
  commitGoal(store);
  buy(store, '800.000');
  store.recordContribution(store.startContribution().request, '2.200.000');
  store.startNewTrial({ priceText: '500.000' });
  const { before, after } = store.getState().trial.goalImpact;
  deepEqual([after.current.recorded, after.reachedPeriod, after.saved], [2_200_000, 9, 8_200_000]);
  // Khoản thử cộng vào khoản mua của tháng 1, nhưng tháng 1 dùng số thực góp nên số dành và lũy kế không đổi.
  deepEqual([before.current.purchases, after.current.purchases], [800_000, 1_300_000]);
  const amounts = ({ periods }) => periods.map(({ kind, amount, total }) => [kind, amount, total]);
  deepEqual(amounts(after), amounts(before));
  store.cancelTrial();
  equal(store.getState().plan.goal.contributions.length, 1);
});

test('ghi nhận: thử khoản chi trước khi ghi cho thấy mốc lùi, nhưng chưa đổi gì khi chưa chốt', () => {
  const { store, storage } = setup();
  commitGoal(store);
  const writes = storage.writes;
  store.startNewTrial({ priceText: '800.000' });
  const { before, after } = store.getState().trial.goalImpact;
  deepEqual([before.reachedPeriod, after.reachedPeriod, after.current.expected, after.saved], [8, 9, 2_200_000, 6_000_000]);
  store.cancelTrial();
  deepEqual([progressOf(store).reachedPeriod, storage.writes], [8, writes]);
});

test('ghi nhận: chốt lại lộ trình bắt đầu từ trước vẫn giữ ngày bắt đầu, nên tháng của các lần ghi không đổi', () => {
  const contributions = [{ id: 'c1', amount: 3_000_000, date: '2026-12-05' }];
  const plan = { ...createStudentPlan(), revision: 1, goal: carGoal({ startDate: '2026-11-01', contributions }) };
  const draft = startGoal(plan, createCarGoalTemplate());
  const next = applyGoal(plan, { ...draft, optionId: 'cut-all' });
  deepEqual([next.goal.startDate, next.goal.contributions], ['2026-11-01', contributions]);
  equal(trackGoal(next.goal, { asOf: plan.asOf }).contributions[0].period, 2);
});

// Bản lưu cũ

test('bản lưu 6 có lần ghi nhận sai là hỏng: không đọc, giữ bản sao', () => {
  const source = setup();
  commitGoal(source.store);
  source.store.recordContribution(source.store.startContribution().request, '1.000.000');
  const data = JSON.parse(source.storage.data.get(KEY));
  data.plan.goal.contributions[0].amount = 0;
  const raw = JSON.stringify(data);
  const { store, storage } = setup({ raw });
  equal(store.getState().notice, 'corrupt_data');
  equal(storage.data.get(`${KEY}:corrupt:1`), raw);
});

test('bản lưu 4 và 5 có lộ trình: mở được, giữ đúng mục tiêu cũ, chưa có lần ghi nhận', () => {
  const source = setup();
  commitGoal(source.store);
  const v4 = source.storage.data.get(KEY);
  equal(JSON.parse(v4).schemaVersion, 4);
  const v5 = JSON.stringify({ ...JSON.parse(v4), schemaVersion: 5 });
  for (const raw of [v4, v5]) {
    const { store, storage } = setup({ raw });
    const { plan, goal } = store.getState();
    deepEqual(plan.goal, JSON.parse(raw).plan.goal);
    deepEqual([goal.progress.saved, goal.progress.contributed, goal.progress.reachedPeriod], [6_000_000, 0, 8]);
    equal(storage.writes, 0);
    // Lưu lại khi chưa ghi nhận vẫn dùng bản cũ, để app cũ còn mở được.
    buy(store, '100.000');
    equal(JSON.parse(storage.data.get(KEY)).schemaVersion, 4);
    store.recordContribution(store.startContribution().request, '1.000.000');
    equal(JSON.parse(storage.data.get(KEY)).schemaVersion, 6);
  }
});

test('bản lưu 5 có lần ghi nhận là hỏng: không đọc, giữ bản sao', () => {
  const source = setup();
  commitGoal(source.store);
  source.store.recordContribution(source.store.startContribution().request, '1.000.000');
  const raw = JSON.stringify({ ...JSON.parse(source.storage.data.get(KEY)), schemaVersion: 5 });
  const { store, storage } = setup({ raw });
  equal(store.getState().notice, 'corrupt_data');
  equal(storage.data.get(`${KEY}:corrupt:1`), raw);
});

// Giao diện

async function contribute(app, text, { clicks = 1 } = {}) {
  await app.click('contribute');
  await app.fill('contribution-amount', text);
  const button = app.$('[data-action="contribution-accept"]');
  for (let n = 1; n <= clicks; n += 1) button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: n }));
  await tick();
}
async function setupGoal(app) {
  await app.commitGoal('cut-all');
  await app.go('overview');
  await app.commit('800.000');
  await app.go('goal');
}

uiTest('ghi nhận: trang Mục tiêu cho thấy khoản mua làm mốc sang tháng 9, ghi 2.200.000 đ một lần, mở lại vẫn đúng', async (app) => {
  await setupGoal(app);
  has(app.main('goal-reach'), 'tháng 9, muộn 1 tháng so với khi tháng nào cũng dành đủ 3.000.000 đ/tháng (tháng 8)');
  has(app.main('goal-current'), 'Tháng 1: dự kiến dành 2.200.000 đ (3.000.000 đ trừ khoản mua 800.000 đ');
  equal(app.main('goal-saved'), '6.000.000 đ');

  await app.click('contribute');
  equal(app.dialog('contribution').open, true);
  equal(app.$('[data-action="contribution-accept"]').disabled, true);
  await app.fill('contribution-amount', '2.200.000');
  has(app.$('[data-part="contribution-preview"]').textContent,
    'Sau khi ghi: đã dành 8.200.000 đ, còn thiếu 21.800.000 đ. Dự kiến đủ tiền ở tháng 9');
  has(app.$('[data-part="contribution-balance"]').textContent, '4.000.000 đ, không đổi');
  const writes = app.storage.writes;
  const button = app.$('[data-action="contribution-accept"]');
  for (const detail of [1, 2]) button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  button.click();
  await tick();
  equal(app.dialog('contribution').open, false);
  equal(app.storage.writes, writes + 1);

  for (let round = 0; round < 2; round += 1) {
    equal(app.main('goal-saved'), '8.200.000 đ');
    equal(app.main('goal-contributed'), '2.200.000 đ');
    equal(app.main('goal-remaining'), '21.800.000 đ');
    has(app.main('goal-milestones'), 'Tháng 8: 29.200.000 đ (dự kiến)');
    has(app.main('goal-milestones'), 'Tháng 9: 30.000.000 đ, đủ tiền (dự kiến)');
    equal(app.$('main [data-part="goal-contributions"]').children.length, 1);
    equal(app.state().plan.balance, 4_000_000);
    equal(app.state().plan.transactions.length, 0);
    app.reopen();
    await app.go('goal');
  }
});

uiTest('ghi nhận: Hủy và Escape giữ dữ liệu cũ', async (app) => {
  await setupGoal(app);
  const before = JSON.stringify(app.state().plan);
  const writes = app.storage.writes;
  await app.click('contribute');
  await app.fill('contribution-amount', '2.200.000');
  await app.click('contribution-cancel');
  await app.click('contribute');
  await app.fill('contribution-amount', '2.200.000');
  app.dialog('contribution').dispatchEvent(new Event('cancel'));
  app.dialog('contribution').close();
  await tick();
  equal(app.dialog('contribution').open, false);
  equal(JSON.stringify(app.state().plan), before);
  equal(app.storage.writes, writes);
  equal(app.main('goal-saved'), '6.000.000 đ');
});

uiTest('ghi nhận: bảng thử khoản chi nêu ảnh hưởng lên mục tiêu', async (app) => {
  await app.commitGoal('cut-all');
  await app.go('overview');
  await app.click('try');
  await app.type('800.000');
  has(app.$('[data-part="goal-impact"]').textContent,
    'Mục tiêu Mua xe: tháng 1 dự kiến dành 2.200.000 đ thay vì 3.000.000 đ, mốc đủ tiền chuyển từ tháng 8 sang tháng 9.');
  await app.click('cancel');
  await app.go('goal');
  await contribute(app, '3.000.000', { clicks: 2 });
  equal(app.main('goal-saved'), '9.000.000 đ');
  await app.go('overview');
  await app.click('try');
  await app.type('800.000');
  has(app.$('[data-part="goal-impact"]').textContent, 'tháng 1 đã ghi nhận 3.000.000 đ tiền đã dành, nên khoản này không đổi mốc dự kiến (tháng 8)');
});

// So sánh khi chốt lại lộ trình: mỗi phương án tính từ các lần ghi nhận và ngày bắt đầu hiện tại

const routeOf = (goal, purchases = []) => trackRoute(goal, { asOf: START, purchases });
const optionRow = (result, id) => {
  const option = result.options.find((item) => item.id === id);
  return ['periods', 'status', 'latePeriods', 'lastAmount', 'shortAtDeadline', 'shortPerPeriod'].map((key) => option[key]);
};

for (const [label, change] of [
  ['hạn 8 tháng', {}],
  ['chưa đặt hạn', { deadline: null }],
  ['hạn 12 tháng', { deadline: 12 }],
  ['đã đủ tiền khi lập', { saved: 30_000_000 }],
  ['mức dành 0 đ', { cashflow: { ...createCarGoalTemplate().cashflow, income: 9_000_000 } }],
]) {
  test(`so sánh lộ trình: chưa có lần ghi và khoản mua thêm thì trùng calculateGoal (${label})`, () => {
    const goal = { ...carGoal(), ...change };
    const { result } = routeOf(goal);
    const base = calculateGoal(goal);
    deepEqual(result.options, base.options);
    deepEqual([result.saved, result.remaining, result.required, result.extraNeeded, result.currentPerPeriod],
      [base.saved, base.remaining, base.required, base.extraNeeded, base.currentPerPeriod]);
  });
}

test('so sánh lộ trình: đã ghi 2.200.000 đ tháng 1: giảm tổng 9 tháng, giảm ăn ngoài 11, giữ mức chi 12', () => {
  const contributions = [{ id: 'c1', amount: 2_200_000, date: START }];
  for (const purchases of [[], purchase800]) {
    const { result, progress, basis } = routeOf(carGoal({ contributions }), purchases);
    deepEqual([result.saved, result.remaining, result.contributed, result.monthsLeft, result.required, result.extraNeeded],
      [8_200_000, 21_800_000, 2_200_000, 7, 3_114_286, 1_114_286]);
    deepEqual(optionRow(result, 'cut-all'), [9, 'late', 1, 800_000, 800_000, 114_286]);
    deepEqual(optionRow(result, 'cut-dining'), [11, 'late', 3, 200_000, 5_000_000, 714_286]);
    deepEqual(optionRow(result, 'keep'), [12, 'late', 4, 1_800_000, 7_800_000, 1_114_286]);
    // Mỗi phương án dùng chung tháng 1 thực tế, rồi mức của chính nó.
    deepEqual(Object.values(progress).map((p) => [at(p, 1).kind, at(p, 1).amount, at(p, 2).amount]),
      [['actual', 2_200_000, 2_000_000], ['actual', 2_200_000, 2_400_000], ['actual', 2_200_000, 3_000_000]]);
    deepEqual([basis.startDate, basis.contributed, basis.saved, basis.fixedPeriods], [START, 2_200_000, 8_200_000, 1]);
  }
});

test('so sánh lộ trình: chưa ghi, có khoản mua 800.000 đ tháng 1: giảm tổng 9 tháng, cần 3.100.000 đ/tháng', () => {
  const { result } = routeOf(carGoal(), purchase800);
  deepEqual([result.saved, result.remaining, result.monthsLeft, result.required], [6_000_000, 24_000_000, 8, 3_100_000]);
  deepEqual(optionRow(result, 'cut-all'), [9, 'late', 1, 800_000, 800_000, 100_000]);
  deepEqual(optionRow(result, 'keep').slice(0, 2), [13, 'late']);
  deepEqual(optionRow(result, 'cut-dining').slice(0, 2), [11, 'late']);
});

test('so sánh lộ trình: các lần ghi đã đủ tiền thì mọi phương án là đã đủ, không chốt lại được', () => {
  const { result } = routeOf(carGoal({ contributions: [{ id: 'c', amount: 24_000_000, date: START }] }));
  deepEqual(result.options.map(({ status }) => status), ['reached', 'reached', 'reached']);
  equal(result.remaining, 0);
});

function contributedStore() {
  const ctx = setup();
  commitGoal(ctx.store);
  buy(ctx.store, '800.000');
  ctx.store.recordContribution(ctx.store.startContribution().request, '2.200.000');
  return ctx;
}

test('chốt lại lộ trình: biểu mẫu so sánh từ các lần ghi; phương án đang dùng vẫn đạt tháng 9', () => {
  const { store, storage, open } = contributedStore();
  const before = structuredClone(store.getState().plan.goal);
  const writes = storage.writes;
  store.startGoalDraft();
  const { evaluation } = store.getState().goalDraft;
  deepEqual(evaluation.result.options.map(({ id, periods }) => [id, periods]),
    [['keep', 12], ['cut-dining', 11], ['cut-all', 9]]);
  deepEqual([evaluation.result.saved, evaluation.result.remaining], [8_200_000, 21_800_000]);
  equal(store.selectGoalOption('cut-all').status, 'selected');
  deepEqual(store.getState().goalDraft.evaluation.milestones.map(({ period, kind, amount }) => [period, kind, amount]),
    [[1, 'actual', 8_200_000], [8, 'expected', 29_200_000], [9, 'expected', 30_000_000]]);
  // Gửi tiết kiệm cũng tính từ bây giờ: đã dành thực tế, 7 tháng còn lại đến hạn.
  const { comparison } = store.compareSavings('cut-all', '6');
  deepEqual([comparison.saved, comparison.deadline, comparison.contribution], [8_200_000, 7, 3_000_000]);
  // Xem trước rồi hủy: không ghi gì.
  store.cancelGoal();
  deepEqual([store.getState().plan.goal, storage.writes], [before, writes]);
  // Chốt lại: không tạo lần ghi mới, vẫn 8.200.000 đ, đạt tháng 9.
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  equal(store.commitGoal().status, 'committed');
  for (const state of [store.getState(), open().getState()]) {
    deepEqual(state.plan.goal.contributions, before.contributions);
    deepEqual([state.goal.progress.saved, state.goal.progress.reachedPeriod], [8_200_000, 9]);
  }
});

test('chốt lại lộ trình: đã đủ tiền nhờ các lần ghi thì không chọn được phương án', () => {
  const { store } = setup();
  commitGoal(store);
  store.recordContribution(store.startContribution().request, '24.000.000');
  store.startGoalDraft();
  equal(store.selectGoalOption('cut-all').status, 'option_unavailable');
  equal(store.getState().goalDraft.evaluation.result.remaining, 0);
});

uiTest('chốt lại lộ trình: biểu mẫu, so sánh, xem trước dùng số thực tế; hủy hay chốt lại không tạo lần ghi mới', async (app) => {
  await setupGoal(app);
  await contribute(app, '2.200.000');
  const contributions = JSON.stringify(app.state().plan.goal.contributions);
  const writes = app.storage.writes;

  await app.click('goal');
  const summary = app.$('[data-part="goal-summary"]').textContent;
  for (const part of ['Đã dành thực tế 8.200.000 đ (6.000.000 đ khi lập lộ trình, 2.200.000 đ đã ghi nhận)',
    'Còn cần tích lũy 21.800.000 đ', 'Để đủ trong hạn 8 tháng, 7 tháng còn lại cần dành 3.114.286 đ/tháng']) has(summary, part);
  await app.click('simulate');
  has(app.$('dialog[open] [data-part="goal-basis"]').textContent, 'Đã dành thực tế 8.200.000 đ');
  const cutAll = app.$('[data-option="cut-all"]').textContent;
  for (const part of ['Đủ tiền sau 9 tháng · Muộn 1 tháng', 'Đến hạn 8 tháng còn thiếu 800.000 đ', 'Xem kế hoạch 9 tháng']) {
    has(cutAll, part);
  }
  await app.select('cut-all');
  const preview = app.$('[data-part="goal-preview-milestones"]').textContent;
  for (const part of ['Tháng 1: 8.200.000 đ (thực tế)', 'Tháng 8: 29.200.000 đ (dự kiến)', 'Tháng 9: 30.000.000 đ, đủ tiền']) {
    has(preview, part);
  }
  // Quay lại, rồi hủy biểu mẫu: không ghi gì.
  await app.click('goal-preview-back');
  await app.click('goal-back');
  await app.click('goal-cancel');
  equal(app.storage.writes, writes);
  equal(app.main('goal-saved'), '8.200.000 đ');

  // Chốt lại: một lần lưu lộ trình, các lần ghi giữ nguyên.
  await app.commitGoal('cut-all');
  equal(app.storage.writes, writes + 1);
  equal(JSON.stringify(app.state().plan.goal.contributions), contributions);
  equal(app.main('goal-saved'), '8.200.000 đ');
  has(app.main('goal-reach'), 'Dự kiến đủ tiền ở tháng 9');
});
