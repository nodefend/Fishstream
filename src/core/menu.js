/** @import { Dish, DishFilter, Meal, Menu, MenuInput, MenuProposal } from './types.js' */
import { addDays, toUtcDay } from './dates.js';
import { effectiveTransactions, FOOD_CATEGORY } from './ledger.js';
import { assertVnd } from './money.js';

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner'];
export const MAX_MENU_DAYS = 31;
export const MAX_PEOPLE = 20;
/** Số ngày trước và sau được xét khi đếm lặp món. */
const RECENT_DAYS = 6;

const sum = (numbers) => numbers.reduce((total, value) => total + value, 0);

function assertCount(value, max, label) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new RangeError(`${label} phải là số nguyên từ 1 đến ${max}`);
  }
}

// Tổng sổ có thể vượt giới hạn nhập của một giao dịch.
function assertSpent(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Số đã chi phải là VND nguyên không âm');
}

/** @param {Dish[]} dishes */
function assertDishes(dishes) {
  const ids = new Set();
  for (const { id, name, slots, price, ingredients } of dishes) {
    if (typeof id !== 'string' || id === '' || ids.has(id)) throw new TypeError('Mã món rỗng hoặc trùng');
    ids.add(id);
    if (typeof name !== 'string' || name === '') throw new TypeError(`Món ${id} thiếu tên`);
    if (slots.length === 0 || slots.some((slot) => !MEAL_SLOTS.includes(slot))) {
      throw new TypeError(`Món ${id} sai loại bữa`);
    }
    assertVnd(price, `Giá món ${id}`);
    if (price === 0) throw new RangeError(`Giá món ${id} phải lớn hơn 0`);
    if (ingredients.some((name_) => typeof name_ !== 'string' || name_ === '')) {
      throw new TypeError(`Món ${id} sai nguyên liệu`);
    }
  }
}

/** Chép và điền giá trị mặc định. @param {MenuInput} input */
function readInput({
  budget, spent = 0, committed = 0, startDate, days, people, slots, likes = {}, avoid = {},
}) {
  assertVnd(budget, 'Ngân sách ăn');
  assertSpent(spent);
  assertVnd(committed, 'Cam kết chưa trả');
  assertCount(days, MAX_MENU_DAYS, 'Số ngày');
  assertCount(people, MAX_PEOPLE, 'Số người');
  if (slots.length === 0 || new Set(slots).size !== slots.length
    || slots.some((slot) => !MEAL_SLOTS.includes(slot))) throw new TypeError('Danh sách bữa không hợp lệ');
  const copy = ({ dishes = [], ingredients = [] }) => ({ dishes: [...dishes], ingredients: [...ingredients] });
  return {
    budget, spent, committed, startDate, days, people,
    slots: MEAL_SLOTS.filter((slot) => slots.includes(slot)),
    likes: copy(likes),
    avoid: copy(avoid),
  };
}

/** Tên sở thích hoặc cần tránh không có trong danh mục. Không được lặng lẽ bỏ qua. */
function findUnknown({ likes, avoid }, dishes) {
  const ids = new Set(dishes.map(({ id }) => id));
  const ingredients = new Set(dishes.flatMap((dish) => dish.ingredients));
  return [...new Set([likes, avoid].flatMap((filter) => [
    ...filter.dishes.filter((id) => !ids.has(id)),
    ...filter.ingredients.filter((name) => !ingredients.has(name)),
  ]))];
}

/** @param {Dish} dish @param {DishFilter} filter */
const matches = (dish, filter) => filter.dishes.includes(dish.id)
  || dish.ingredients.some((name) => filter.ingredients.includes(name));

const isAllowed = (menu, dish, slot) => dish.slots.includes(slot) && !matches(dish, menu.avoid);
const costOf = (menu, dish) => dish.price * menu.people;
const remainingOf = ({ budget, spent, committed }) => budget - spent - committed;

/** Món của bữa, dạng dùng chung cho thực đơn và đề xuất. */
const asChoice = (menu, dish) => ({ dishId: dish.id, name: dish.name, cost: costOf(menu, dish) });

/**
 * Chọn món cho các bữa trong open, theo thứ tự ngày, không vượt limit. Mỗi lần chọn đều chừa đủ tiền cho
 * phương án rẻ nhất của các bữa sau, nên có thực đơn trong limit thì luôn tìm được.
 *
 * @param {Menu} menu
 * @param {{meal: Meal, candidates: Dish[], keepId?: string}[]} open
 * @param {{date: string, dishId: string}[]} fixed  Bữa giữ nguyên, để tránh lặp với chúng
 */
function fill(menu, open, fixed, limit) {
  const empty = open.filter(({ candidates }) => candidates.length === 0);
  if (empty.length > 0) return { status: 'no_dish', slots: [...new Set(empty.map(({ meal }) => meal.slot))] };

  const cheapest = open.map(({ candidates }) => Math.min(...candidates.map((dish) => costOf(menu, dish))));
  let reserve = sum(cheapest);
  if (reserve > limit) return { status: 'over_budget', shortage: reserve - limit };

  const placed = fixed.map(({ date, dishId }) => ({ day: toUtcDay(date), dishId }));
  const choices = new Map();
  let left = limit;
  open.forEach(({ meal, candidates, keepId }, index) => {
    // Phần dư sau khi chừa phương án rẻ nhất, chia đều cho các bữa còn lại.
    const extra = Math.floor((left - reserve) / (open.length - index));
    reserve -= cheapest[index];
    const pace = cheapest[index] + extra;
    const day = toUtcDay(meal.date);

    const rank = (dish) => {
      const cost = costOf(menu, dish);
      const gaps = placed.filter(({ dishId }) => dishId === dish.id).map((other) => Math.abs(other.day - day));
      return [
        gaps.some((gap) => gap <= 1) ? 1 : 0, // trùng trong ngày hoặc ngày liền kề
        cost > pace + extra ? 1 : 0, // ăn lấn quá xa nhịp chi đều
        dish.id === keepId ? 0 : 1, // xếp lại thì đổi ít nhất có thể
        gaps.filter((gap) => gap <= RECENT_DAYS).length,
        matches(dish, menu.likes) ? 0 : 1,
        Math.abs(cost - pace),
        gaps.length,
      ];
    };
    const best = candidates
      .filter((dish) => costOf(menu, dish) <= left - reserve)
      .map((dish) => ({ dish, rank: rank(dish) }))
      .reduce((a, b) => {
        const differs = a.rank.findIndex((value, n) => value !== b.rank[n]);
        if (differs === -1) return a.dish.id < b.dish.id ? a : b;
        return a.rank[differs] < b.rank[differs] ? a : b;
      }).dish;

    choices.set(meal.id, best);
    placed.push({ day, dishId: best.id });
    left -= costOf(menu, best);
  });
  return { status: 'filled', choices };
}

/** Thực đơn cho cả kỳ. Trần là tổng kỳ, không có trần theo ngày. @param {MenuInput} input @param {Dish[]} dishes */
export function planMenu(input, dishes) {
  assertDishes(dishes);
  const menu = { ...readInput(input), version: 1 };
  const terms = findUnknown(menu, dishes);
  if (terms.length > 0) return { status: 'unknown_terms', terms };

  const meals = Array.from({ length: menu.days }, (_, n) => addDays(menu.startDate, n))
    .flatMap((date) => menu.slots.map((slot) => ({ id: `${date}:${slot}`, date, slot })));
  const open = meals.map((meal) => ({
    meal, candidates: dishes.filter((dish) => isAllowed(menu, dish, meal.slot)),
  }));
  const result = fill(menu, open, [], remainingOf(menu));
  if (result.status !== 'filled') return result;
  return {
    status: 'planned',
    menu: {
      ...menu,
      meals: meals.map((meal) => ({
        ...meal, status: 'planned', ...asChoice(menu, result.choices.get(meal.id)), actualCost: null,
      })),
    },
  };
}

const plannedOf = (meals) => meals.filter(({ status }) => status === 'planned');

/**
 * Đề xuất cho các bữa chưa thực hiện. Giữ các bữa khác nếu vẫn trong phần còn lại; vượt thì xếp lại.
 * target là bữa người dùng muốn đổi: chọn đúng dishId, hoặc món khác món đang có.
 */
function propose(menu, dishes, { spent, committed, fresh = false, target = null, scope = null }) {
  assertDishes(dishes);
  assertSpent(spent);
  assertVnd(committed, 'Cam kết chưa trả');
  const terms = findUnknown(menu, dishes);
  if (terms.length > 0) return { status: 'unknown_terms', terms };

  const next = { ...menu, spent, committed };
  const limit = scope?.limit ?? remainingOf(next);
  const allPlanned = plannedOf(menu.meals);
  const planned = scope ? allPlanned.filter(({ id }) => scope.mealIds.has(id)) : allPlanned;
  const fixed = menu.meals.filter(({ id, status }) => (
    status === 'eaten' || (scope && status === 'planned' && !scope.mealIds.has(id))
  ));
  const entries = planned.map((meal) => {
    const candidates = dishes.filter((dish) => isAllowed(menu, dish, meal.slot));
    if (meal.id !== target?.mealId) return { meal, candidates, kept: candidates.find(({ id }) => id === meal.dishId) };
    return {
      meal,
      kept: undefined,
      candidates: candidates.filter(({ id }) => (target.dishId ? id === target.dishId : id !== meal.dishId)),
    };
  });

  let choices = null;
  if (!fresh) {
    // Trước hết chỉ chọn món cho bữa cần đổi hoặc món không còn dùng được.
    const keep = entries.filter(({ kept }) => kept);
    const result = fill(
      menu,
      entries.filter(({ kept }) => !kept),
      [...fixed, ...keep.map(({ meal }) => meal)],
      limit - sum(keep.map(({ kept }) => costOf(menu, kept))),
    );
    if (result.status === 'filled') {
      choices = new Map([...keep.map(({ meal, kept }) => [meal.id, kept]), ...result.choices]);
    }
  }
  if (!choices) {
    const open = entries.map(({ meal, candidates, kept }) => (
      { meal, candidates, keepId: fresh ? undefined : kept?.id }
    ));
    const result = fill(menu, open, fixed, limit);
    if (result.status !== 'filled') return result;
    choices = result.choices;
  }

  const plannedBefore = sum(allPlanned.map(({ cost }) => cost));
  const changes = planned.flatMap(({ id, date, slot, dishId, name, cost }) => {
    const before = { dishId, name, cost };
    const after = asChoice(menu, choices.get(id));
    return dishId === after.dishId && cost === after.cost
      ? [] : [{ mealId: id, date, slot, before, after, difference: after.cost - cost }];
  });
  const difference = sum(changes.map((change) => change.difference));
  const plannedAfter = plannedBefore + difference;
  return {
    status: 'proposed',
    /** @type {MenuProposal} */
    proposal: {
      baseVersion: menu.version,
      spent,
      committed,
      changes,
      difference,
      plannedBefore,
      plannedAfter,
      totalBefore: menu.spent + menu.committed + plannedBefore,
      totalAfter: spent + committed + plannedAfter,
      remaining: remainingOf(next),
    },
  };
}

/** Xếp lại các bữa chưa thực hiện theo số đã chi mới. fresh: chọn lại từ đầu thay vì đổi ít nhất. */
export function replanMenu(menu, dishes, { spent = menu.spent, committed = menu.committed, fresh = false, scope = null } = {}) {
  return propose(menu, dishes, { spent, committed, fresh, scope });
}

/** Đổi món một bữa chưa thực hiện. Không nêu dishId thì chọn món khác. */
export function swapMeal(menu, dishes, { mealId, dishId = null }) {
  const meal = menu.meals.find(({ id }) => id === mealId);
  if (!meal) return { status: 'meal_not_found' };
  if (meal.status !== 'planned') return { status: 'meal_locked' };
  if (dishId !== null) {
    const dish = dishes.find(({ id }) => id === dishId);
    if (!dish || dishId === meal.dishId || !isAllowed(menu, dish, meal.slot)) return { status: 'dish_unavailable' };
  }
  return propose(menu, dishes, { spent: menu.spent, committed: menu.committed, target: { mealId, dishId } });
}

/**
 * Ghi bữa đã ăn hoặc đã bỏ. Đây là việc đã xảy ra nên luôn ghi được, kể cả khi vượt ngân sách; xếp lại các
 * bữa sau là đề xuất riêng (replanMenu). spent là tổng đã chi sau bữa này, không cộng thêm actualCost.
 */
export function recordMeal(menu, { mealId, status, actualCost = 0, spent = menu.spent, committed = menu.committed }) {
  if (status !== 'eaten' && status !== 'skipped') throw new TypeError('Trạng thái bữa không hợp lệ');
  assertVnd(actualCost, 'Chi phí bữa ăn');
  assertSpent(spent);
  assertVnd(committed, 'Cam kết chưa trả');
  if (status === 'skipped' && actualCost !== 0) throw new RangeError('Bữa đã bỏ không có chi phí');
  const meal = menu.meals.find(({ id }) => id === mealId);
  if (!meal) return { status: 'meal_not_found' };
  if (meal.status !== 'planned') return { status: 'meal_locked' };
  const meals = menu.meals.map((current) => (
    current.id === mealId ? { ...current, status, actualCost } : { ...current }
  ));
  if (sum(meals.map((current) => current.actualCost ?? 0)) > spent) return { status: 'spent_too_low' };
  return { status: 'recorded', menu: { ...menu, version: menu.version + 1, spent, committed, meals } };
}

/** Áp dụng đúng đề xuất đã xem. Đề xuất của phiên bản cũ bị từ chối. @param {Menu} menu @param {MenuProposal} proposal */
export function applyMenuProposal(menu, proposal, scope = null) {
  if (proposal.baseVersion !== menu.version) return { status: 'stale_proposal' };
  if (scope && proposal.changes.some(({ mealId }) => !scope.mealIds.has(mealId))) {
    return { status: 'stale_proposal' };
  }
  const changes = new Map(proposal.changes.map((change) => [change.mealId, change]));
  const meals = menu.meals.map((meal) => {
    const change = changes.get(meal.id);
    if (!change) return { ...meal };
    if (meal.status !== 'planned' || meal.dishId !== change.before.dishId || meal.cost !== change.before.cost) {
      throw new Error(`Đề xuất không khớp bữa ${meal.id}`);
    }
    changes.delete(meal.id);
    return { ...meal, ...change.after };
  });
  if (changes.size > 0) throw new Error('Đề xuất có bữa không thuộc thực đơn');
  if (scope && sum(meals.filter(({ id }) => scope.mealIds.has(id)).map(({ cost }) => cost)) > scope.limit) {
    return { status: 'stale_proposal' };
  }
  const next = {
    ...menu, version: menu.version + 1, spent: proposal.spent, committed: proposal.committed, meals,
  };
  if (summarizeMenu(next).planned > remainingOf(next)) throw new RangeError('Đề xuất vượt phần còn lại');
  return { status: 'applied', menu: next };
}

/** Số tổng của thực đơn. Chi phí bữa đã ăn nằm trong spent nên không cộng lần nữa. @param {Menu} menu */
export function summarizeMenu(menu) {
  const planned = sum(plannedOf(menu.meals).map(({ cost }) => cost));
  const total = menu.spent + menu.committed + planned;
  const dates = [...new Set(menu.meals.map(({ date }) => date))];
  return {
    budget: menu.budget,
    spent: menu.spent,
    committed: menu.committed,
    remaining: remainingOf(menu),
    planned,
    total,
    shortage: Math.max(0, total - menu.budget),
    days: dates.map((date) => ({
      date,
      cost: sum(menu.meals.filter((meal) => meal.date === date).map((meal) => meal.actualCost ?? meal.cost)),
    })),
  };
}

/**
 * Chỉ lấy khoản chi Ăn uống còn hiệu lực trong kỳ, tính cả ngày đầu và ngày cuối. Giao dịch đã đảo không tính;
 * bản sửa tính theo ngày và danh mục mới.
 */
export function foodExpenses(transactions, { startDate, days }) {
  const endDate = addDays(startDate, days - 1);
  return effectiveTransactions(transactions).filter(({ type, category, date }) => (
    type === 'expense' && category === FOOD_CATEGORY && date >= startDate && date <= endDate
  ));
}

/**
 * Bữa đã ăn quay về chưa thực hiện, dùng khi giao dịch của bữa bị đảo. Phiên bản thực đơn tăng để đề xuất cũ
 * hết hiệu lực. @param {import('./types.js').StoredMenu} menu
 */
export function reopenMeal(menu, mealId) {
  const meal = menu.meals.find(({ id }) => id === mealId);
  if (meal?.status !== 'eaten') throw new Error(`Bữa ${mealId} chưa được ghi đã ăn`);
  return {
    ...menu,
    version: menu.version + 1,
    meals: menu.meals.map((current) => (current.id === mealId ? { ...current, status: 'planned' } : { ...current })),
  };
}

/** Ghép trạng thái bữa đã lưu với số liệu từ sổ giao dịch. */
export function menuWithLedger(menu, transactions) {
  const expenses = foodExpenses(transactions, menu);
  const mealCosts = new Map(expenses.map(({ mealId, amount }) => [mealId, amount]));
  return {
    ...menu,
    spent: sum(expenses.map(({ amount }) => amount)),
    // Hiện các khoản dự kiến chưa có danh mục, nên chưa có cam kết được phân loại Ăn uống.
    committed: 0,
    meals: menu.meals.map((meal) => ({
      ...meal,
      actualCost: meal.status === 'planned' ? null : (mealCosts.get(meal.id) ?? 0),
    })),
  };
}

/** Lưu món và trạng thái bữa; tiền thực chi chỉ lưu trong sổ giao dịch. */
export function pickStoredMenu({ budget, startDate, days, people, slots, likes, avoid, version, meals }) {
  return {
    budget, startDate, days, people, slots, likes, avoid, version,
    meals: meals.map(({ id, date, slot, status, dishId, name, cost }) => (
      { id, date, slot, status, dishId, name, cost }
    )),
  };
}

export function assertStoredMenu(menu, transactions) {
  // Giao dịch đã đảo chỉ còn là dấu vết; bữa của nó có thể đã quay về chưa thực hiện.
  const linked = effectiveTransactions(transactions).filter(({ mealId }) => mealId !== undefined);
  if (!menu) {
    if (linked.length) throw new Error('Thiếu thực đơn của giao dịch');
    return;
  }

  const { slots, startDate, days } = readInput(menu);
  if (!Number.isSafeInteger(menu.version) || menu.version < 1 || menu.meals.length !== days * slots.length) {
    throw new Error('Sai phiên bản hoặc số bữa của thực đơn');
  }
  const meals = new Map();
  for (const [index, meal] of menu.meals.entries()) {
    const date = addDays(startDate, Math.floor(index / slots.length));
    const slot = slots[index % slots.length];
    if (meal.id !== `${date}:${slot}` || meal.date !== date || meal.slot !== slot
      || !['planned', 'eaten', 'skipped'].includes(meal.status)
      || typeof meal.name !== 'string' || !meal.name || typeof meal.dishId !== 'string' || !meal.dishId
      || !Number.isSafeInteger(meal.cost) || meal.cost <= 0 || meal.cost > menu.budget) {
      throw new Error('Bữa trong thực đơn không hợp lệ');
    }
    meals.set(meal.id, meal);
  }
  const endDate = addDays(startDate, days - 1);
  for (const { mealId, date } of linked) {
    if (meals.get(mealId)?.status !== 'eaten' || date < startDate || date > endDate) {
      throw new Error('Giao dịch không khớp bữa đã ăn');
    }
    meals.delete(mealId);
  }
}
