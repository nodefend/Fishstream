import { addDays } from './dates.js';
import { replanMenu } from './menu.js';
import { assertVnd } from './money.js';
import { calculateTrial7 } from './trial7.js';

const LOW_FOOD_BUDGET = 10_000;

/** Bình quân cả kỳ. Thiếu số người hoặc số ngày thì chưa kết luận. */
export function assessFoodBudget({ budget, people, days }) {
  assertVnd(budget, 'Ngân sách ăn uống');
  if (!Number.isSafeInteger(people) || people <= 0 || !Number.isSafeInteger(days) || days <= 0) return null;
  const personDays = people * days;
  return {
    people, days,
    perPersonDay: Math.floor(budget / personDays),
    low: budget < LOW_FOOD_BUDGET * personDays,
  };
}

const mealCost = (meals) => meals.reduce((total, { cost }) => total + cost, 0);

function budgetDetails(limit, spent, reserved = 0, committed = 0) {
  return { limit, spent, reserved, committed, cap: limit - spent - reserved - committed };
}

/** menu đã được ghép với cùng sổ giao dịch qua menuWithLedger. */
export function proposeTrial7Replan(menu, dishes, transactions, { limit, startDate, asOf }) {
  const trial = calculateTrial7({ limit, startDate, transactions, asOf });
  const details = {
    trial: budgetDetails(trial.limit, trial.spent),
    overLimit: trial.overLimit,
    menu: null,
    averages: null,
    range: null,
  };
  if (menu) {
    details.averages = {
      trial: assessFoodBudget({ budget: trial.limit, people: menu.people, days: trial.progress.totalDays }),
      menu: assessFoodBudget({ budget: menu.budget, people: menu.people, days: menu.days }),
      slots: menu.slots,
    };
  }
  if (!menu) return { status: trial.overLimit ? 'trial_over_limit' : 'no_menu', details };

  const menuEnd = addDays(menu.startDate, menu.days - 1);
  const tomorrow = addDays(asOf, 1);
  const overlapStart = trial.startDate > menu.startDate ? trial.startDate : menu.startDate;
  const from = tomorrow > overlapStart ? tomorrow : overlapStart;
  const to = trial.endDate < menuEnd ? trial.endDate : menuEnd;
  const planned = menu.meals.filter(({ status }) => status === 'planned');
  const eligible = planned.filter(({ date }) => date >= from && date <= to);
  const fixed = planned.filter(({ date }) => date < from || date > to);
  details.trial = budgetDetails(trial.limit, trial.spent, mealCost(fixed.filter(({ date }) => (
    date >= trial.startDate && date <= trial.endDate
  ))));
  details.menu = budgetDetails(menu.budget, menu.spent, mealCost(fixed), menu.committed);
  details.range = from <= to ? { from, to } : null;
  const cap = Math.min(details.trial.cap, details.menu.cap);
  details.cap = cap;

  if (trial.overLimit > 0) return { status: 'trial_over_limit', details };
  if (eligible.length === 0) return { status: 'no_eligible_meals', details };
  if (cap < 0) return { status: 'reserved_over_limit', details };

  details.before = mealCost(eligible);
  if (details.before <= cap) return { status: 'already_fits', details };
  const scope = { mealIds: new Set(eligible.map(({ id }) => id)), limit: cap };
  const result = replanMenu(menu, dishes, { scope });
  if (result.status !== 'proposed') return { ...result, details };
  details.after = details.before + result.proposal.difference;
  return { ...result, details, scope };
}
