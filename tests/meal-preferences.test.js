import { createStore } from '../src/app/store.js';
import { createSampleDishes } from '../src/data/sample-dishes.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const input = {
  budgetText: '240.000', startDate: '2026-12-23', days: 1, people: 2, slots: ['lunch', 'dinner'],
  likes: { dishes: ['bo-xao'] }, avoid: { dishes: ['pho-bo'], ingredients: ['tôm'] },
};
const dishes = new Map(createSampleDishes().map((dish) => [dish.id, dish]));
const allowed = ({ dishId }) => dishId !== 'pho-bo' && !dishes.get(dishId).ingredients.includes('tôm');

test('Thực đơn: số người và bộ lọc được dùng khi lập, đổi, xếp lại và đọc bản lưu', () => {
  const storage = createFakeStorage();
  const open = () => createStore({ basePlan: createStudentPlan(), getStorage: () => storage });
  const store = open();
  for (const people of [0, 1.5, 21, NaN]) {
    equal(store.createMenu({ ...input, people }).status, 'invalid_people');
  }
  equal(storage.writes, 0);
  equal(store.createMenu(input).status, 'committed');
  const initial = store.getState();
  equal(initial.menu.summary.budget, 240_000);
  deepEqual(initial.menu.meals.map(({ dishId, cost }) => [dishId, cost]), [['bo-xao', 100_000], ['com-ga', 84_000]]);
  equal(initial.ingredients.items.find(({ name }) => name === 'thịt bò').amount, 200);
  const mealId = initial.menu.meals[0].id;
  const swap = store.previewMealSwap(mealId);
  equal(swap.status, 'proposed');
  equal(swap.proposal.changes.every(({ after }) => allowed(after)), true);
  equal(store.applyMenuReplan().status, 'committed');

  const { request } = store.startFoodExpense();
  equal(store.recordFoodExpense(request, { nameText: 'Đi chợ', amountText: '130.000', date: input.startDate }).status, 'committed');
  const replan = store.previewMenuReplan();
  equal(replan.status, 'proposed');
  equal(replan.proposal.changes.length, 2);
  equal(replan.proposal.changes.every(({ after }) => allowed(after)), true);
  equal(store.applyMenuReplan().status, 'committed');
  const { menu } = open().getState();
  equal(menu.people, 2);
  deepEqual(menu.likes, { dishes: ['bo-xao'], ingredients: [] });
  deepEqual(menu.avoid, input.avoid);
  equal(menu.meals.every((meal) => allowed(meal) && meal.cost === 2 * dishes.get(meal.dishId).price), true);
  equal(menu.summary.planned + menu.summary.spent <= 240_000, true);
});

const choice = (app, field, value) => app.$(`[data-menu-choice="${field}"] input[value="${value}"]`);

uiTest('Thực đơn: form số người và lựa chọn lưu lại, kết quả hiển thị số tiền và định lượng cho hai người', async (app) => {
  await app.go('menu');
  equal(app.$('#menu-people').value, '1');
  has(app.$('#menu-budget-hint').textContent, 'cả kỳ và tất cả người ăn');
  await app.fill('menu-people', '0');
  await app.click('menu-create');
  has(app.$('[data-part=menu-error]').textContent, 'số người nguyên từ 1 đến 20');
  equal(app.$('#menu-people').getAttribute('aria-invalid'), 'true');
  equal(app.state().menu, null);
  await app.fill('menu-people', '2');
  await app.fill('menu-budget', input.budgetText);
  await app.fill('menu-start', input.startDate);
  await app.fill('menu-days', '1');
  choice(app, 'liked-dishes', 'bo-xao').click();
  choice(app, 'avoided-dishes', 'pho-bo').click();
  choice(app, 'avoided-ingredients', 'tôm').click();
  await app.click('menu-create');
  equal(app.$('[data-menu-total=budget]').textContent, '240.000 đ');
  equal(app.$('[data-meal-id="2026-12-23:lunch"] .item-amount').textContent, '100.000 đ');
  equal(app.$('[data-ingredient="thịt bò"] .item-amount').textContent, '200 g');
  app.reopen();
  await app.go('menu');
  has(app.$('[data-part=ingredient-summary]').textContent, '2 người');
  const choices = app.$('[data-part=menu-preferences]').textContent;
  has(choices, 'Món thíchCơm bò xào rau');
  has(choices, 'Món cần tránhPhở bò');
  has(choices, 'Nguyên liệu cần tránhtôm');
});

uiTest('Thực đơn: danh mục giá thấp dùng số người, cho chọn món cần tránh và giữ lựa chọn khi đổi danh mục', async (app) => {
  await app.go('menu');
  await app.fill('menu-budget', '600.000');
  equal(choice(app, 'avoided-dishes', 'mi-goi'), null);
  await app.fill('menu-people', '2');
  choice(app, 'avoided-dishes', 'mi-goi').click();
  await app.fill('menu-people', '1');
  has(choice(app, 'avoided-dishes', 'mi-goi').parentElement.textContent, 'ngoài danh mục hiện tại');
  await app.click('menu-create');
  has(app.$('[data-part=menu-error]').textContent, 'ngoài danh mục hiện tại');
  equal(app.state().menu, null);
  await app.fill('menu-people', '2');
  equal(choice(app, 'avoided-dishes', 'mi-goi').checked, true);
  app.$('.menu-slot input[value=breakfast]').click();
  await app.click('menu-create');
  const { menu } = app.state();
  equal(menu.meals.length, 90);
  equal(menu.meals.some(({ dishId }) => !dishes.has(dishId)), true);
  equal(menu.meals.some(({ dishId }) => dishId === 'mi-goi'), false);
  equal(menu.summary.planned <= 600_000, true);
});
