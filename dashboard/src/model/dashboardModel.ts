import type { DashboardAction, DashboardSnapshot, DashboardState, Dish, Meal, ProfileState, ScenarioControls, ViewMode } from '../types';

export const money = (amount: number) => {
  if (!Number.isSafeInteger(amount)) throw new TypeError('Số tiền phải là VND nguyên.');
  return `${amount < 0 ? '−' : ''}${String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;
};
export const dayLabel = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
export const prettyDate = (date: string) => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
export const slotLabels = { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối' };
export function createDashboardState(snapshots: Record<'minh' | 'lan', DashboardSnapshot>): DashboardState {
  const profile = (snapshot: DashboardSnapshot): ProfileState => ({ snapshot: structuredClone(snapshot), preferences: structuredClone(snapshot.preferences), mealOverrides: {}, balanceTrial: false, controls: { reduction: 0, delayPurchase: false, salaryDelay: 0 } });
  return { profiles: { minh: profile(snapshots.minh), lan: profile(snapshots.lan) }, activeProfile: 'minh', view: 'today', selectedDate: snapshots.minh.today };
}
export function viewDates(today: string, view: ViewMode) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const start = view === 'week' ? addDays(today, -(weekday === 0 ? 6 : weekday - 1)) : today;
  return Array.from({ length: view === 'today' ? 1 : 7 }, (_, index) => addDays(start, index));
}
export function dashboardReducer(state: DashboardState, action: DashboardAction): DashboardState {
  if (action.type === 'profile') return { ...state, activeProfile: action.profileId, selectedDate: state.profiles[action.profileId].snapshot.today };
  if (action.type === 'view') return { ...state, view: action.view, selectedDate: state.profiles[state.activeProfile].snapshot.today };
  if (action.type === 'date') return viewDates(state.profiles[state.activeProfile].snapshot.today, state.view).includes(action.date) ? { ...state, selectedDate: action.date } : state;
  const current = state.profiles[state.activeProfile];
  let next = current;
  if (action.type === 'balance') next = { ...current, balanceTrial: action.active };
  if (action.type === 'scenario') {
    const controls = { ...current.controls, ...action.changes };
    if (!Number.isInteger(controls.reduction) || controls.reduction < 0 || controls.reduction > 500000 || !Number.isInteger(controls.salaryDelay) || controls.salaryDelay < 0 || controls.salaryDelay > 10) return state;
    next = { ...current, controls };
  }
  if (action.type === 'preferences') next = { ...current, preferences: structuredClone(action.preferences) };
  if (action.type === 'swap' || action.type === 'replan') {
    const proposed = action.type === 'swap' ? { [action.mealId]: action.dishId } : action.overrides;
    const valid = Object.entries(proposed).every(([mealId, dishId]) => {
      const meal = current.snapshot.meals.find((item) => item.id === mealId);
      return meal && !meal.completed && meal.date >= current.snapshot.today && eligibleDishes(current, meal).some((dish) => dish.id === dishId);
    });
    if (!valid) return state;
    next = { ...current, mealOverrides: { ...current.mealOverrides, ...proposed } };
  }
  return { ...state, profiles: { ...state.profiles, [state.activeProfile]: next } };
}
export function dishFor(profile: ProfileState, meal: Meal): Dish {
  return profile.snapshot.catalog.find((dish) => dish.id === (profile.mealOverrides[meal.id] ?? meal.dishId))!;
}
export function eligibleDishes(profile: ProfileState, meal: Meal) {
  return profile.snapshot.catalog.filter((dish) => dish.slots.includes(meal.slot) && !dish.ingredients.some((ingredient) => profile.preferences.avoidedIngredients.includes(ingredient.name)));
}
export function mealRows(profile: ProfileState, date: string) {
  return profile.snapshot.meals.filter((meal) => meal.date === date).map((meal) => ({ ...meal, dish: dishFor(profile, meal), liked: dishFor(profile, meal).ingredients.some((ingredient) => profile.preferences.likedIngredients.includes(ingredient.name)) }));
}
export function mealTotal(profile: ProfileState, date: string) {
  return mealRows(profile, date).reduce((sum, meal) => sum + meal.dish.price, 0);
}
export function budgetMetrics(profile: ProfileState) {
  const { snapshot } = profile;
  const spent = snapshot.transactions.filter((item) => item.date.slice(0, 7) === snapshot.today.slice(0, 7)).reduce((sum, item) => sum + item.amount, 0);
  const trialSaving = snapshot.recurring.filter((row) => row.optional).reduce((sum, item) => sum + item.amount, 0);
  const outstanding = snapshot.remainingEssentials + (profile.balanceTrial ? 0 : trialSaving);
  const pool = snapshot.profile.balance - outstanding - snapshot.reserve;
  const end = new Date(`${snapshot.today}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const days = Math.round((end.getTime() - Date.parse(`${snapshot.today}T00:00:00Z`)) / 86400000) + 1;
  const expenseShortfall = Math.max(0, outstanding - snapshot.profile.balance);
  const reserveShortfall = Math.max(0, outstanding + snapshot.reserve - snapshot.profile.balance);
  return { balance: snapshot.profile.balance, spent, limit: snapshot.spendingLimit, spendingPercent: Math.min(100, Math.round(spent * 100 / snapshot.spendingLimit)),
    trialSaving, dailyAllowance: Math.max(0, Math.floor(pool / days)), pool, outstanding, reserve: snapshot.reserve, days, expenseShortfall, reserveShortfall,
    status: expenseShortfall > 0 ? 'red' : reserveShortfall > 0 ? 'yellow' : 'green' };
}
export function goalMetrics(profile: ProfileState) {
  const goal = profile.snapshot.goal;
  return { ...goal, remaining: Math.max(0, goal.target - goal.saved), percent: Math.min(100, Math.floor(goal.saved * 100 / goal.target)), months: Math.ceil(Math.max(0, goal.target - goal.saved) / goal.monthlySaving) };
}
export function ingredientsFor(profile: ProfileState, date: string) {
  const combined = new Map<string, { name: string; quantity: number; unit: string }>();
  for (const meal of mealRows(profile, date).filter((item) => !item.completed)) {
    for (const ingredient of meal.dish.ingredients) {
      const key = `${ingredient.name}:${ingredient.unit}`;
      const existing = combined.get(key);
      combined.set(key, { ...ingredient, quantity: ingredient.quantity + (existing?.quantity ?? 0) });
    }
  }
  return [...combined.values()];
}
export function replanProposal(profile: ProfileState, dates: string[]) {
  const changes: { mealId: string; date: string; slot: string; from: Dish; to: Dish }[] = [];
  let before = 0, after = 0;
  const missing: string[] = [];
  for (const meal of profile.snapshot.meals.filter((item) => dates.includes(item.date) && !item.completed && item.date >= profile.snapshot.today)) {
    const from = dishFor(profile, meal);
    const choices = eligibleDishes(profile, meal).toSorted((a, b) => {
      const aLiked = a.ingredients.some((item) => profile.preferences.likedIngredients.includes(item.name));
      const bLiked = b.ingredients.some((item) => profile.preferences.likedIngredients.includes(item.name));
      return a.price - b.price || Number(bLiked) - Number(aLiked) || a.id.localeCompare(b.id);
    });
    if (!choices.length) { missing.push(`${slotLabels[meal.slot]} ${dayLabel(meal.date)}`); continue; }
    const to = choices[0]; before += from.price; after += to.price;
    if (from.id !== to.id) changes.push({ mealId: meal.id, date: meal.date, slot: slotLabels[meal.slot], from, to });
  }
  return { changes, before, after, saving: before - after, missing, overrides: Object.fromEntries(changes.map((row) => [row.mealId, row.to.id])) };
}
export function simulateCashflow(snapshot: DashboardSnapshot, controls: ScenarioControls) {
  let balance = snapshot.profile.balance;
  let minimum = balance;
  const end = addDays(snapshot.today, 6);
  const events = snapshot.cashflow.map((event) => ({ ...event,
    date: event.kind === 'income' ? addDays(event.date, controls.salaryDelay) : event.kind === 'purchase' && controls.delayPurchase ? addDays(event.date, 7) : event.date,
    amount: event.kind === 'flexible' ? Math.max(0, event.amount - controls.reduction) : event.amount,
  })).sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'income' ? -1 : 1));
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(snapshot.today, index);
    for (const event of events.filter((item) => item.date === date)) balance += event.kind === 'income' ? event.amount : -event.amount;
    minimum = Math.min(minimum, balance);
    return { date, balance };
  });
  const salary = events.find((item) => item.kind === 'income')!;
  return { endBalance: balance, minimum, shortfall: Math.max(0, -minimum), daily, salaryDate: salary.date, salaryOutside: salary.date > end,
    purchaseDate: events.find((item) => item.kind === 'purchase')!.date,
    billsBeforeSalary: events.filter((item) => item.kind === 'essential' && item.date < salary.date && item.date <= end),
    status: minimum < 0 ? 'red' : minimum < snapshot.reserve ? 'yellow' : 'green' };
}
export function scenarioModel(profile: ProfileState) {
  const current = simulateCashflow(profile.snapshot, { reduction: 0, delayPurchase: false, salaryDelay: 0 });
  const trial = simulateCashflow(profile.snapshot, profile.controls);
  return { ...trial, difference: trial.endBalance - current.endBalance, original: current.endBalance };
}
