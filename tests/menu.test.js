import { addDays } from '../src/core/dates.js';
import {
  applyMenuProposal, MEAL_SLOTS, planMenu, recordMeal, replanMenu, summarizeMenu, swapMeal,
} from '../src/core/menu.js';
import { createSampleDishes } from '../src/data/sample-dishes.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const DISHES = deepFreeze(createSampleDishes());
const dishOf = (id) => DISHES.find((dish) => dish.id === id);
const total = (meals) => meals.reduce((sum, { cost }) => sum + cost, 0);
const input = (change = {}) => deepFreeze({
  budget: 3_000_000, startDate: '2026-12-01', days: 30, people: 1, slots: [...MEAL_SLOTS], ...change,
});
function plan(change, dishes = DISHES) {
  const result = planMenu(input(change), dishes);
  equal(result.status, 'planned', JSON.stringify(result).slice(0, 200));
  return deepFreeze(result.menu);
}
const proposed = (result) => {
  equal(result.status, 'proposed', JSON.stringify(result).slice(0, 200));
  return deepFreeze(result.proposal);
};
const applied = (menu, proposal) => {
  const result = applyMenuProposal(menu, proposal);
  equal(result.status, 'applied');
  return deepFreeze(result.menu);
};
const usesOf = (menu, predicate) => menu.meals
  .filter(({ status }) => status === 'planned')
  .filter(({ dishId }) => predicate(dishOf(dishId)));
/** Danh mục nhỏ: mỗi phần tử là [mã, loại bữa, giá]. */
const tiny = (...rows) => deepFreeze(rows.map(([id, slot, price, ingredients = []]) => (
  { id, name: id, slots: [slot], price, ingredients, source: 'home' }
)));

/** Ca "đã chi 1.200.000": 12 ngày đã ăn, mỗi ngày 100.000; 18 ngày chưa thực hiện. */
function createSpentMenu() {
  let menu = plan();
  let spent = 0;
  for (const meal of menu.meals.filter(({ date }) => date <= '2026-12-12')) {
    const actualCost = meal.slot === 'breakfast' ? 20_000 : 40_000;
    spent += actualCost;
    const result = recordMeal(menu, { mealId: meal.id, status: 'eaten', actualCost, spent });
    equal(result.status, 'recorded');
    menu = deepFreeze(result.menu);
  }
  equal(spent, 1_200_000);
  return menu;
}

/** Số thật của các ca nghiệm thu, run.js in ra. Việc so đúng sai nằm ở các test bên dưới. */
export function runMenuCases() {
  const menu = plan();
  const costs = summarizeMenu(menu).days.map(({ cost }) => cost);
  const spent = createSpentMenu();
  const fresh = proposed(replanMenu(spent, DISHES, { fresh: true }));
  return [
    { name: 'Thực đơn 3.000.000 cho 30 ngày',
      result: {
        so_bua: menu.meals.length, tong: summarizeMenu(menu).total,
        ngay_re_nhat: Math.min(...costs), ngay_dat_nhat: Math.max(...costs),
        so_mon: new Set(menu.meals.map(({ dishId }) => dishId)).size,
      } },
    { name: 'Đã chi 1.200.000, xếp lại 18 ngày',
      result: {
        da_an: spent.meals.filter(({ status }) => status === 'eaten').length,
        chua_an: spent.meals.filter(({ status }) => status === 'planned').length,
        con_lai: fresh.remaining, truoc: fresh.plannedBefore, sau: fresh.plannedAfter,
        chenh_lech: fresh.difference, tong_moi: fresh.totalAfter, so_bua_doi: fresh.changes.length,
      } },
  ];
}

// Ca 1: 3.000.000 cho 30 ngày

test('thực đơn: 3.000.000 cho 30 ngày, đủ 90 bữa, không vượt ngân sách', () => {
  const menu = plan();
  equal(menu.meals.length, 90);
  const { total: all, planned, remaining, shortage, days } = summarizeMenu(menu);
  equal(all, total(menu.meals));
  equal(planned, all);
  equal(all <= 3_000_000, true, `tổng ${all}`);
  deepEqual([remaining, shortage, days.length], [3_000_000, 0, 30]);
  equal(days.reduce((sum, { cost }) => sum + cost, 0), all);
});

test('thực đơn: mỗi ngày đủ bữa, món đúng loại bữa, giá đúng danh mục', () => {
  const menu = plan();
  menu.meals.forEach((meal, n) => {
    equal(meal.date, addDays('2026-12-01', Math.floor(n / 3)));
    equal(meal.slot, MEAL_SLOTS[n % 3]);
    const dish = dishOf(meal.dishId);
    equal(dish.slots.includes(meal.slot), true);
    deepEqual([meal.name, meal.cost, meal.status, meal.actualCost], [dish.name, dish.price, 'planned', null]);
  });
  equal(new Set(menu.meals.map(({ id }) => id)).size, 90);
});

test('thực đơn: ngày 80.000 và ngày 120.000 hợp lệ khi tổng kỳ trong hạn mức', () => {
  const dishes = tiny(['a', 'lunch', 80_000], ['b', 'lunch', 120_000]);
  const menu = plan({ budget: 200_000, days: 2, slots: ['lunch'] }, dishes);
  deepEqual(summarizeMenu(menu).days.map(({ cost }) => cost).sort((x, y) => x - y), [80_000, 120_000]);
  equal(summarizeMenu(menu).total, 200_000);
  // Xếp lại không đổi gì, vì không có trần theo ngày.
  deepEqual(proposed(replanMenu(menu, dishes)).changes, []);
});

test('thực đơn 3.000.000: có ngày trên và ngày dưới 100.000', () => {
  const costs = summarizeMenu(plan()).days.map(({ cost }) => cost);
  equal(costs.some((cost) => cost > 100_000), true, String(costs));
  equal(costs.some((cost) => cost < 100_000), true, String(costs));
});

// Món cần tránh và sở thích

for (const [label, avoid, banned] of [
  ['theo nguyên liệu', { ingredients: ['trứng', 'cá'] }, (d) => d.ingredients.some((i) => ['trứng', 'cá'].includes(i))],
  ['theo món', { dishes: ['com-tam', 'xoi-dau'] }, (d) => ['com-tam', 'xoi-dau'].includes(d.id)],
]) {
  test(`món cần tránh (${label}) không xuất hiện khi lập, đổi món và xếp lại`, () => {
    let menu = plan({ avoid });
    const check = () => deepEqual(usesOf(menu, banned), []);
    check();
    for (const meal of menu.meals.slice(0, 6)) {
      menu = applied(menu, proposed(swapMeal(menu, DISHES, { mealId: meal.id })));
      check();
    }
    for (const fresh of [false, true]) {
      menu = applied(menu, proposed(replanMenu(menu, DISHES, { spent: 900_000, fresh })));
      check();
    }
    const bad = DISHES.filter(banned);
    for (const { id, slots } of bad) {
      const mealId = `2026-12-20:${slots[0]}`;
      equal(swapMeal(menu, DISHES, { mealId, dishId: id }).status, 'dish_unavailable');
    }
  });
}

test('tên cần tránh hoặc sở thích không có trong danh mục thì báo, không bỏ qua', () => {
  deepEqual(planMenu(input({ avoid: { ingredients: ['trúng', 'cá'], dishes: ['la'] } }), DISHES), {
    status: 'unknown_terms', terms: ['la', 'trúng'],
  });
  deepEqual(planMenu(input({ likes: { ingredients: ['sầu riêng'] } }), DISHES).terms, ['sầu riêng']);
});

test('danh mục mới không còn tên cần tránh: không xếp lại, báo để người dùng xem', () => {
  const menu = plan({ avoid: { ingredients: ['tôm'] } });
  const dishes = DISHES.filter(({ id }) => id !== 'tom-rim');
  deepEqual(replanMenu(menu, dishes), { status: 'unknown_terms', terms: ['tôm'] });
});

test('vừa thích vừa cần tránh thì tránh', () => {
  const menu = plan({ likes: { ingredients: ['cá'] }, avoid: { ingredients: ['cá'] } });
  deepEqual(usesOf(menu, (dish) => dish.ingredients.includes('cá')), []);
});

test('sở thích được ưu tiên khi các điều kiện khác như nhau', () => {
  const dishes = tiny(['a', 'lunch', 30_000], ['b', 'lunch', 30_000, ['nấm']], ['c', 'lunch', 30_000]);
  const options = { budget: 30_000, days: 1, slots: ['lunch'] };
  equal(plan(options, dishes).meals[0].dishId, 'a');
  equal(plan({ ...options, likes: { ingredients: ['nấm'] } }, dishes).meals[0].dishId, 'b');
  equal(plan({ ...options, likes: { dishes: ['c'] } }, dishes).meals[0].dishId, 'c');
});

test('món yêu thích xuất hiện nhiều hơn', () => {
  const count = (change) => usesOf(plan(change), ({ ingredients }) => ingredients.includes('thịt gà')).length;
  equal(count({ likes: { ingredients: ['thịt gà'] } }) > count({}), true);
});

// Ca 2: đã chi 1.200.000, còn 1.800.000

for (const fresh of [false, true]) {
  test(`đã chi 1.200.000: chỉ xếp lại 54 bữa trong 1.800.000 (fresh ${fresh})`, () => {
    const menu = createSpentMenu();
    const history = deepFreeze([{ id: 't1', type: 'expense', amount: 1_200_000 }]);
    const historyBefore = structuredClone(history);
    const eaten = structuredClone(menu.meals.slice(0, 36));
    const proposal = proposed(replanMenu(menu, DISHES, { fresh }));
    equal(proposal.remaining, 1_800_000);
    equal(proposal.plannedAfter <= 1_800_000, true);
    equal(proposal.totalAfter, 1_200_000 + proposal.plannedAfter);
    equal(proposal.totalAfter <= 3_000_000, true);
    equal(proposal.changes.every(({ date }) => date >= '2026-12-13'), true);

    const next = applied(menu, proposal);
    deepEqual(next.meals.slice(0, 36), eaten);
    equal(next.meals.length, 90);
    equal(total(next.meals.slice(36)), proposal.plannedAfter);
    deepEqual([next.spent, summarizeMenu(next).total], [1_200_000, proposal.totalAfter]);
    deepEqual(history, historyBefore);
  });
}

test('đã chi nhiều hơn dự kiến: xếp lại để phần chưa ăn vừa 1.800.000', () => {
  const base = plan();
  const menu = deepFreeze({
    ...base,
    spent: 1_200_000,
    meals: base.meals.map((meal, n) => (n < 36
      ? { ...meal, status: 'eaten', actualCost: n % 3 === 0 ? 20_000 : 40_000 }
      : { ...meal, ...(meal.slot === 'breakfast' ? {} : { dishId: 'pho-bo', name: 'Phở bò', cost: 50_000 }) })),
  });
  equal(summarizeMenu(menu).shortage > 0, true);
  const proposal = proposed(replanMenu(menu, DISHES));
  equal(proposal.difference < 0, true);
  equal(proposal.plannedAfter <= 1_800_000, true);
  const next = applied(menu, proposal);
  deepEqual(next.meals.slice(0, 36), menu.meals.slice(0, 36));
  equal(summarizeMenu(next).shortage, 0);
});

test('cam kết chưa trả 300.000 làm phần còn lại giảm đúng 300.000', () => {
  const menu = createSpentMenu();
  const proposal = proposed(replanMenu(menu, DISHES, { committed: 300_000 }));
  equal(proposal.remaining, 1_500_000);
  equal(proposal.plannedAfter <= 1_500_000, true);
  equal(proposal.totalAfter, 1_500_000 + proposal.plannedAfter);
  equal(applied(menu, proposal).committed, 300_000);
});

// Đổi món

test('đổi món: chênh lệch bằng giá mới trừ giá cũ, chỉ một bữa đổi, tổng mới đúng', () => {
  const menu = plan();
  const meal = menu.meals.find(({ slot, dishId }) => slot === 'lunch' && dishId !== 'trung-chien');
  const proposal = proposed(swapMeal(menu, DISHES, { mealId: meal.id, dishId: 'trung-chien' }));
  deepEqual(proposal.changes, [{
    mealId: meal.id, date: meal.date, slot: 'lunch',
    before: { dishId: meal.dishId, name: meal.name, cost: meal.cost },
    after: { dishId: 'trung-chien', name: 'Cơm trứng chiên, rau luộc', cost: 20_000 },
    difference: 20_000 - meal.cost,
  }]);
  equal(proposal.difference, 20_000 - meal.cost);
  equal(proposal.totalBefore, summarizeMenu(menu).total);
  equal(proposal.totalAfter, proposal.totalBefore + proposal.difference);
  const next = applied(menu, proposal);
  equal(summarizeMenu(next).total, proposal.totalAfter);
  deepEqual(next.meals.filter(({ id }) => id !== meal.id), menu.meals.filter(({ id }) => id !== meal.id));
});

test('đổi món không nêu tên: chọn món khác, các bữa khác giữ nguyên', () => {
  const menu = plan();
  for (const meal of menu.meals.slice(0, 9)) {
    const { changes, totalAfter } = proposed(swapMeal(menu, DISHES, { mealId: meal.id }));
    deepEqual(changes.map(({ mealId }) => mealId), [meal.id]);
    equal(changes[0].after.dishId !== meal.dishId, true);
    equal(totalAfter <= 3_000_000, true);
  }
});

test('đổi sang món đắt làm vượt: xếp lại bữa khác để vẫn trong phần còn lại', () => {
  const dishes = tiny(['a', 'lunch', 20_000], ['b', 'lunch', 30_000], ['c', 'lunch', 45_000]);
  const base = plan({ budget: 70_000, days: 2, slots: ['lunch'] }, dishes);
  const menu = deepFreeze({
    ...base,
    meals: base.meals.map((meal) => ({ ...meal, dishId: 'b', name: 'b', cost: 30_000 })),
  });
  const proposal = proposed(swapMeal(menu, dishes, { mealId: menu.meals[0].id, dishId: 'c' }));
  deepEqual(proposal.changes.map(({ after }) => after.dishId), ['c', 'a']);
  deepEqual([proposal.difference, proposal.plannedAfter], [5_000, 65_000]);
});

test('đổi sang món không thể vừa: báo thiếu bao nhiêu, thực đơn giữ nguyên', () => {
  const dishes = tiny(['a', 'lunch', 20_000], ['c', 'lunch', 45_000]);
  const menu = plan({ budget: 60_000, days: 2, slots: ['lunch'] }, dishes);
  const copy = structuredClone(menu);
  deepEqual(swapMeal(menu, dishes, { mealId: menu.meals[0].id, dishId: 'c' }), { status: 'over_budget', shortage: 5_000 });
  deepEqual(menu, copy);
});

test('đổi món: từ chối bữa lạ, bữa đã ăn hoặc đã bỏ, món lạ, món đang có, món sai loại bữa', () => {
  let menu = plan();
  const [first, second, third] = menu.meals;
  menu = recordMeal(menu, { mealId: first.id, status: 'eaten', actualCost: 1, spent: 1 }).menu;
  menu = recordMeal(menu, { mealId: second.id, status: 'skipped' }).menu;
  deepEqual(swapMeal(menu, DISHES, { mealId: 'la' }), { status: 'meal_not_found' });
  for (const { id } of [first, second]) deepEqual(swapMeal(menu, DISHES, { mealId: id }), { status: 'meal_locked' });
  for (const dishId of ['la', third.dishId, 'xoi-dau']) {
    deepEqual(swapMeal(menu, DISHES, { mealId: third.id, dishId }), { status: 'dish_unavailable' });
  }
});

test('không còn món khác để đổi: no_dish', () => {
  const dishes = tiny(['a', 'lunch', 20_000]);
  const menu = plan({ budget: 60_000, days: 2, slots: ['lunch'] }, dishes);
  deepEqual(swapMeal(menu, dishes, { mealId: menu.meals[0].id }), { status: 'no_dish', slots: ['lunch'] });
});

// Đề xuất

test('bỏ đề xuất: thực đơn giữ nguyên', () => {
  const menu = plan();
  const copy = structuredClone(menu);
  proposed(swapMeal(menu, DISHES, { mealId: menu.meals[0].id }));
  proposed(replanMenu(menu, DISHES, { spent: 500_000, fresh: true }));
  deepEqual(menu, copy);
});

test('áp một đề xuất hai lần hoặc áp đề xuất cũ bị từ chối', () => {
  const menu = plan();
  const one = proposed(swapMeal(menu, DISHES, { mealId: menu.meals[0].id }));
  const two = proposed(swapMeal(menu, DISHES, { mealId: menu.meals[1].id }));
  const next = applied(menu, one);
  equal(next.version, menu.version + 1);
  for (const proposal of [one, two]) deepEqual(applyMenuProposal(next, proposal), { status: 'stale_proposal' });
  const recorded = recordMeal(menu, { mealId: menu.meals[1].id, status: 'skipped' }).menu;
  deepEqual(applyMenuProposal(recorded, two), { status: 'stale_proposal' });
});

test('đề xuất không khớp thực đơn hoặc vượt phần còn lại bị từ chối', () => {
  const menu = plan();
  const proposal = structuredClone(proposed(swapMeal(menu, DISHES, { mealId: menu.meals[0].id })));
  const edit = (change) => { const copy = structuredClone(proposal); change(copy); return copy; };
  throws(() => applyMenuProposal(menu, edit((p) => { p.changes[0].before.cost += 1; })), /không khớp/);
  throws(() => applyMenuProposal(menu, edit((p) => { p.changes[0].before.dishId = 'la'; })), /không khớp/);
  throws(() => applyMenuProposal(menu, edit((p) => { p.changes[0].mealId = 'la'; })), /không thuộc/);
  throws(() => applyMenuProposal(menu, edit((p) => { p.changes[0].after.cost = 3_000_000; })), /vượt/);
  const locked = {
    ...menu, meals: menu.meals.map((meal, n) => (n === 0 ? { ...meal, status: 'eaten', actualCost: 0 } : meal)),
  };
  throws(() => applyMenuProposal(locked, proposal), /không khớp/);
});

// Ghi bữa ăn

test('ghi bữa đã ăn đắt hơn dự kiến: không trừ hai lần, chỉ bữa sau được xếp lại', () => {
  const menu = plan();
  const [meal] = menu.meals;
  const { status, menu: next } = recordMeal(menu, { mealId: meal.id, status: 'eaten', actualCost: 90_000, spent: 90_000 });
  equal(status, 'recorded');
  deepEqual(next.meals[0], { ...meal, status: 'eaten', actualCost: 90_000 });
  deepEqual(next.meals.slice(1), menu.meals.slice(1));
  const { spent, remaining, planned, total: all, days } = summarizeMenu(next);
  deepEqual([spent, remaining, planned], [90_000, 2_910_000, total(menu.meals) - meal.cost]);
  equal(all, 90_000 + planned);
  equal(days[0].cost, 90_000 + total(menu.meals.slice(1, 3)));
  const proposal = proposed(replanMenu(deepFreeze(next), DISHES));
  equal(proposal.changes.every(({ mealId }) => mealId !== meal.id), true);
  equal(proposal.totalAfter <= 3_000_000, true);
});

test('ghi bữa đã bỏ: giữ trong lịch sử, chi phí 0, không xếp lại', () => {
  const menu = plan();
  const { menu: next } = recordMeal(menu, { mealId: menu.meals[2].id, status: 'skipped' });
  deepEqual(next.meals[2], { ...menu.meals[2], status: 'skipped', actualCost: 0 });
  deepEqual(applied(deepFreeze(next), proposed(replanMenu(next, DISHES, { fresh: true }))).meals[2], next.meals[2]);
});

test('ghi bữa ăn khi đã vượt ngân sách vẫn được; xếp lại báo thiếu', () => {
  const menu = plan({ days: 2, budget: 200_000 });
  const { status, menu: next } = recordMeal(menu, {
    mealId: menu.meals[0].id, status: 'eaten', actualCost: 180_000, spent: 180_000,
  });
  equal(status, 'recorded');
  equal(summarizeMenu(next).shortage > 0, true);
  // Năm bữa còn lại rẻ nhất: một bữa sáng 10.000, bốn bữa chính 20.000.
  deepEqual(replanMenu(next, DISHES), { status: 'over_budget', shortage: 70_000 });
});

test('ghi bữa ăn: từ chối ghi lại, bữa lạ, tổng đã chi nhỏ hơn chi phí các bữa, số sai', () => {
  const menu = plan();
  const record = (change) => recordMeal(menu, { mealId: menu.meals[0].id, status: 'eaten', ...change });
  deepEqual(record({ mealId: 'la' }), { status: 'meal_not_found' });
  deepEqual(record({ actualCost: 20_000, spent: 19_999 }), { status: 'spent_too_low' });
  deepEqual(record({ actualCost: 20_000 }), { status: 'spent_too_low' });
  const { menu: next } = record({ actualCost: 20_000, spent: 25_000 });
  equal(next.spent, 25_000);
  deepEqual(recordMeal(next, { mealId: menu.meals[0].id, status: 'skipped' }), { status: 'meal_locked' });
  deepEqual(
    recordMeal(next, { mealId: menu.meals[1].id, status: 'eaten', actualCost: 5_001 }), { status: 'spent_too_low' },
  );
  throws(() => record({ status: 'planned' }), /Trạng thái/);
  throws(() => record({ status: 'skipped', actualCost: 1, spent: 1 }), /không có chi phí/);
  for (const actualCost of [-1, 1.5, NaN, '1']) throws(() => record({ actualCost }), /VND nguyên/);
  throws(() => record({ spent: -1 }), /VND nguyên/);
  throws(() => record({ committed: -1 }), /VND nguyên/);
});

// Không lập được

test('đúng bằng tổng rẻ nhất thì lập được, thiếu 1 đồng thì báo thiếu 1', () => {
  const least = 30 * (10_000 + 20_000 + 20_000);
  equal(summarizeMenu(plan({ budget: least })).total, least);
  deepEqual(planMenu(input({ budget: least - 1 }), DISHES), { status: 'over_budget', shortage: 1 });
});

test('thiếu tính cả số đã chi và cam kết, kể cả khi đã chi vượt ngân sách', () => {
  const base = { days: 1, budget: 100_000 };
  deepEqual(planMenu(input({ ...base, spent: 60_000 }), DISHES), { status: 'over_budget', shortage: 10_000 });
  deepEqual(planMenu(input({ ...base, committed: 60_000 }), DISHES), { status: 'over_budget', shortage: 10_000 });
  deepEqual(planMenu(input({ ...base, spent: 150_000 }), DISHES), { status: 'over_budget', shortage: 100_000 });
  deepEqual(planMenu(input({ ...base, budget: 0 }), DISHES), { status: 'over_budget', shortage: 50_000 });
});

test('danh mục không có món cho bữa: no_dish nêu bữa, không đưa số thiếu', () => {
  const dishes = DISHES.filter(({ slots }) => slots.includes('lunch'));
  deepEqual(planMenu(input(), dishes), { status: 'no_dish', slots: ['breakfast'] });
  deepEqual(planMenu(input({ avoid: { dishes: ['a'] }, slots: ['lunch'] }), tiny(['a', 'lunch', 1])), {
    status: 'no_dish', slots: ['lunch'],
  });
  deepEqual(planMenu(input(), []), { status: 'no_dish', slots: [...MEAL_SLOTS] });
});

// Đa dạng

test('đa dạng: 3.000.000 cho 30 ngày không lặp món trong ngày hay ngày liền kề', () => {
  const { meals } = plan();
  for (const [n, meal] of meals.entries()) {
    const near = meals.slice(n + 1).filter(({ date }) => date <= addDays(meal.date, 1));
    equal(near.some(({ dishId }) => dishId === meal.dishId), false, `${meal.id} ${meal.dishId}`);
  }
});

test('đa dạng: dùng ít nhất 20 món khác nhau, không món nào quá 8 lần', () => {
  const uses = Map.groupBy(plan().meals, ({ dishId }) => dishId);
  equal(uses.size >= 20, true, `${uses.size} món`);
  equal(Math.max(...[...uses.values()].map(({ length }) => length)) <= 8, true,
    [...uses].map(([id, { length }]) => `${id}:${length}`).join(' '));
});

test('đa dạng: nửa sau của kỳ không bị dồn về món rẻ nhất', () => {
  const { meals } = plan();
  const [first, last] = [total(meals.slice(0, 45)), total(meals.slice(45))];
  equal(Math.abs(first - last) <= 300_000, true, `${first} và ${last}`);
});

test('đa dạng: đổi món tránh món của ngày liền kề, kể cả bữa đã ăn', () => {
  const dishes = tiny(['a', 'lunch', 10], ['b', 'lunch', 10], ['c', 'lunch', 10], ['d', 'lunch', 10]);
  const base = plan({ budget: 1_000, days: 3, slots: ['lunch'] }, dishes);
  const ids = ['a', 'b', 'c'];
  const menu = deepFreeze({
    ...base,
    spent: 10,
    meals: base.meals.map((meal, n) => ({
      ...meal, dishId: ids[n], name: ids[n], ...(n === 0 ? { status: 'eaten', actualCost: 10 } : {}),
    })),
  });
  equal(proposed(swapMeal(menu, dishes, { mealId: menu.meals[1].id })).changes[0].after.dishId, 'd');
});

test('xếp lại đổi ít nhất: phần còn lại đủ thì không đổi bữa nào', () => {
  const menu = plan();
  const spare = 3_000_000 - summarizeMenu(menu).total;
  deepEqual(proposed(replanMenu(menu, DISHES, { committed: spare })).changes, []);
  const tight = proposed(replanMenu(menu, DISHES, { committed: spare + 20_000 }));
  equal(tight.changes.length > 0 && tight.changes.length < 45, true, `${tight.changes.length} bữa đổi`);
});

/** Món của từng ngày khi mỗi ngày một bữa trưa. */
const lunches = (budget, days, dishes) => plan({ budget, days, slots: ['lunch'] }, dishes)
  .meals.map(({ dishId }) => dishId);

test('thứ tự ưu tiên: tránh lặp ngày liền kề trước nhịp chi', () => {
  deepEqual(lunches(55, 3, tiny(['a', 'lunch', 10], ['c', 'lunch', 35])), ['a', 'c', 'a']);
});

test('thứ tự ưu tiên: không ăn lấn quá xa nhịp chi chỉ để có món mới', () => {
  deepEqual(lunches(131, 4, tiny(['a', 'lunch', 10], ['b', 'lunch', 10], ['x', 'lunch', 101])), ['a', 'b', 'a', 'x']);
});

test('thứ tự ưu tiên: chọn món gần nhịp chi đều, không chọn món rẻ nhất', () => {
  deepEqual(lunches(50, 1, tiny(['a', 'lunch', 10], ['b', 'lunch', 50])), ['b']);
});

test('thứ tự ưu tiên: ngoài vòng gần đây thì chọn món ít dùng nhất cả kỳ', () => {
  const dishes = tiny(...'abcdefgh'.split('').map((id) => [id, 'lunch', 10]));
  equal(new Set(lunches(80, 8, dishes)).size, 8);
});

test('xếp lại từ đầu khác với đổi ít nhất', () => {
  const dishes = tiny(['a', 'lunch', 10], ['b', 'lunch', 10], ['c', 'lunch', 10]);
  const base = plan({ budget: 30, days: 3, slots: ['lunch'] }, dishes);
  const menu = deepFreeze({ ...base, meals: base.meals.map((meal) => ({ ...meal, dishId: 'a', name: 'a' })) });
  deepEqual(proposed(replanMenu(menu, dishes)).changes, []);
  const { changes } = proposed(replanMenu(menu, dishes, { fresh: true }));
  deepEqual(changes.map(({ after }) => after.dishId), ['b', 'c']);
});

test('bữa đã bỏ không nằm trong phần chưa thực hiện', () => {
  const menu = plan();
  const { menu: next } = recordMeal(menu, { mealId: menu.meals[2].id, status: 'skipped' });
  const planned = total(menu.meals) - menu.meals[2].cost;
  equal(summarizeMenu(next).planned, planned);
  equal(proposed(replanMenu(next, DISHES)).plannedBefore, planned);
});

test('áp đề xuất: số đã chi và cam kết mới đi vào tổng', () => {
  const menu = plan();
  const proposal = proposed(replanMenu(menu, DISHES, { spent: 900_000, committed: 200_000 }));
  const next = applied(menu, proposal);
  deepEqual([next.spent, next.committed, summarizeMenu(next).remaining], [900_000, 200_000, 1_900_000]);
  equal(summarizeMenu(next).total, 1_100_000 + proposal.plannedAfter);
  equal(summarizeMenu(next).total, proposal.totalAfter);
});

test('danh mục sai bị từ chối cả khi đổi món và xếp lại', () => {
  const menu = plan();
  const bad = [...DISHES, DISHES[0]];
  throws(() => replanMenu(menu, bad), /trùng/);
  throws(() => swapMeal(menu, bad, { mealId: menu.meals[0].id }), /trùng/);
});

// Giá và danh mục thay đổi

test('giá món đổi: xếp lại nêu giá mới và tổng mới', () => {
  const dishes = tiny(['a', 'lunch', 20_000]);
  const menu = plan({ budget: 60_000, days: 2, slots: ['lunch'] }, dishes);
  const proposal = proposed(replanMenu(menu, tiny(['a', 'lunch', 25_000])));
  deepEqual(proposal.changes.map(({ before, after, difference }) => [before.cost, after.cost, difference]),
    [[20_000, 25_000, 5_000], [20_000, 25_000, 5_000]]);
  deepEqual([proposal.plannedAfter, proposal.totalAfter], [50_000, 50_000]);
});

test('món bị bỏ khỏi danh mục: chỉ bữa dùng món đó đổi', () => {
  const menu = plan();
  const { dishId } = menu.meals[1];
  const { changes } = proposed(replanMenu(menu, DISHES.filter(({ id }) => id !== dishId)));
  deepEqual(changes.map(({ mealId }) => mealId), menu.meals.filter((m) => m.dishId === dishId).map(({ id }) => id));
});

// Biên

test('nhiều người: giá bữa nhân số người, tổng vẫn trong ngân sách', () => {
  const menu = plan({ people: 3, budget: 9_000_000 });
  for (const { dishId, cost } of menu.meals) equal(cost, dishOf(dishId).price * 3);
  equal(summarizeMenu(menu).total <= 9_000_000, true);
  deepEqual(planMenu(input({ people: 20, days: 1, budget: 999_999 }), DISHES), { status: 'over_budget', shortage: 1 });
});

test('1 ngày, 31 ngày, qua tháng và qua năm', () => {
  equal(plan({ days: 1 }).meals.length, 3);
  const menu = plan({ days: 31, startDate: '2026-12-15', budget: 3_200_000 });
  equal(menu.meals.length, 93);
  equal(menu.meals.at(-1).date, '2027-01-14');
  deepEqual([addDays('2028-02-28', 1), addDays('2026-12-31', 1), addDays('2027-01-01', -1)],
    ['2028-02-29', '2027-01-01', '2026-12-31']);
});

test('chọn bữa: giữ thứ tự sáng, trưa, tối, chỉ lập bữa được chọn', () => {
  deepEqual(plan({ days: 1, slots: ['dinner', 'breakfast'] }).meals.map(({ slot }) => slot), ['breakfast', 'dinner']);
});

test('đầu vào sai bị từ chối', () => {
  for (const key of ['budget', 'spent', 'committed']) {
    for (const value of [-1, 1.5, NaN, '1']) {
      throws(() => planMenu(input({ [key]: value }), DISHES), /VND nguyên/);
    }
  }
  for (const key of ['budget', 'committed']) {
    throws(() => planMenu(input({ [key]: 1_000_000_001 }), DISHES), /VND nguyên/);
  }
  throws(() => planMenu(input({ spent: Number.MAX_SAFE_INTEGER + 1 }), DISHES), /VND nguyên/);
  for (const value of [0, -1, 1.5, 32, NaN, '3']) throws(() => planMenu(input({ days: value }), DISHES), /Số ngày/);
  for (const value of [0, -1, 1.5, 21, NaN]) throws(() => planMenu(input({ people: value }), DISHES), /Số người/);
  throws(() => planMenu(input({ startDate: '2026-02-30' }), DISHES), /Ngày không hợp lệ/);
  for (const slots of [[], ['lunch', 'lunch'], ['brunch']]) {
    throws(() => planMenu(input({ slots }), DISHES), /bữa không hợp lệ/);
  }
  for (const change of [{ spent: -1 }, { committed: 1.5 }]) {
    throws(() => replanMenu(plan(), DISHES, change), /VND nguyên/);
  }
});

test('tổng thực chi trong kỳ có thể vượt giới hạn của một khoản nhập', () => {
  const result = planMenu(input({ spent: 1_000_000_001 }), DISHES);
  equal(result.status, 'over_budget');
  equal(result.shortage > 0, true);
});

test('danh mục sai bị từ chối', () => {
  const base = { id: 'a', name: 'A', slots: ['lunch'], price: 1, ingredients: [], source: 'home' };
  for (const [change, pattern] of [
    [{ id: '' }, /Mã món/], [{ name: '' }, /thiếu tên/], [{ slots: [] }, /loại bữa/], [{ slots: ['brunch'] }, /loại bữa/],
    [{ price: 0 }, /lớn hơn 0/], [{ price: 1.5 }, /VND nguyên/], [{ price: -1 }, /VND nguyên/],
    [{ ingredients: [''] }, /nguyên liệu/],
  ]) throws(() => planMenu(input(), [{ ...base, ...change }]), pattern);
  throws(() => planMenu(input(), [base, base]), /trùng/);
});

test('danh mục mẫu: mã duy nhất, đủ món cho mỗi bữa', () => {
  equal(new Set(DISHES.map(({ id }) => id)).size, DISHES.length);
  for (const slot of MEAL_SLOTS) equal(DISHES.filter(({ slots }) => slots.includes(slot)).length >= 10, true);
});

// Tính chất

test('cùng đầu vào cho cùng kết quả, không phụ thuộc thứ tự danh mục', () => {
  const menu = plan({ likes: { ingredients: ['nấm'] }, avoid: { ingredients: ['cua'] } });
  deepEqual(plan({ likes: { ingredients: ['nấm'] }, avoid: { ingredients: ['cua'] } }, [...DISHES].reverse()), menu);
});

test('không giữ tham chiếu tới đầu vào', () => {
  const source = structuredClone(input({ avoid: { ingredients: ['cua'] } }));
  const { menu } = planMenu(source, DISHES);
  source.avoid.ingredients.push('gạo');
  source.slots.pop();
  deepEqual([menu.avoid.ingredients, menu.slots], [['cua'], [...MEAL_SLOTS]]);
});

test('tổng không bao giờ vượt, qua nhiều bộ ngân sách, số ngày, số người', () => {
  let planned = 0;
  for (let n = 0; n < 120; n += 1) {
    const days = 1 + (n * 7) % 31;
    const people = 1 + (n % 4);
    const budget = Math.min(1_000_000_000, days * people * (45_000 + (n * 3_571) % 90_000));
    const spent = (n * 13_337) % 60_000;
    const committed = (n * 7_919) % 40_000;
    const result = planMenu(input({ days, people, budget, spent, committed }), DISHES);
    const least = days * people * 50_000;
    if (least > budget - spent - committed) {
      deepEqual(result, { status: 'over_budget', shortage: least - (budget - spent - committed) });
      continue;
    }
    planned += 1;
    equal(result.status, 'planned');
    equal(summarizeMenu(result.menu).total <= budget, true);
    const again = replanMenu(result.menu, DISHES, { spent: spent + 10_000 });
    if (again.status === 'proposed') equal(again.proposal.totalAfter <= budget, true);
    else deepEqual(again, { status: 'over_budget', shortage: least + spent + 10_000 + committed - budget });
  }
  equal(planned > 60 && planned < 120, true, `${planned} bộ lập được`);
});

test('đối chiếu vét cạn bài toán nhỏ: lập được và số thiếu luôn đúng', () => {
  const prices = [[7, 11, 13], [5, 9], [6, 10, 17]];
  const dishes = tiny(...prices.flatMap((row, s) => row.map((price, n) => [`${MEAL_SLOTS[s]}-${n}`, MEAL_SLOTS[s], price])));
  const sums = [0];
  let all = sums;
  for (let day = 0; day < 2; day += 1) {
    for (const row of prices) all = all.flatMap((value) => row.map((price) => value + price));
  }
  for (let budget = 0; budget <= 90; budget += 1) {
    const result = planMenu(input({ budget, days: 2 }), dishes);
    const possible = all.some((value) => value <= budget);
    equal(result.status, possible ? 'planned' : 'over_budget', `ngân sách ${budget}`);
    if (possible) equal(all.includes(summarizeMenu(result.menu).total), true);
    else equal(result.shortage, Math.min(...all) - budget);
  }
});
