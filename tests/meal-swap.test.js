import { addDays } from '../src/core/dates.js';
import { FOOD_CATEGORY } from '../src/core/ledger.js';
import { createSampleDishes } from '../src/data/sample-dishes.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';
import { createStore } from '../src/app/store.js';

// Đổi món cho một bữa trên màn Thực đơn: dùng bộ tính swapMeal và hộp xem trước hiện có; chỉ đổi đúng bữa đã chọn.

const KEY = 'fishstream:v1:demo-student:2026-12-22';
const asOf = '2026-12-22';
const slots = ['lunch', 'dinner'];
const TARGET = '2026-12-23:lunch';

/** Thực đơn 21–26/12, mọi bữa 50.000 đ; bữa trưa 21/12 đã ăn, các bữa đến 22/12 đã bỏ, 23–26/12 chưa thực hiện. */
function menuFixture(budget) {
  const startDate = '2026-12-21';
  const meals = Array.from({ length: 6 }, (_, index) => addDays(startDate, index)).flatMap((date) => slots.map((slot) => ({
    id: `${date}:${slot}`, date, slot, dishId: 'bo-xao', name: 'Cơm bò xào rau', cost: 50_000,
    status: date === startDate && slot === 'lunch' ? 'eaten' : date <= asOf ? 'skipped' : 'planned',
  })));
  return { startDate, days: 6, budget, version: 1, slots, people: 1,
    likes: { dishes: [], ingredients: [] }, avoid: { dishes: [], ingredients: [] }, meals };
}
const meal450 = { id: 'shared', type: 'expense', category: FOOD_CATEGORY, name: 'Ghi từ bữa ăn', amount: 450_000,
  date: '2026-12-21', mealId: '2026-12-21:lunch' };

/** Bản lưu có thực đơn; còn lại cho các bữa chưa thực hiện = ngân sách − 450.000 đ đã chi. */
function seeded(budget) {
  const storage = createFakeStorage();
  const plan = { ...createStudentPlan(), revision: 1, menu: menuFixture(budget), transactions: [meal450], balance: 3_550_000 };
  storage.setItem(KEY, JSON.stringify({ schemaVersion: 5, profileId: plan.profileId, stageId: plan.asOf, plan }));
  return { storage };
}
function open(storage, prefix = 'id') {
  let n = 0;
  return createStore({ basePlan: createStudentPlan(), getStorage: () => storage, createId: () => `${prefix}-${n += 1}` });
}
const others = (meals) => meals.filter(({ id }) => id !== TARGET);

// Store

test('đổi món một bữa: đề xuất chỉ đổi bữa đã chọn, món hợp lệ, tổng mới trong ngân sách; Hủy không ghi', () => {
  const { storage } = seeded(1_000_000);
  const store = open(storage);
  const before = store.getState().plan;
  const { writes } = storage;
  const result = store.previewMealSwap(TARGET);
  equal(result.status, 'proposed');
  equal(result.proposal.changes.length, 1);
  const [change] = result.proposal.changes;
  equal(change.mealId, TARGET);
  equal(change.before.dishId, 'bo-xao');
  equal(change.after.dishId !== 'bo-xao', true);
  const dish = createSampleDishes().find(({ id }) => id === change.after.dishId);
  deepEqual([dish.slots.includes('lunch'), change.after.cost, change.difference], [true, dish.price, dish.price - 50_000]);
  equal(result.proposal.totalAfter, result.proposal.totalBefore + change.difference);
  equal(result.proposal.totalAfter <= 1_000_000, true);
  store.cancelMenuReplan();
  deepEqual(store.applyMenuReplan(), { status: 'stale_proposal' });
  equal(storage.writes, writes);
  deepEqual(store.getState().plan, before);
});

test('đổi món một bữa: Áp dụng chỉ đổi đúng bữa đó, giữ bữa khác, giao dịch và số dư; tải lại vẫn đúng', () => {
  const { storage } = seeded(1_000_000);
  const store = open(storage);
  const before = store.getState().plan;
  const { proposal } = store.previewMealSwap(TARGET);
  equal(store.applyMenuReplan().status, 'committed');
  const after = store.getState().plan;
  const changed = after.menu.meals.find(({ id }) => id === TARGET);
  deepEqual([changed.dishId, changed.cost, changed.status], [proposal.changes[0].after.dishId, proposal.changes[0].after.cost, 'planned']);
  deepEqual(others(after.menu.meals), others(before.menu.meals));
  deepEqual([after.transactions, after.balance, after.menu.version], [before.transactions, before.balance, before.menu.version + 1]);
  deepEqual(open(storage).getState().plan, after);
  // Đề xuất đã dùng không áp dụng lần nữa.
  deepEqual(store.applyMenuReplan(), { status: 'stale_proposal' });
});

test('đổi món một bữa: cần đổi thêm bữa khác thì báo không có phương án đổi riêng, không có đề xuất', () => {
  // Còn 360.000 đ: 7 bữa giữ nguyên đã 350.000 đ, bữa đích chỉ còn 10.000 đ, không món nào vừa;
  // bộ tính chỉ tìm được phương án khi xếp lại cả các bữa khác.
  const { storage } = seeded(810_000);
  const store = open(storage);
  const result = store.previewMealSwap(TARGET);
  equal(result.status, 'needs_other_changes');
  equal(result.others > 0, true);
  equal(result.proposal, undefined);
  deepEqual(store.applyMenuReplan(), { status: 'stale_proposal' });
});

test('đổi món một bữa: thiếu ngân sách cho cả phương án rẻ nhất thì báo số thiếu', () => {
  // Còn 150.000 đ, 8 bữa rẻ nhất cần 160.000 đ.
  const { storage } = seeded(600_000);
  const result = open(storage).previewMealSwap(TARGET);
  deepEqual([result.status, result.shortage], ['over_budget', 10_000]);
});

test('đổi món một bữa: bữa đã ăn, đã bỏ, bữa lạ, chưa có thực đơn hoặc đang có nháp đều không đổi', () => {
  const { storage } = seeded(1_000_000);
  const store = open(storage);
  equal(store.previewMealSwap('2026-12-21:lunch').status, 'meal_locked');
  equal(store.previewMealSwap('2026-12-22:dinner').status, 'meal_locked');
  equal(store.previewMealSwap('khong-co').status, 'meal_not_found');
  equal(open(createFakeStorage()).previewMealSwap(TARGET).status, 'no_menu');
  store.startNewTrial({ name: 'Nháp', priceText: '1' });
  equal(store.previewMealSwap(TARGET).status, 'draft_in_progress');
});

test('đổi món một bữa: dữ liệu đổi sau khi xem trước thì không áp dụng được', () => {
  const { storage } = seeded(1_000_000);
  const store = open(storage);
  store.previewMealSwap(TARGET);
  const { request } = store.startFoodExpense();
  equal(store.recordFoodExpense(request, { nameText: 'Đi chợ', amountText: '10.000', date: asOf }).status, 'committed');
  deepEqual(store.applyMenuReplan(), { status: 'stale_proposal' });

  // Tab khác lưu trước: không ghi đè.
  store.previewMealSwap(TARGET);
  const peer = open(storage, 'peer');
  const peerRequest = peer.startFoodExpense().request;
  equal(peer.recordFoodExpense(peerRequest, { nameText: 'Tab khác', amountText: '5.000', date: asOf }).status, 'committed');
  const raw = storage.data.get(KEY);
  equal(store.applyMenuReplan().status, 'conflict');
  equal(storage.data.get(KEY), raw);
});

// Giao diện

const swapButton = (app, id) => app.$(`[data-meal-swap="${id}"]`);

uiTest('Đổi món: nút chỉ ở bữa chưa thực hiện; hộp nêu món cũ, món thay thế, chênh lệch, tổng; Hủy rồi Áp dụng', async (app) => {
  await app.go('menu');
  equal(swapButton(app, '2026-12-21:lunch'), null);
  equal(swapButton(app, '2026-12-22:dinner'), null);
  equal(app.$('[data-meal-id="2026-12-21:lunch"]').textContent.includes('Đã ăn'), true);
  const before = app.state().plan;
  const { writes } = app.storage;
  swapButton(app, TARGET).click();
  await tick();
  const dialog = app.dialog('menu-preview');
  equal(dialog.open, true);
  equal(app.$('#menu-preview-title').textContent, 'Đổi món cho một bữa');
  has(app.$('[data-part="swap-meal"]').textContent, '23/12/2026 · Trưa');
  equal(app.$('[data-part="swap-before"]').textContent, 'Món cũ: Cơm bò xào rau · 50.000 đ');
  has(app.$('[data-part="swap-after"]').textContent, 'Món thay thế: ');
  has(app.$('[data-part="swap-difference"]').textContent, 'Chênh lệch: ');
  has(app.$('[data-part="swap-total"]').textContent, 'Tổng dự kiến cả kỳ: 850.000 đ → ');
  equal(app.$('[data-part="menu-preview-changes"]').children.length, 1);
  equal(app.$('[data-action="menu-apply"]').hidden, false);
  await app.click('menu-cancel');
  equal(app.storage.writes, writes);
  deepEqual(app.state().plan, before);

  swapButton(app, TARGET).click();
  await tick();
  const after = app.$('[data-part="swap-after"]').textContent;
  await app.click('menu-apply');
  equal(app.storage.writes, writes + 1);
  equal(app.main('message'), 'Đã đổi món cho bữa đã chọn.');
  const { plan } = app.state();
  const changed = plan.menu.meals.find(({ id }) => id === TARGET);
  has(after, changed.name);
  deepEqual(others(plan.menu.meals), others(before.menu.meals));
  deepEqual([plan.transactions, plan.balance], [before.transactions, before.balance]);
  app.reopen();
  await app.go('menu');
  has(app.$(`[data-meal-id="${TARGET}"]`).textContent, changed.name);
  deepEqual(app.state().plan, plan);
}, () => seeded(1_000_000));

uiTest('Đổi món: không có phương án đổi riêng thì giải thích và ẩn Áp dụng', async (app) => {
  await app.go('menu');
  const { writes } = app.storage;
  swapButton(app, TARGET).click();
  await tick();
  has(app.$('[data-part="swap-reason"]').textContent, 'Không có phương án đổi riêng bữa này');
  equal(app.$('[data-action="menu-apply"]').hidden, true);
  equal(app.$('[data-action="menu-cancel"]').textContent, 'Đóng');
  equal(app.$('[data-part="menu-preview-changes"]').children.length, 0);
  await app.click('menu-cancel');
  equal(app.storage.writes, writes);
}, () => seeded(810_000));

uiTest('Đổi món: thiếu ngân sách thì nêu số thiếu, không có Áp dụng', async (app) => {
  await app.go('menu');
  swapButton(app, TARGET).click();
  await tick();
  has(app.$('[data-part="swap-reason"]').textContent, 'vẫn thiếu 10.000 đ');
  equal(app.$('[data-action="menu-apply"]').hidden, true);
  await app.click('menu-cancel');
}, () => seeded(600_000));

uiTest('Đổi món: tab khác đã lưu sau khi xem trước thì Áp dụng không ghi đè', async (app) => {
  await app.go('menu');
  swapButton(app, TARGET).click();
  await tick();
  const peer = app.newStore();
  const { request } = peer.startFoodExpense();
  peer.recordFoodExpense(request, { nameText: 'Tab khác', amountText: '5.000', date: asOf });
  const raw = app.storage.data.get(KEY);
  await app.click('menu-apply');
  equal(app.storage.data.get(KEY), raw);
  has(app.$('[data-part="notices"]').textContent, 'Kế hoạch đã thay đổi ở nơi khác');
  equal(app.state().plan.menu.meals.find(({ id }) => id === TARGET).dishId, 'bo-xao');
}, () => seeded(1_000_000));
