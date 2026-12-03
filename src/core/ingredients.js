/** @import { Dish, IngredientEstimate, Menu } from './types.js' */

const compare = (a, b) => a.localeCompare(b, 'vi');

/** Định lượng của một món phải dùng đúng tên nguyên liệu của món, số nguyên dương, có đơn vị. */
function assertPortion(dish, portion) {
  const [name, amount, unit] = portion;
  if (!dish.ingredients.includes(name)) throw new TypeError(`Món ${dish.id}: định lượng cho nguyên liệu lạ ${name}`);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError(`Món ${dish.id}: định lượng phải là số nguyên dương`);
  if (typeof unit !== 'string' || unit === '') throw new TypeError(`Món ${dish.id}: thiếu đơn vị`);
}

/**
 * Ước tính nguyên liệu cho các bữa tự nấu chưa thực hiện: định lượng một khẩu phần nhân số người, cộng các
 * dòng cùng tên và cùng đơn vị. Bữa mua ngoài không tính. Bữa tự nấu mà món chưa có định lượng (hoặc không còn
 * trong danh mục) được liệt kê riêng, không cộng vào tổng. Chỉ đọc; không theo dõi tồn kho.
 *
 * @param {Pick<Menu, 'meals' | 'people'>} menu
 * @param {Dish[]} dishes
 * @param {Record<string, [string, number, string][]>} portions  Định lượng một khẩu phần theo mã món
 * @returns {IngredientEstimate}
 */
export function estimateIngredients({ meals, people }, dishes, portions) {
  const byId = new Map(dishes.map((dish) => [dish.id, dish]));
  const totals = new Map();
  const missing = new Map();
  let cooked = 0;
  let counted = 0;
  let outside = 0;
  for (const meal of meals) {
    if (meal.status !== 'planned') continue;
    const dish = byId.get(meal.dishId);
    if (dish?.source === 'out') {
      outside += 1;
      continue;
    }
    cooked += 1;
    const list = dish && Object.hasOwn(portions, dish.id) ? portions[dish.id] : null;
    if (!list) {
      const entry = missing.get(meal.dishId) ?? { dishId: meal.dishId, name: meal.name, meals: 0 };
      entry.meals += 1;
      missing.set(meal.dishId, entry);
      continue;
    }
    counted += 1;
    for (const portion of list) {
      assertPortion(dish, portion);
      const [name, amount, unit] = portion;
      const key = JSON.stringify([name, unit]);
      const total = totals.get(key) ?? { name, unit, amount: 0, meals: 0 };
      total.amount += amount * people;
      total.meals += 1;
      if (!Number.isSafeInteger(total.amount)) throw new RangeError('Tổng nguyên liệu quá lớn');
      totals.set(key, total);
    }
  }
  return {
    people,
    cookedMeals: cooked,
    countedMeals: counted,
    outsideMeals: outside,
    items: [...totals.values()].sort((a, b) => compare(a.name, b.name) || compare(a.unit, b.unit)),
    missing: [...missing.values()].sort((a, b) => compare(a.name, b.name)),
  };
}
