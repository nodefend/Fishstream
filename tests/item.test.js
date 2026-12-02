import { createStore } from '../src/app/store.js';
import { MAX_NAME_LENGTH, parseName } from '../src/core/name.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { dismissItem, restoreItem, setName, startEditItem } from '../src/simulation/draft.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const KEY = 'fishstream:v1:demo-student:2026-12-22';

function setup(storage = createFakeStorage()) {
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `item-${nextId += 1}`,
  });
  return { storage, open, store: open() };
}
function add(store, priceText, name) {
  store.startNewTrial({ name, priceText });
  const result = store.requestCommit();
  return result.status === 'needs_confirmation' ? store.confirmCommit(result.confirmation) : result;
}
/** Ba khoản như ảnh người dùng gửi. */
function setupThree() {
  const all = setup();
  add(all.store, '600.000', 'Khoản muốn mua');
  add(all.store, '400.000', 'Khoản muốn mua 2');
  add(all.store, '2.000', 'Khoản muốn mua 3');
  return all;
}
const visible = (store) => store.getState().plan.plannedItems.filter(({ status }) => status !== 'dismissed');
const names = (store) => visible(store).map(({ name }) => name);
const expectedOf = (store) => store.getState().budget.expected;

// Hàm thuần

test('bỏ và khôi phục khoản: hàm thuần, giữ vị trí và mọi trường khác', () => {
  const plan = deepFreeze(createStudentPlan());
  const dismissed = deepFreeze(dismissItem(plan, 'rent'));
  equal(dismissed.plannedItems[0].status, 'dismissed');
  deepEqual(dismissed.plannedItems[1], plan.plannedItems[1]);
  deepEqual(restoreItem(dismissed, 'rent', 'confirmed'), plan);
});

test('bỏ và khôi phục khoản: từ chối khoản lạ hoặc sai trạng thái', () => {
  const plan = createStudentPlan();
  throws(() => dismissItem(plan, 'unknown'), /để bỏ/);
  throws(() => dismissItem(dismissItem(plan, 'rent'), 'rent'), /để bỏ/);
  throws(() => restoreItem(plan, 'rent', 'confirmed'), /để khôi phục/);
  throws(() => restoreItem(plan, 'unknown', 'confirmed'), /để khôi phục/);
});

test('đổi tên nháp không đổi giá và không sửa nháp cũ', () => {
  const draft = deepFreeze(startEditItem(createStudentPlan(), 'rent'));
  const renamed = setName(draft, 'Phòng');
  deepEqual(renamed.item, { ...draft.item, name: 'Phòng' });
  equal(renamed.version, draft.version + 1);
});

test('đọc tên: bỏ khoảng trắng đầu cuối, giới hạn 60 ký tự', () => {
  deepEqual(parseName('  Tai nghe '), { ok: true, value: 'Tai nghe' });
  deepEqual(parseName('x'.repeat(MAX_NAME_LENGTH)), { ok: true, value: 'x'.repeat(60) });
  deepEqual(parseName('x'.repeat(61)), { ok: false, error: 'too_large' });
  for (const text of ['', '   ', '\t\n']) deepEqual(parseName(text), { ok: false, error: 'empty' });
});

// Xóa

test('xóa: dự kiến giảm, số dư giữ nguyên, lưu một lần', () => {
  const { store, storage } = setupThree();
  equal(expectedOf(store), 4_002_000);
  const writes = storage.writes;
  deepEqual(store.removeItem('item-2'), {
    status: 'committed', itemId: 'item-2', name: 'Khoản muốn mua 2', persisted: true,
  });
  equal(expectedOf(store), 3_602_000);
  equal(visible(store).length, 4);
  equal(store.getState().plan.balance, 4_000_000);
  equal(storage.writes, writes + 1);
  deepEqual(store.getState().removed, { itemId: 'item-2', name: 'Khoản muốn mua 2' });
});

test('hoàn tác: trả đúng khoản, giá, tên, vị trí và trạng thái', () => {
  const { store } = setupThree();
  const before = store.getState();
  store.removeItem('item-2');
  equal(store.undoRemove().status, 'committed');
  const after = store.getState();
  deepEqual(after.plan.plannedItems, before.plan.plannedItems);
  deepEqual(after.budget, before.budget);
  equal(after.removed, null);
  deepEqual(store.undoRemove(), { status: 'nothing_to_undo' });
});

test('hoàn tác khi kế hoạch thiếu tiền không hỏi lại cảnh báo', () => {
  const { store } = setup();
  add(store, '1.200.000');
  store.removeItem('item-1');
  equal(store.getState().budget.status, 'ok');
  equal(store.undoRemove().status, 'committed');
  equal(store.getState().budget.status, 'short_cost');
});

test('hoàn tác giữ trạng thái cũ, kể cả khi là pending', () => {
  const { storage, store, open } = setupThree();
  const data = JSON.parse(storage.data.get(KEY));
  data.plan.plannedItems[3].status = 'pending';
  storage.data.set(KEY, JSON.stringify(data));
  const reopened = open();
  reopened.removeItem('item-2');
  reopened.undoRemove();
  equal(reopened.getState().plan.plannedItems[3].status, 'pending');
  equal(store.getState().plan.plannedItems[3].status, 'confirmed');
});

test('tải lại sau khi xóa: khoản vẫn mất, không còn hoàn tác', () => {
  const { store, open } = setupThree();
  store.removeItem('item-2');
  const reopened = open();
  deepEqual(names(reopened), ['Tiền trọ', 'Tiền ăn và sinh hoạt', 'Khoản muốn mua', 'Khoản muốn mua 3']);
  equal(reopened.getState().removed, null);
  equal(reopened.undoRemove().status, 'nothing_to_undo');
});

test('tải lại sau khi hoàn tác: khoản còn', () => {
  const { store, open } = setupThree();
  store.removeItem('item-2');
  store.undoRemove();
  equal(expectedOf(open()), 4_002_000);
});

test('xóa liên tiếp: hoàn tác áp dụng cho khoản vừa xóa', () => {
  const { store } = setupThree();
  store.removeItem('item-1');
  store.removeItem('item-3');
  store.undoRemove();
  deepEqual(names(store).slice(2), ['Khoản muốn mua 2', 'Khoản muốn mua 3']);
  equal(store.undoRemove().status, 'nothing_to_undo');
});

for (const [label, act] of [
  ['thử khoản mới', (store) => { store.startNewTrial(); store.cancelTrial(); }],
  ['sửa khoản khác', (store) => { store.startEditTrial('item-1'); store.cancelTrial(); }],
  ['mở mục tiêu', (store) => { store.startGoalDraft(); store.cancelGoal(); }],
  ['lưu thiết lập', (store) => store.saveSettings({ balanceText: '5.000.000', reserveText: '0' })],
  ['tải bản mới', (store) => store.reload()],
]) {
  test(`${label} làm hoàn tác hết hiệu lực`, () => {
    const { store } = setupThree();
    store.removeItem('item-2');
    act(store);
    equal(store.getState().removed, null);
    equal(store.undoRemove().status, 'nothing_to_undo');
    equal(visible(store).length, 4);
  });
}

test('không xóa khoản của hồ sơ, khoản lạ, khoản đã xóa', () => {
  const { store, storage } = setupThree();
  const writes = storage.writes;
  deepEqual(store.removeItem('rent'), { status: 'item_protected' });
  deepEqual(store.removeItem('living'), { status: 'item_protected' });
  deepEqual(store.removeItem('unknown'), { status: 'item_unavailable' });
  equal(storage.writes, writes);
  store.removeItem('item-1');
  deepEqual(store.removeItem('item-1'), { status: 'item_unavailable' });
  equal(store.startEditTrial('item-1').status, 'item_unavailable');
});

test('đang có nháp thì không xóa được', () => {
  const { store } = setupThree();
  store.startNewTrial({ priceText: '1' });
  equal(store.removeItem('item-1').status, 'draft_in_progress');
  store.cancelTrial();
  store.startGoalDraft();
  equal(store.removeItem('item-1').status, 'draft_in_progress');
});

test('xóa và hoàn tác không đổi lộ trình, số dư, dự phòng, số đã dành', () => {
  const { store } = setupThree();
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  store.commitGoal();
  const before = store.getState();
  const route = ({ result, selected, milestones }) => ({ result, selected, milestones });
  for (const act of [() => store.removeItem('item-1'), () => store.undoRemove()]) {
    act();
    const { plan, goal } = store.getState();
    // Lộ trình đã chốt và số đã dành thực tế không đổi. Từ mục 3.3, khoản mua chỉ đổi phần dự kiến của kỳ đó.
    deepEqual(route(goal), route(before.goal));
    equal(goal.progress.saved, before.goal.progress.saved);
    deepEqual(plan.goal, before.plan.goal);
    deepEqual([plan.balance, plan.reserve], [4_000_000, 300_000]);
  }
  // Hoàn tác trả lại đúng khoản mua, nên phần dự kiến cũng về như trước.
  deepEqual(store.getState().goal, before.goal);
});

test('xóa hết khoản thêm: trở lại số của kế hoạch gốc', () => {
  const { store } = setupThree();
  for (const id of ['item-1', 'item-2', 'item-3']) store.removeItem(id);
  equal(store.getState().budget.perDay, 70_000);
  equal(expectedOf(store), 3_000_000);
});

test('tab khác đã lưu: không xóa, báo xung đột, bỏ hoàn tác', () => {
  const { store, open } = setupThree();
  add(open(), '1.000', 'Khoản tab khác');
  deepEqual(store.removeItem('item-1'), { status: 'conflict' });
  equal(store.getState().notice, 'changed_elsewhere');
  equal(store.getState().removed, null);
  equal(visible(store).length, 5);
  store.reload();
  equal(visible(store).length, 6);
});

test('tab khác lưu sau khi xóa: hoàn tác không ghi đè', () => {
  const { store, storage, open } = setupThree();
  store.removeItem('item-1');
  add(open(), '1.000', 'Khoản tab khác');
  const raw = storage.data.get(KEY);
  equal(store.undoRemove().status, 'conflict');
  equal(storage.data.get(KEY), raw);
  equal(store.getState().removed, null);
  equal(store.undoRemove().status, 'nothing_to_undo');
});

test('không lưu được: xóa và hoàn tác trong phiên, báo persisted false', () => {
  const { store, storage, open } = setupThree();
  storage.failWrite = true;
  equal(store.removeItem('item-1').persisted, false);
  equal(store.getState().source, 'session');
  equal(visible(open()).length, 5);
  equal(store.undoRemove().persisted, false);
  equal(visible(store).length, 5);
});

// Đặt tên

test('thêm khoản với tên tự nhập, mở lại vẫn còn', () => {
  const { store, open } = setup();
  store.startNewTrial({ name: 'Khoản muốn mua', priceText: '100.000' });
  equal(store.changeName('  Tai nghe ').status, 'changed');
  equal(store.requestCommit().status, 'committed');
  deepEqual(names(open()).slice(2), ['Tai nghe']);
});

for (const blank of ['', '   ', '\t\n']) {
  test(`khoản mới, tên trống ${JSON.stringify(blank)}: dùng tên tự động và chốt được`, () => {
    const { store, open } = setup();
    store.startNewTrial({ name: 'Khoản muốn mua 2', priceText: '100.000' });
    store.changeName('Tai nghe');
    equal(store.changeName(blank).status, 'changed');
    const { trial } = store.getState();
    deepEqual([trial.nameError, trial.draft.item.name, trial.autoName], [null, 'Khoản muốn mua 2', 'Khoản muốn mua 2']);
    equal(store.requestCommit().status, 'committed');
    deepEqual(names(open()).slice(2), ['Khoản muốn mua 2']);
  });

  test(`sửa khoản đã chốt, tên trống ${JSON.stringify(blank)}: vẫn báo lỗi, không lưu`, () => {
    const { store, storage } = setupThree();
    const writes = storage.writes;
    store.startEditTrial('item-1');
    equal(store.changeName(blank).status, 'invalid_name');
    deepEqual([store.getState().trial.nameError, store.getState().trial.autoName], ['empty', null]);
    equal(store.requestCommit().status, 'invalid_name');
    equal(storage.writes, writes);
  });
}

test('khoản mới: tên quá dài rồi để trống thì hết lỗi và dùng tên tự động', () => {
  const { store } = setup();
  store.startNewTrial({ name: 'Khoản muốn mua 3', priceText: '100.000' });
  equal(store.changeName('x'.repeat(61)).status, 'invalid_name');
  equal(store.changeName(' ').status, 'changed');
  equal(store.requestCommit().status, 'committed');
  deepEqual(names(store).slice(2), ['Khoản muốn mua 3']);
});

test('khoản mới tên trống mà thiếu tiền: vẫn phải xác nhận, hủy thì không lưu', () => {
  const { store, storage } = setup();
  store.startNewTrial({ priceText: '800.000' });
  store.changeName('  ');
  equal(store.requestCommit().status, 'needs_confirmation');
  store.rejectCommit();
  store.cancelTrial();
  equal(storage.writes, 0);
});

test('để trống tên sau khi cảnh báo hiện: cảnh báo cũ hết hiệu lực', () => {
  const { store, storage } = setup();
  store.startNewTrial({ priceText: '800.000' });
  const { confirmation } = store.requestCommit();
  store.changeName('');
  equal(store.confirmCommit(confirmation).status, 'no_confirmation');
  equal(storage.writes, 0);
});

test('tên tự động của lần thử trước không dùng khi sửa khoản', () => {
  const { store } = setupThree();
  store.startNewTrial({ name: 'Khoản muốn mua 4', priceText: '1' });
  store.cancelTrial();
  store.startEditTrial('item-1');
  equal(store.changeName('').status, 'invalid_name');
});

test('tên sai: khóa chốt nhưng giữ kết quả tính; sửa lại thì chốt được', () => {
  const { store, storage } = setup();
  store.startNewTrial({ priceText: '100.000' });
  for (const text of ['x'.repeat(61), `  ${'y'.repeat(61)} `]) {
    equal(store.changeName(text).status, 'invalid_name');
    equal(store.getState().trial.nameError, 'too_large');
    equal(store.getState().trial.evaluation.trial.expected, 3_100_000);
    equal(store.requestCommit().status, 'invalid_name');
  }
  equal(storage.writes, 0);
  store.changeName('x'.repeat(60));
  equal(store.getState().trial.nameError, null);
  equal(store.requestCommit().status, 'committed');
});

test('mở thử với tên trống thì dùng tên mặc định, tên quá dài thì báo lỗi', () => {
  const { store } = setup();
  store.startNewTrial({ name: ' ', priceText: '100.000' });
  equal(store.getState().trial.draft.item.name, 'Khoản muốn mua');
  equal(store.requestCommit().status, 'committed');
  store.startNewTrial({ name: 'x'.repeat(61), priceText: '100.000' });
  equal(store.getState().trial.nameError, 'too_large');
  equal(store.requestCommit().status, 'invalid_name');
});

test('lỗi tên không còn ở lần thử sau', () => {
  const { store } = setupThree();
  store.startNewTrial({ priceText: '1' });
  store.changeName('x'.repeat(61));
  store.cancelTrial();
  store.startEditTrial('item-1');
  equal(store.getState().trial.nameError, null);
});

test('không có nháp thì không đổi tên được', () => {
  equal(setup().store.changeName('A').status, 'no_draft');
});

test('đổi tên khoản đã chốt: cùng khoản, cùng giá, cùng vị trí', () => {
  const { store, open } = setupThree();
  const before = store.getState().plan.plannedItems;
  store.startEditTrial('item-2');
  store.changeName('Giày');
  equal(store.requestCommit().status, 'committed');
  deepEqual(open().getState().plan.plannedItems, before.map((item) => (
    item.id === 'item-2' ? { ...item, name: 'Giày' } : item
  )));
  equal(expectedOf(store), 4_002_000);
});

for (const price of ['800.000', '1.200.000']) {
  test(`chỉ đổi tên khi đang thiếu tiền (${price}): lưu ngay, không cảnh báo`, () => {
    const { store } = setup();
    add(store, price);
    store.startEditTrial('item-1');
    store.changeName('Tai nghe');
    equal(store.requestCommit().status, 'committed');
    deepEqual(names(store).slice(2), ['Tai nghe']);
  });

  test(`đổi giá khi đang thiếu tiền (${price}): vẫn cảnh báo, kể cả giảm giá`, () => {
    const { store, storage } = setup();
    add(store, price);
    store.startEditTrial('item-1');
    store.changeName('Tai nghe');
    store.changePrice('790.000');
    equal(store.requestCommit().status, 'needs_confirmation');
    equal(storage.writes, 1);
  });
}

test('khoản mới bằng giá khoản cũ vẫn phải xác nhận', () => {
  const { store } = setup();
  add(store, '800.000');
  store.startNewTrial({ priceText: '800.000' });
  equal(store.requestCommit().status, 'needs_confirmation');
});

test('đổi tên sau khi cảnh báo hiện: cảnh báo cũ hết hiệu lực', () => {
  const { store, storage } = setup();
  store.startNewTrial({ priceText: '800.000' });
  const { confirmation } = store.requestCommit();
  store.changeName('Tai nghe');
  equal(store.confirmCommit(confirmation).status, 'no_confirmation');
  equal(storage.writes, 0);
});

test('đổi cả tên và giá trong một lần sửa', () => {
  const { store } = setup();
  add(store, '100.000');
  store.startEditTrial('item-1');
  store.changeName('Sách');
  store.changePrice('250.000');
  equal(store.requestCommit().status, 'committed');
  const [item] = visible(store).slice(2);
  deepEqual([item.name, item.amount], ['Sách', 250_000]);
});

test('hủy khi đang đổi tên: tên cũ còn nguyên', () => {
  const { store, storage } = setupThree();
  const writes = storage.writes;
  store.startEditTrial('item-2');
  store.changeName('Giày');
  store.cancelTrial();
  deepEqual(names(store).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2', 'Khoản muốn mua 3']);
  equal(storage.writes, writes);
});

test('tên trùng được phép, xóa đúng khoản theo mã', () => {
  const { store } = setup();
  add(store, '100.000', 'Sách');
  add(store, '200.000', 'Sách');
  store.removeItem('item-1');
  equal(expectedOf(store), 3_200_000);
});

test('cấu trúc lưu không đổi, không lưu dữ liệu hoàn tác', () => {
  const { store, storage } = setupThree();
  store.removeItem('item-2');
  const data = JSON.parse(storage.data.get(KEY));
  equal(data.schemaVersion, 4);
  deepEqual(Object.keys(data).sort(), ['plan', 'profileId', 'schemaVersion', 'stageId']);
  equal(data.plan.plannedItems.find(({ id }) => id === 'item-2').status, 'dismissed');
  equal('removed' in data.plan, false);
});

test('bản lưu Chặng 1 đổi tên và xóa được', () => {
  const { storage, store, open } = setup();
  add(store, '800.000', 'Khoản muốn mua');
  const data = JSON.parse(storage.data.get(KEY));
  data.schemaVersion = 1;
  delete data.plan.goal;
  storage.data.set(KEY, JSON.stringify(data));
  const old = open();
  old.startEditTrial('item-1');
  old.changeName('Tai nghe');
  equal(old.requestCommit().status, 'committed');
  equal(old.removeItem('item-1').status, 'committed');
  equal(expectedOf(open()), 3_000_000);
});
