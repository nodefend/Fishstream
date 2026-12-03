import { createStore } from '../src/app/store.js';
import { estimateIngredients } from '../src/core/ingredients.js';
import { createAffordableDishes, createSampleDishes } from '../src/data/sample-dishes.js';
import { createSamplePortions } from '../src/data/sample-portions.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

// Nguyên liệu ước tính: định lượng một khẩu phần × số người, chỉ bữa tự nấu chưa thực hiện.

const KEY = 'fishstream:v1:demo-student:2026-12-22';
const catalog = () => [...createSampleDishes(), ...createAffordableDishes()];
const PORTIONS = createSamplePortions();

const dish = (id, source, ingredients) => ({ id, name: id, slots: ['lunch'], price: 1, ingredients, source });
const meal = (dishId, status = 'planned', name = dishId) => ({ dishId, status, name });
const TINY = deepFreeze([
  dish('a', 'home', ['gạo', 'sữa']), dish('b', 'home', ['gạo', 'sữa']), dish('ngoai', 'out', ['gạo']), dish('trong', 'home', ['mì']),
]);
const TINY_PORTIONS = deepFreeze({
  a: [['gạo', 100, 'g'], ['sữa', 50, 'ml']],
  b: [['gạo', 100, 'g'], ['sữa', 1, 'hộp']],
});

test('nguyên liệu: hai bữa cùng cần 100 g gạo/người, 2 người thì 400 g; chỉ cộng cùng tên và cùng đơn vị', () => {
  const estimate = estimateIngredients(deepFreeze({ people: 2, meals: [meal('a'), meal('b')] }), TINY, TINY_PORTIONS);
  deepEqual(estimate.items, [
    { name: 'gạo', unit: 'g', amount: 400, meals: 2 },
    { name: 'sữa', unit: 'hộp', amount: 2, meals: 1 },
    { name: 'sữa', unit: 'ml', amount: 100, meals: 1 },
  ]);
  deepEqual([estimate.cookedMeals, estimate.countedMeals, estimate.outsideMeals, estimate.missing], [2, 2, 0, []]);
});

test('nguyên liệu: bữa đã ăn, đã bỏ và bữa mua ngoài không tính; món chưa có định lượng hoặc lạ được ghi riêng', () => {
  const meals = [meal('a'), meal('a', 'eaten'), meal('a', 'skipped'), meal('ngoai'), meal('trong', 'planned', 'Món trống'),
    meal('trong', 'planned', 'Món trống'), meal('khong-co', 'planned', 'Món cũ')];
  const estimate = estimateIngredients({ people: 1, meals }, TINY, TINY_PORTIONS);
  deepEqual(estimate.items, [{ name: 'gạo', unit: 'g', amount: 100, meals: 1 }, { name: 'sữa', unit: 'ml', amount: 50, meals: 1 }]);
  deepEqual([estimate.cookedMeals, estimate.countedMeals, estimate.outsideMeals], [4, 1, 1]);
  deepEqual(estimate.missing, [{ dishId: 'khong-co', name: 'Món cũ', meals: 1 }, { dishId: 'trong', name: 'Món trống', meals: 2 }]);
  const empty = estimateIngredients({ people: 3, meals: [meal('ngoai')] }, TINY, TINY_PORTIONS);
  deepEqual([empty.items, empty.cookedMeals, empty.outsideMeals], [[], 0, 1]);
});

test('nguyên liệu: định lượng sai bị từ chối', () => {
  const menu = { people: 1, meals: [meal('a')] };
  for (const [portion, pattern] of [
    [['đường', 1, 'g'], /nguyên liệu lạ/], [['gạo', 0, 'g'], /số nguyên dương/], [['gạo', 1.5, 'g'], /số nguyên dương/],
    [['gạo', 1, ''], /thiếu đơn vị/],
  ]) throws(() => estimateIngredients(menu, TINY, { a: [portion] }), pattern);
});

test('định lượng mẫu: chỉ cho món tự nấu, đủ mọi nguyên liệu của món, không đổi tên nguyên liệu', () => {
  const dishes = catalog();
  for (const [id, list] of Object.entries(PORTIONS)) {
    const found = dishes.find((item) => item.id === id);
    equal(found?.source, 'home', id);
    deepEqual(list.map(([name]) => name).sort(), [...found.ingredients].sort(), id);
    // Chạy qua bộ tính để kiểm số và đơn vị.
    estimateIngredients({ people: 1, meals: [meal(id)] }, dishes, PORTIONS);
  }
  const without = dishes.filter(({ source, id }) => source === 'home' && !Object.hasOwn(PORTIONS, id)).map(({ id }) => id);
  deepEqual(without, ['chao-goi', 'mi-goi', 'hu-tieu-goi']);
});

/** Thực đơn một ngày 23/12 cho 2 người: bò xào và gà luộc, cùng 100 g gạo/người. */
function seeded(meals = [['lunch', 'bo-xao', 'Cơm bò xào rau', 100_000], ['dinner', 'ga-luoc', 'Cơm gà luộc', 76_000]]) {
  const storage = createFakeStorage();
  const plan = {
    ...createStudentPlan(), revision: 1,
    menu: {
      budget: 600_000, days: 1, startDate: '2026-12-23', slots: ['lunch', 'dinner'], people: 2, version: 1,
      likes: { dishes: [], ingredients: [] }, avoid: { dishes: [], ingredients: [] },
      meals: meals.map(([slot, dishId, name, cost]) => ({ id: `2026-12-23:${slot}`, date: '2026-12-23', slot, dishId, name, cost, status: 'planned' })),
    },
  };
  storage.setItem(KEY, JSON.stringify({ schemaVersion: 5, profileId: plan.profileId, stageId: plan.asOf, plan }));
  return { storage };
}
const amounts = (estimate) => Object.fromEntries(estimate.items.map(({ name, amount, unit }) => [name, `${amount} ${unit}`]));

test('nguyên liệu qua store: cập nhật khi đổi món và khi ghi bữa đã ăn; không thêm gì vào bản lưu', () => {
  const { storage } = seeded();
  const store = createStore({ basePlan: createStudentPlan(), getStorage: () => storage });
  deepEqual(amounts(store.getState().ingredients), { gạo: '400 g', rau: '200 g', 'thịt bò': '200 g', 'thịt gà': '300 g' });
  equal(store.previewMealSwap('2026-12-23:lunch').status, 'proposed');
  equal(amounts(store.getState().ingredients)['thịt bò'], '200 g');
  equal(store.applyMenuReplan().status, 'committed');
  const swapped = store.getState();
  equal(amounts(swapped.ingredients)['thịt bò'], undefined);
  deepEqual(swapped.ingredients, estimateIngredients(swapped.menu, catalog(), PORTIONS));

  const { request } = store.startFoodExpense('2026-12-23:dinner');
  equal(store.recordFoodExpense(request, { nameText: 'Cơm gà', amountText: '0', date: '2026-12-23' }).status, 'committed');
  equal(amounts(store.getState().ingredients)['thịt gà'], undefined);
  equal(JSON.stringify(JSON.parse(storage.data.get(KEY))).includes('ingredient-'), false);
  equal(Object.hasOwn(JSON.parse(storage.data.get(KEY)).plan, 'ingredients'), false);
  // Hết bữa tự nấu nào còn lại thì danh sách theo đó.
  const empty = createStore({ basePlan: createStudentPlan(), getStorage: () => createFakeStorage() });
  equal(empty.getState().ingredients, null);
});

const row = (app, name) => app.$(`[data-ingredient="${name}"] .item-amount`)?.textContent ?? null;

uiTest('Thực đơn: Nguyên liệu ước tính 2 người hiện gạo 400 g, đổi món và ghi bữa đã ăn thì cập nhật', async (app) => {
  await app.go('menu');
  const card = app.$('[data-part="ingredients"]');
  equal(card.querySelector('h2').textContent, 'Nguyên liệu ước tính');
  has(card.textContent, 'Số liệu ước tính cho demo');
  equal(row(app, 'gạo'), '400 g');
  has(app.$('[data-part="ingredient-summary"]').textContent, '2 bữa tự nấu chưa thực hiện · 2 người');
  equal(app.$('[data-part="ingredient-missing"]').hidden, true);

  app.$('[data-meal-swap="2026-12-23:lunch"]').click();
  await tick();
  equal(row(app, 'thịt bò'), '200 g');
  await app.click('menu-apply');
  equal(row(app, 'thịt bò'), null);

  app.$('[data-meal-id="2026-12-23:dinner"] [data-action="meal-eaten"]').click();
  await tick();
  await app.fill('food-amount', '0');
  await app.click('food-confirm');
  equal(row(app, 'thịt gà'), null);
  app.reopen();
  await app.go('menu');
  equal(row(app, 'thịt gà'), null);
  deepEqual(app.$('[data-part="ingredient-summary"]').textContent.includes('2 người'), true);
}, () => seeded());

uiTest('Thực đơn: món chưa có định lượng được ghi rõ, bữa mua ngoài không cộng', async (app) => {
  await app.go('menu');
  equal(row(app, 'gạo'), null);
  equal(app.$('[data-part="ingredient-missing"]').hidden, false);
  has(app.$('[data-part="ingredient-missing-list"]').textContent, 'Mì gói · 1 bữa');
  has(app.$('[data-part="ingredient-summary"]').textContent, '1 bữa mua ngoài không tính nguyên liệu');
  has(app.$('[data-part="ingredient-empty"]').textContent, 'Chưa có món nào trong các bữa này khai báo định lượng');
}, () => seeded([['lunch', 'mi-goi', 'Mì gói', 8_000], ['dinner', 'pho-bo', 'Phở bò', 100_000]]));
