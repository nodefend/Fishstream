import { createStore } from '../src/app/store.js';
import { createSampleDishes } from '../src/data/sample-dishes.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const period = { budgetText: '3.000.000', startDate: '2026-12-01', days: 30, slots: ['lunch', 'dinner'] };
const fields = (amountText, date = '2026-12-22') => ({ nameText: 'Mua thực phẩm', amountText, date });

function setup() {
  const storage = createFakeStorage();
  let nextId = 0;
  const open = () => createStore({
    basePlan: createStudentPlan(), getStorage: () => storage, createId: () => `food-${++nextId}`,
  });
  return { storage, open, store: open() };
}

test('Ăn uống: một lần xác nhận thêm một giao dịch, cập nhật số dư và chống ghi lặp sau tải lại', () => {
  const { store, open, storage } = setup();
  const { request } = store.startFoodExpense();
  const invalid = store.recordFoodExpense(request, fields('4.000.001'));
  deepEqual(invalid, { status: 'invalid_amount', error: 'over_balance' });
  equal(store.recordFoodExpense(request, fields('1.200.000', '2026-02-30')).status, 'invalid_date');
  equal(storage.writes, 0);
  equal(store.recordFoodExpense(request, fields('1.200.000')).status, 'committed');
  equal(store.recordFoodExpense(request, fields('1.200.000')).status, 'already_recorded');
  equal(storage.writes, 1);
  const reopened = open();
  equal(reopened.recordFoodExpense(request, fields('1.200.000')).status, 'already_recorded');
  const { plan } = reopened.getState();
  equal(plan.balance, 2_800_000);
  deepEqual(plan.plannedItems, createStudentPlan().plannedItems);
  deepEqual(plan.transactions, [{
    id: request.id, type: 'expense', category: 'food', name: 'Mua thực phẩm', amount: 1_200_000, date: '2026-12-22',
  }]);
});

test('Thực đơn: tính đúng kỳ và danh mục từ sổ giao dịch, gồm hai ngày biên', () => {
  const { store, open } = setup();
  const cfg = { ...period, budgetText: '1.000.000', startDate: '2026-12-16', days: 7 };
  for (const [date, amount] of [
    ['2026-12-15', '900.000'], ['2026-12-16', '80.000'],
    ['2026-12-22', '350.000'], ['2026-12-23', '700.000'],
  ]) {
    equal(store.recordFoodExpense(store.startFoodExpense().request, fields(amount, date)).status, 'committed');
  }
  equal(store.createMenu({ ...cfg, budgetText: '400.000' }).status, 'over_budget');
  equal(store.createMenu(cfg).status, 'committed');
  store.startNewTrial({ priceText: '100.000' });
  const purchase = store.requestCommit();
  equal(purchase.status, 'needs_confirmation');
  const { itemId } = store.confirmCommit(purchase.confirmation);
  equal(store.recordPayment(store.startPayment(itemId).request, '100.000').status, 'committed');
  const { request } = store.startFoodExpense();
  equal(store.recordFoodExpense(request, fields('30.000', '2026-12-19')).status, 'committed');
  const reopened = open();
  const { menu, plan } = reopened.getState();
  deepEqual([menu.summary.spent, menu.summary.remaining, plan.transactions.length], [460_000, 540_000, 6]);
  const { status, proposal } = reopened.previewMenuReplan();
  equal(status, 'proposed');
  deepEqual([proposal.spent, proposal.remaining], [460_000, 540_000]);
  equal(proposal.plannedAfter <= 540_000, true);
  equal(Object.hasOwn(plan.menu, 'spent'), false);
});

test('Thực đơn: một khoản ghi từ bữa có đúng một liên kết và chỉ tính một lần', () => {
  const { store, open } = setup();
  equal(store.createMenu(period).status, 'committed');
  const [meal] = store.getState().menu.meals;
  const { request } = store.startFoodExpense(meal.id);
  equal(store.recordFoodExpense(request, fields('1.200.000', '2026-12-31')).status, 'outside_menu_period');
  equal(store.recordFoodExpense(request, fields('1.200.000')).status, 'committed');
  equal(store.recordFoodExpense(request, fields('1.200.000')).status, 'already_recorded');
  const { menu, plan } = open().getState();
  deepEqual([menu.summary.spent, menu.summary.remaining, menu.meals[0].actualCost], [1_200_000, 1_800_000, 1_200_000]);
  deepEqual([menu.meals[0].status, plan.transactions.length, plan.transactions[0].mealId], ['eaten', 1, meal.id]);
  equal(Object.hasOwn(plan.menu.meals[0], 'actualCost'), false);
});

test('Thực đơn: đề xuất cũ không ghi đè giao dịch hoặc thay đổi từ tab khác', () => {
  const { store, open, storage } = setup();
  equal(store.createMenu(period).status, 'committed');
  equal(store.previewMenuReplan().status, 'proposed');
  equal(store.recordFoodExpense(store.startFoodExpense().request, fields('120.000')).status, 'committed');
  equal(store.applyMenuReplan().status, 'stale_proposal');
  const peer = open();
  equal(store.previewMenuReplan().status, 'proposed');
  equal(peer.recordFoodExpense(peer.startFoodExpense().request, fields('80.000')).status, 'committed');
  const writes = storage.writes;
  equal(store.applyMenuReplan().status, 'conflict');
  equal(storage.writes, writes);
  store.reload();
  equal(store.getState().menu.summary.spent, 200_000);
});

test('Thực đơn: danh mục giá thấp lập được 90 bữa trong mức 300.000 đ', () => {
  const { store, open } = setup();
  const slots = ['breakfast', 'lunch', 'dinner'];
  equal(store.createMenu({ ...period, budgetText: '300.000', slots }).status, 'committed');
  const reopened = open();
  const { menu, plan } = reopened.getState();
  const standardIds = new Set(createSampleDishes().map(({ id }) => id));
  equal(menu.meals.length, 90);
  equal(menu.meals.some(({ dishId }) => !standardIds.has(dishId)), true);
  equal(menu.summary.planned <= 300_000, true);
  equal(reopened.previewMenuReplan().status, 'proposed');
  equal(plan.balance, 4_000_000);
  equal(plan.transactions.length, 0);
});

test('Thực đơn: ngưỡng giá thấp áp dụng theo số ngày của cả kỳ', () => {
  const standardIds = new Set(createSampleDishes().map(({ id }) => id));
  for (const [days, budgetText, includesAffordableDishes] of [
    [7, '105.000', true], [7, '105.001', false], [30, '450.001', false],
  ]) {
    const { store } = setup();
    equal(store.createMenu({ ...period, days, budgetText, slots: ['breakfast'] }).status, 'committed');
    const { menu } = store.getState();
    equal(menu.meals.some(({ dishId }) => !standardIds.has(dishId)), includesAffordableDishes);
  }
});

uiTest('Thực đơn giá thấp: ngân sách 450.000 đ dùng được khi lập và đổi một bữa', async (app) => {
  await app.go('menu');
  await app.fill('menu-budget', '450.000');
  app.$('.menu-slot input[value="breakfast"]').click();
  await app.click('menu-create');
  const { menu, plan } = app.state();
  equal(menu.meals.length, 90);
  equal(menu.summary.planned <= 450_000, true);
  await app.click('meal-swap');
  const writes = app.storage.writes;
  await app.click('menu-apply');
  equal(app.storage.writes, writes + 1);
  equal(app.state().menu.meals[0].dishId !== menu.meals[0].dishId, true);
  deepEqual(app.state().menu.meals.slice(1), menu.meals.slice(1));
  equal(app.state().plan.balance, plan.balance);
  deepEqual(app.state().plan.transactions, plan.transactions);
});

uiTest('ghi 1.200.000 đ, hủy đề xuất, áp dụng lại và tải thực đơn từ bản lưu', async (app) => {
  await app.go('menu');
  await app.click('menu-create');
  const [firstMeal] = app.state().menu.meals;
  await app.click('meal-eaten');
  await app.fill('food-amount', '0');
  await app.click('food-confirm');
  const completed = app.state().menu.meals[0];
  deepEqual(completed, { ...firstMeal, status: 'eaten', actualCost: 0 });
  await app.go('history');
  await app.click('food-entry');
  await app.fill('food-name', 'Mua thực phẩm');
  await app.fill('food-amount', '1.200.000');
  const confirm = app.$('[data-action="food-confirm"]');
  confirm.click();
  confirm.click();
  await tick();
  const records = app.state().plan.transactions;
  equal(records.length, 1);
  has(app.$('[data-transaction]').textContent, 'Ăn uống');
  has(app.$('[data-transaction]').textContent, '1.200.000 đ');
  await app.click('view-menu');
  equal(app.$('[data-menu-total="spent"]').textContent, '1.200.000 đ');
  equal(app.$('[data-menu-total="remaining"]').textContent, '1.800.000 đ');
  const oldMenu = app.state().menu;
  const writes = app.storage.writes;
  await app.click('menu-replan');
  has(app.$('[data-part="menu-preview-summary"]').textContent, 'Còn lại 1.800.000 đ');
  equal(app.$('[data-part="menu-preview-changes"]').childElementCount > 0, true);
  deepEqual(app.state().menu, oldMenu);
  equal(app.storage.writes, writes);
  await app.click('menu-cancel');
  deepEqual(app.state().menu, oldMenu);
  deepEqual(app.state().plan.transactions, records);
  equal(app.storage.writes, writes);
  await app.click('menu-replan');
  await app.click('menu-apply');
  const applied = app.state().menu;
  equal(app.storage.writes, writes + 1);
  equal(applied.summary.planned <= 1_800_000, true);
  equal(applied.summary.planned < oldMenu.summary.planned, true);
  deepEqual(applied.meals[0], completed);
  deepEqual(app.state().plan.transactions, records);
  equal(app.state().plan.balance, 2_800_000);
  app.reopen();
  await app.go('menu');
  deepEqual(app.state().menu, applied);
  deepEqual(app.state().plan.transactions, records);
});
