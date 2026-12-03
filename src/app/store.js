/** @import { Draft, GoalDraft, PaymentRequest, Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { suggestBudgetBalance } from '../core/budget-balance.js';
import { addDays, toUtcDay } from '../core/dates.js';
import {
  addContribution, goalPurchases, removeContribution as withoutContribution, trackGoal, trackRoute, updateContribution,
} from '../core/goal-progress.js';
import { estimateIngredients } from '../core/ingredients.js';
import {
  addEntry, addFoodExpense, addPayment, correctionBlock, correctionError, correctTransaction, EXPENSE_CATEGORIES,
  hasPayments, ITEM_CATEGORIES, parsePayment, summarizePayments,
} from '../core/ledger.js';
import {
  applyMenuProposal, foodExpenses, MAX_PEOPLE, menuWithLedger, pickStoredMenu, planMenu, recordMeal, reopenMeal, replanMenu,
  summarizeMenu, swapMeal,
} from '../core/menu.js';
import { parseVnd } from '../core/money.js';
import { parseName } from '../core/name.js';
import { addRecurringExpenses, detectRecurringExpenses, matchRecurringExpenses, recurringPlanItem } from '../core/recurring.js';
import { proposeTrial7Replan } from '../core/replan.js';
import { compareSavings, parseRate } from '../core/savings.js';
import {
  applyDraft, dismissItem, evaluateDraft, restoreItem, setName, setPrice, startEditItem, startNewItem,
} from '../simulation/draft.js';
import {
  applyGoal, canCommit, evaluateGoal, evaluateGoalDraft, parseGoal, setGoalField, startGoal,
} from '../simulation/goal-draft.js';
import { createPlanStorage } from '../storage/localStore.js';
import { createAffordableDishes, createSampleDishes } from '../data/sample-dishes.js';
import { createSamplePortions } from '../data/sample-portions.js';

const DEFAULT_NAME = 'Khoản muốn mua';
const AFFORDABLE_BUDGET_PER_30_DAYS = 450_000;
const CATEGORY_IDS = new Set(EXPENSE_CATEGORIES.map(({ id }) => id));
const RECURRING_RESPONSES = new Map([['confirm', 'confirmed'], ['dismiss', 'dismissed'], ['restore', 'pending']]);

const NOTICES = {
  corrupt: 'corrupt_data',
  unsupported: 'newer_data',
  unavailable: 'session_only',
};

/**
 * Trạng thái của luồng thử giá, lộ trình và thiết lập. Mọi thao tác trả {status} và không ném lỗi
 * với các tình huống người dùng có thể gặp.
 *
 * @param {{basePlan: Plan, goalTemplate?: Object, recurringHistory?: Object[], getStorage?: () => Storage, createId?: () => string}} options
 */
export function createStore({
  basePlan, goalTemplate = null, recurringHistory = [], getStorage, createId = () => crypto.randomUUID(),
}) {
  const base = structuredClone(basePlan);
  const planStorage = createPlanStorage({
    profileId: base.profileId, stageId: base.asOf, getStorage,
  });
  const listeners = new Set();
  const standardDishes = createSampleDishes();
  const affordableDishes = [...standardDishes, ...createAffordableDishes()];
  const portions = createSamplePortions();
  const dishesForMenu = ({ budget, days, people }) => (
    budget * 30 <= AFFORDABLE_BUDGET_PER_30_DAYS * days * people ? affordableDishes : standardDishes
  );
  const declaredKeys = new Map(base.plannedItems.filter(({ merchantKey }) => merchantKey).map(({ id, merchantKey }) => [id, merchantKey]));

  let plan;
  let recurringSuggestions;
  /** 'sample' | 'saved' | 'session' */
  let source;
  let notice;
  /** @type {Draft | null} */
  let draft = null;
  let priceError = null;
  let nameError = null;
  /** Tên dùng khi ô tên của khoản mới để trống. Null khi sửa khoản đã có. @type {string | null} */
  let autoName = null;
  let confirmation = null;
  /** Khoản vừa xóa, để hoàn tác trong phiên. @type {{itemId: string, name: string, status: string} | null} */
  let removed = null;
  /** @type {GoalDraft | null} */
  let goalDraft = null;
  let menuPreview = null;

  const currentMenu = () => plan.menu ? menuWithLedger(plan.menu, plan.transactions) : null;

  function loadPlan() {
    const loaded = planStorage.load();
    plan = loaded.plan ?? structuredClone(base);
    recurringSuggestions = detectRecurringExpenses(recurringHistory, plan);
    if (recurringSuggestions.length) {
      // Bản lưu trước FS-05 chưa có khóa của các khoản có sẵn trong hồ sơ mẫu.
      const declared = plan.plannedItems.map((item) => (!item.merchantKey && declaredKeys.has(item.id)
        ? { ...item, merchantKey: declaredKeys.get(item.id) } : item));
      plan = { ...plan, plannedItems: addRecurringExpenses(declared, recurringSuggestions) };
    }
    source = loaded.status === 'loaded' ? 'saved' : 'sample';
    notice = NOTICES[loaded.status] ?? null;
  }

  function clearDraft() {
    draft = null;
    priceError = null;
    nameError = null;
    autoName = null;
    confirmation = null;
    goalDraft = null;
    menuPreview = null;
  }

  const hasDraft = () => draft !== null || goalDraft !== null;

  // Tiền trọ, tiền ăn của hồ sơ đã nằm trong chi thiết yếu của lộ trình, không phải khoản mua thêm.
  const baseIds = new Set(base.plannedItems.map(({ id }) => id));
  /** Tiến độ thực tế và mốc dự kiến của lộ trình đã chốt, theo các khoản mua trong kế hoạch p. */
  const progressOf = (p) => (p.goal ? trackGoal(p.goal, { asOf: p.asOf, purchases: goalPurchases(p, baseIds) }) : null);

  /**
   * Kết quả của nháp lộ trình, so sánh từ tiến độ thực tế: dùng ngày bắt đầu và các lần ghi nhận của lộ trình
   * đang có (mục tiêu mới thì bắt đầu từ asOf, chưa có lần ghi), cùng các khoản mua thêm của kế hoạch.
   * Chỉ đọc. Khi chưa có lần ghi và khoản mua thêm, kết quả trùng evaluateGoalDraft.
   */
  function evaluateDraftRoute(d) {
    const { errors, evaluation } = evaluateGoalDraft(d);
    if (!evaluation) return { errors, evaluation };
    const startDate = plan.goal?.startDate ?? plan.asOf;
    const { result, progress, basis } = trackRoute({
      ...parseGoal(d).values, cashflow: d.cashflow, startDate, contributions: plan.goal?.contributions ?? [],
    }, { asOf: plan.asOf, purchases: goalPurchases(plan, baseIds, startDate) });
    const selected = result.options.find(({ id }) => id === d.optionId) ?? null;
    return {
      errors,
      evaluation: { result, selected, milestones: selected ? progress[selected.id].milestones : [], progress, basis },
    };
  }

  function getState() {
    const menu = currentMenu();
    const evaluation = draft && !priceError ? evaluateDraft(plan, draft) : null;
    return structuredClone({
      plan,
      menu: menu && { ...menu, summary: summarizeMenu(menu) },
      // Nguyên liệu ước tính của các bữa tự nấu chưa thực hiện, luôn tính lại từ thực đơn đang dùng.
      ingredients: menu && estimateIngredients(menu, affordableDishes, portions),
      budget: calculateBudget(plan),
      // Đã trả và còn phải trả theo mã khoản, luôn tính lại từ giao dịch.
      payments: summarizePayments(plan),
      recurring: matchRecurringExpenses(recurringSuggestions, plan.plannedItems).map(({ suggestion, item }) => ({
        ...suggestion,
        id: item?.id ?? suggestion.id,
        name: item?.name ?? suggestion.name,
        status: item?.status ?? 'pending',
        declared: Boolean(item && item.id !== suggestion.id),
        inPlan: Boolean(item),
        canDismiss: !item || !hasPayments(plan, item.id),
      })),
      source,
      notice,
      removed: removed && { itemId: removed.itemId, name: removed.name },
      trial: draft && {
        draft,
        priceError,
        nameError,
        autoName,
        // Giá sai thì không có kết quả, để số cũ không nằm cạnh giá mới.
        evaluation,
        balanceSuggestions: evaluation && suggestBudgetBalance(plan, evaluation.trial, {
          trialItemId: draft.item.id, protectedIds: baseIds,
        }),
        // Khoản đang thử chỉ đổi phần dự kiến của mục tiêu, không đổi số đã dành thực tế.
        goalImpact: plan.goal && !priceError
          ? { before: progressOf(plan), after: progressOf(applyDraft(plan, draft)) } : null,
        confirmation,
      },
      // Kết quả của lộ trình đã chốt, luôn tính lại từ dữ liệu trong plan.goal.
      goal: plan.goal ? { ...evaluateGoal(plan.goal), progress: progressOf(plan) } : null,
      goalDraft: goalDraft && { draft: goalDraft, ...evaluateDraftRoute(goalDraft) },
    });
  }

  function done(status, extra = {}) {
    const state = getState();
    for (const listener of listeners) listener(state);
    return { status, ...extra };
  }

  function applyPriceText(text) {
    confirmation = null;
    const parsed = parseVnd(text);
    priceError = parsed.ok ? null : parsed.error;
    if (parsed.ok) draft = setPrice(draft, parsed.value);
  }

  /** Khoản mới để tên trống thì lấy tên tự động; khoản đã có thì tên trống là lỗi. */
  function applyNameText(text) {
    const parsed = parseName(text);
    const name = parsed.error === 'empty' && autoName ? autoName : parsed.value;
    nameError = name ? null : parsed.error;
    if (name) draft = setName(draft, name);
  }

  /**
   * Lưu kế hoạch ứng viên thành phiên bản mới. Khi conflict, nháp được giữ lại.
   * Mọi lần lưu đều bỏ lần hoàn tác cũ; chỉ thao tác xóa đặt lần hoàn tác mới.
   */
  function persist(candidate, extra = {}, nextRemoved = null) {
    const next = { ...candidate, revision: plan.revision + 1 };
    const result = planStorage.save(next);
    if (result === 'conflict') {
      confirmation = null;
      removed = null;
      notice = 'changed_elsewhere';
      return done('conflict');
    }
    const persisted = result === 'saved';
    plan = next;
    removed = nextRemoved;
    source = persisted ? 'saved' : 'session';
    if (persisted) notice = null;
    else if (notice !== 'newer_data') notice = 'session_only';
    clearDraft();
    return done('committed', { ...extra, persisted });
  }

  function save() {
    const candidate = applyDraft(plan, draft);
    const itemId = draft.item.id;
    return persist({
      ...candidate,
      plannedItems: candidate.plannedItems.map((item) => (
        item.id === itemId ? { ...item, status: 'confirmed' } : item
      )),
    }, { itemId });
  }

  function cancelDraft() {
    clearDraft();
    if (source !== 'session' && planStorage.hasChanged()) loadPlan();
    return done('cancelled');
  }

  function readSettings({ balanceText, reserveText }) {
    const balance = parseVnd(balanceText);
    const reserve = parseVnd(reserveText);
    const errors = {};
    if (!balance.ok) errors.balance = balance.error;
    if (!reserve.ok) errors.reserve = reserve.error;
    const valid = balance.ok && reserve.ok;
    return { errors, candidate: valid ? { ...plan, balance: balance.value, reserve: reserve.value } : null };
  }

  /** Lý do khoản có giao dịch không sửa, không xóa được; null khi được. */
  function paymentLock(item) {
    if (!hasPayments(plan, item.id)) return null;
    return item.status === 'paid' ? 'already_paid' : 'has_payments';
  }

  /** Lý do chưa ghi nhận thanh toán được cho khoản; null khi được. Tiền trọ, tiền ăn của hồ sơ cũng trả được. */
  function paymentBlock(itemId) {
    if (hasDraft()) return 'draft_in_progress';
    const item = plan.plannedItems.find(({ id }) => id === itemId);
    if (item?.status === 'paid') return 'already_paid';
    if (item?.status !== 'confirmed') return 'item_unavailable';
    return summarizePayments(plan)[itemId].remaining === 0 ? 'nothing_to_pay' : null;
  }

  /** Lý do chưa ghi nhận tiền đã dành được; null khi được. */
  function contributionBlock() {
    if (hasDraft()) return 'draft_in_progress';
    if (!plan.goal) return 'no_goal';
    return progressOf(plan).remaining === 0 ? 'goal_reached' : null;
  }

  function parseContribution(text) {
    const parsed = parseVnd(text);
    if (parsed.ok && parsed.value === 0) return { ok: false, error: 'zero' };
    return parsed;
  }

  /** @param {PaymentRequest} request */
  const parseRequest =({ itemId }, text) => parsePayment(text, {
    remaining: summarizePayments(plan)[itemId].remaining, balance: plan.balance,
  });

  function foodEntry(request, { nameText, amountText, date }) {
    const meal = plan.menu?.meals.find(({ id }) => id === request.mealId);
    if (request.mealId !== undefined && meal?.status !== 'planned') return { status: 'meal_locked' };
    const name = parseName(nameText);
    if (!name.ok) return { status: 'invalid_name' };
    const amount = parseVnd(amountText);
    if (!amount.ok) return { status: 'invalid_amount', error: amount.error };
    if (amount.value === 0 && !meal) return { status: 'invalid_amount', error: 'zero' };
    if (amount.value > plan.balance) return { status: 'invalid_amount', error: 'over_balance' };
    try {
      toUtcDay(date);
    } catch {
      return { status: 'invalid_date' };
    }
    if (meal && (date < plan.menu.startDate || date > addDays(plan.menu.startDate, plan.menu.days - 1))) {
      return { status: 'outside_menu_period' };
    }
    return { status: 'valid', entry: { id: request.id, name: name.value, amount: amount.value, date, mealId: meal?.id } };
  }

  /** Đọc khoản thu hoặc khoản chi phát sinh đang nhập. Chỉ đọc. */
  function readEntry({ type, nameText, amountText, date, category }) {
    if (type !== 'income' && type !== 'expense') return { status: 'invalid_type' };
    const name = parseName(nameText);
    if (!name.ok) return { status: 'invalid_name' };
    const amount = parseVnd(amountText);
    if (!amount.ok) return { status: 'invalid_amount', error: amount.error };
    if (amount.value === 0) return { status: 'invalid_amount', error: 'zero' };
    try {
      toUtcDay(date);
    } catch {
      return { status: 'invalid_date' };
    }
    if (type === 'expense' && !CATEGORY_IDS.has(category)) return { status: 'invalid_category' };
    if (type === 'expense' && amount.value > plan.balance) return { status: 'invalid_amount', error: 'over_balance' };
    return {
      status: 'valid',
      entry: { type, name: name.value, amount: amount.value, date, ...(type === 'expense' && { category }) },
    };
  }

  const menuPeriod = () => (plan.menu
    ? { startDate: plan.menu.startDate, endDate: addDays(plan.menu.startDate, plan.menu.days - 1) } : null);

  /**
   * Kế hoạch sau khi sửa hoặc đảo giao dịch, kèm số trước và sau để xem lại. Chỉ đọc.
   * change: {kind: 'reverse'} hoặc {kind: 'edit', nameText, amountText, date, category}.
   */
  function buildCorrection(request, change) {
    const block = correctionBlock(plan, request.transactionId);
    if (block) return { status: block };
    const original = plan.transactions.find(({ id }) => id === request.transactionId);
    let next = null;
    if (change?.kind === 'edit') {
      const name = parseName(change.nameText);
      if (!name.ok) return { status: 'invalid_name' };
      const amount = parseVnd(change.amountText);
      if (!amount.ok) return { status: 'invalid_amount', error: amount.error };
      if (amount.value === 0) return { status: 'invalid_amount', error: 'zero' };
      try {
        toUtcDay(change.date);
      } catch {
        return { status: 'invalid_date' };
      }
      // Khoản thu không có danh mục. Thanh toán khoản mua từ bản cũ chưa có danh mục thì giữ như cũ.
      const fixedCategory = original.type === 'income'
        || (original.plannedItemId !== undefined && original.category === undefined);
      next = {
        id: request.replacementId, type: original.type, name: name.value, amount: amount.value, date: change.date,
        plannedItemId: original.plannedItemId, mealId: original.mealId,
        category: fixedCategory ? original.category : change.category,
      };
    } else if (change?.kind !== 'reverse') {
      return { status: 'invalid_change' };
    }
    const error = correctionError(plan, original, next, {
      menuPeriod: original.mealId !== undefined ? menuPeriod() : undefined,
    });
    if (['over_balance', 'over_remaining', 'too_large'].includes(error)) return { status: 'invalid_amount', error };
    if (error) return { status: error };

    let candidate = correctTransaction(plan, {
      transactionId: original.id,
      reversalId: request.reversalId,
      date: plan.asOf,
      replacement: next && { id: next.id, name: next.name, amount: next.amount, date: next.date, category: next.category },
    });
    const reopened = !next && original.mealId !== undefined;
    if (reopened) candidate = { ...candidate, menu: reopenMeal(plan.menu, original.mealId) };
    const itemId = original.plannedItemId;
    const item = itemId !== undefined && {
      name: plan.plannedItems.find(({ id }) => id === itemId).name,
      before: summarizePayments(plan)[itemId],
      after: summarizePayments(candidate)[itemId],
      paidAfter: candidate.plannedItems.find(({ id }) => id === itemId).status === 'paid',
    };
    return {
      status: 'valid',
      candidate,
      preview: {
        kind: next ? 'edit' : 'reverse',
        original: { ...original },
        replacement: next && candidate.transactions.at(-1),
        balance: { before: plan.balance, after: candidate.balance },
        item: item || null,
        meal: original.mealId !== undefined
          ? { ...plan.menu.meals.find(({ id }) => id === original.mealId), reopened } : null,
      },
    };
  }

  /** Lý do chưa sửa hoặc xóa được lần ghi tiền đã dành; null khi được. */
  function contributionEditBlock(contributionId) {
    if (hasDraft()) return 'draft_in_progress';
    if (!plan.goal) return 'no_goal';
    return (plan.goal.contributions ?? []).some(({ id }) => id === contributionId) ? null : 'not_found';
  }

  /** Tiến độ nếu lần ghi có số tiền mới. Chỉ đọc. */
  function readContributionEdit(request, text) {
    const parsed = parseContribution(text);
    if (!parsed.ok) return { status: 'invalid_amount', error: parsed.error };
    const current = plan.goal.contributions.find(({ id }) => id === request.contributionId);
    if (current.amount === parsed.value) return { status: 'no_change', progress: progressOf(plan) };
    try {
      const candidate = updateContribution(plan, { id: request.contributionId, amount: parsed.value });
      return { status: 'valid', candidate, amount: parsed.value, progress: progressOf(candidate) };
    } catch {
      return { status: 'invalid_amount', error: 'too_large' };
    }
  }

  function buildMenu({ budgetText, startDate, days, people = 1, slots, likes, avoid }) {
    const budget = parseVnd(budgetText);
    if (!budget.ok || budget.value === 0) return { status: 'invalid_budget' };
    if (!Number.isInteger(people) || people < 1 || people > MAX_PEOPLE) return { status: 'invalid_people' };
    try {
      const spent = foodExpenses(plan.transactions, { startDate, days })
        .reduce((total, { amount }) => total + amount, 0);
      const input = { budget: budget.value, startDate, days, people, slots, likes, avoid, spent };
      return planMenu(input, dishesForMenu(input));
    } catch (error) {
      return { status: 'invalid_menu', error: error.message };
    }
  }

  loadPlan();

  return {
    getState,

    startFoodExpense(mealId) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const meal = plan.menu?.meals.find(({ id }) => id === mealId);
      if (mealId !== undefined && meal?.status !== 'planned') return { status: 'meal_locked' };
      return {
        status: 'ready',
        request: {
          id: createId(), planRevision: plan.revision, mealId, name: meal?.name ?? '',
          date: meal?.date ?? plan.asOf, balance: plan.balance,
        },
      };
    },

    recordFoodExpense(request, fields) {
      if (plan.transactions.some(({ id }) => id === request.id)) return { status: 'already_recorded' };
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const result = foodEntry(request, fields);
      if (result.status !== 'valid') return result;
      const { entry } = result;
      const candidate = entry.amount > 0 ? addFoodExpense(plan, entry) : { ...plan };
      if (entry.mealId !== undefined) {
        const menu = menuWithLedger(plan.menu, candidate.transactions);
        const recorded = recordMeal(menu, { mealId: entry.mealId, status: 'eaten', actualCost: entry.amount });
        if (recorded.status !== 'recorded') return recorded;
        candidate.menu = pickStoredMenu(recorded.menu);
      }
      return persist(candidate, { amount: entry.amount });
    },

    menuCatalog({ budgetText, days, people }) {
      const budget = parseVnd(budgetText);
      const dishes = budget.ok && budget.value > 0 ? dishesForMenu({ budget: budget.value, days, people }) : standardDishes;
      return dishes.map(({ id, name, ingredients }) => ({ id, name, ingredients: [...ingredients] }));
    },

    createMenu(input) {
      if (plan.menu) return { status: 'menu_exists' };
      if (hasDraft()) return { status: 'draft_in_progress' };
      const result = buildMenu(input);
      return result.status === 'planned' ? persist({ ...plan, menu: pickStoredMenu(result.menu) }) : result;
    },

    isCurrentMenuBasis(basis) {
      return basis.profileId === plan.profileId && basis.asOf === plan.asOf
        && basis.revision === plan.revision && !planStorage.hasChanged();
    },

    previewMenuCreation(input) {
      menuPreview = null;
      if (hasDraft()) return { status: 'draft_in_progress' };
      const replacesMenu = Boolean(plan.menu);
      if (plan.menu?.meals.some(({ status }) => status !== 'planned')) return { status: 'replacement_locked' };
      const result = buildMenu(input);
      if (result.status !== 'planned') return result;
      const menu = { ...result.menu, version: (plan.menu?.version ?? 0) + 1 };
      menuPreview = { revision: plan.revision, menu: pickStoredMenu(menu) };
      return { status: 'planned', replacesMenu, menu, summary: summarizeMenu(menu) };
    },

    previewMenuReplan(trial7 = null) {
      menuPreview = null;
      if (hasDraft()) return { status: 'draft_in_progress' };
      const menu = currentMenu();
      if (!menu && !trial7) return { status: 'no_menu' };
      const dishes = menu ? dishesForMenu(menu) : standardDishes;
      const { scope, ...result } = trial7
        ? proposeTrial7Replan(menu, dishes, plan.transactions, { ...trial7, asOf: plan.asOf })
        : replanMenu(menu, dishes);
      if (result.status === 'proposed') {
        menuPreview = { revision: plan.revision, proposal: result.proposal, scope };
      }
      return structuredClone(result);
    },

    /**
     * Đề xuất đổi món cho đúng một bữa chưa thực hiện. Chỉ đọc; Áp dụng đi qua applyMenuReplan như đề xuất xếp lại.
     * Bộ tính giữ món các bữa khác; nếu không vừa ngân sách nó phải xếp lại cả kỳ, khi đó trả needs_other_changes
     * thay vì đề xuất. Đề xuất mang scope chỉ gồm bữa đã chọn, nên áp dụng không đổi được bữa nào khác.
     */
    previewMealSwap(mealId) {
      menuPreview = null;
      if (hasDraft()) return { status: 'draft_in_progress' };
      const menu = currentMenu();
      if (!menu) return { status: 'no_menu' };
      const meal = menu.meals.find(({ id }) => id === mealId);
      if (!meal) return { status: 'meal_not_found' };
      const shown = { id: meal.id, date: meal.date, slot: meal.slot, name: meal.name, cost: meal.cost };
      if (meal.status !== 'planned') return { status: 'meal_locked', meal: shown };
      const result = swapMeal(menu, dishesForMenu(menu), { mealId });
      if (result.status !== 'proposed') return structuredClone({ ...result, meal: shown });
      const { changes } = result.proposal;
      const own = changes.find((change) => change.mealId === mealId);
      if (!own || changes.length > 1) {
        return { status: 'needs_other_changes', meal: shown, others: changes.filter((change) => change.mealId !== mealId).length };
      }
      menuPreview = {
        revision: plan.revision,
        proposal: result.proposal,
        scope: { mealIds: new Set([mealId]), limit: own.after.cost },
      };
      return structuredClone({ status: 'proposed', proposal: result.proposal, meal: shown });
    },

    cancelMenuReplan() { menuPreview = null; },

    applyMenuReplan() {
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (!menuPreview || menuPreview.revision !== plan.revision) return { status: 'stale_proposal' };
      const { menu, proposal, scope } = menuPreview;
      menuPreview = null;
      if (menu) return persist({ ...plan, menu });
      const result = applyMenuProposal(currentMenu(), proposal, scope);
      if (result.status !== 'applied') return result;
      return persist({ ...plan, menu: pickStoredMenu(result.menu) });
    },

    /** Gọi listener sau mỗi thay đổi. Trả hàm hủy đăng ký. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Thử khoản mới. @returns {{status: 'started' | 'draft_in_progress'}} */
    startNewTrial({ name = DEFAULT_NAME, priceText = '' } = {}) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const parsed = parseName(name);
      autoName = parsed.value ?? DEFAULT_NAME;
      nameError = parsed.error === 'too_large' ? parsed.error : null;
      draft = startNewItem(plan, { id: createId(), name: autoName, amount: 0 });
      removed = null;
      applyPriceText(priceText);
      return done('started');
    },

    /** Mở khoản đã có để thử giá khác. */
    startEditTrial(itemId) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const item = plan.plannedItems.find(({ id }) => id === itemId);
      if (!item || item.status === 'dismissed') return { status: 'item_unavailable' };
      const lock = paymentLock(item);
      if (lock) return { status: lock };
      draft = startEditItem(plan, itemId);
      priceError = null;
      nameError = parseName(item.name).error ?? null;
      confirmation = null;
      removed = null;
      return done('started');
    },

    /** Nhận chuỗi trong ô giá. Đổi giá làm mất hiệu lực cảnh báo đang mở. */
    changePrice(text) {
      if (!draft) return { status: 'no_draft' };
      applyPriceText(text);
      return done(priceError ? 'invalid_price' : 'changed');
    },

    /** Nhận chuỗi trong ô tên. Khoản mới để trống thì dùng tên tự động. Tên sai thì khóa chốt, kết quả tính vẫn còn. */
    changeName(text) {
      if (!draft) return { status: 'no_draft' };
      confirmation = null;
      applyNameText(text);
      return done(nameError ? 'invalid_name' : 'changed');
    },

    /** Bỏ khoản thêm từ thử giá và lưu. Giao diện chỉ gọi sau khi người dùng xác nhận. Khoản của hồ sơ không bỏ được. */
    removeItem(itemId) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (base.plannedItems.some(({ id }) => id === itemId)) return { status: 'item_protected' };
      const item = plan.plannedItems.find(({ id }) => id === itemId);
      if (!item || item.status === 'dismissed') return { status: 'item_unavailable' };
      const lock = paymentLock(item);
      if (lock) return { status: lock };
      const { name, status } = item;
      return persist(dismissItem(plan, itemId), { itemId, name }, { itemId, name, status });
    },

    /** Trả lại khoản vừa xóa. Chỉ được khi chưa có thao tác khác. */
    undoRemove() {
      if (!removed) return { status: 'nothing_to_undo' };
      const { itemId, name, status } = removed;
      return persist(restoreItem(plan, itemId, status), { itemId, name });
    },

    respondToRecurring(itemId, action) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const next = RECURRING_RESPONSES.get(action);
      if (!next) return { status: 'invalid_action' };
      const match = matchRecurringExpenses(recurringSuggestions, plan.plannedItems)
        .find(({ suggestion }) => suggestion.id === itemId);
      if (!match || (match.item && match.item.id !== itemId)) return { status: 'item_unavailable' };
      const { suggestion, item } = match;
      const status = item?.status ?? 'pending';
      const extra = { itemId, name: suggestion.name, action };
      if (status === next) return { status: 'unchanged', ...extra };
      if (item && hasPayments(plan, itemId)) return { status: 'item_unavailable' };
      if (action === 'confirm' && status !== 'pending') return { status: 'item_unavailable' };
      if (action === 'restore' && status !== 'dismissed') return { status: 'item_unavailable' };
      // Khôi phục ứng viên chu kỳ dài về chờ xác nhận, chưa đưa trở lại tổng dự kiến.
      if (action === 'restore' && suggestion.cadence === 'long') {
        return persist({ ...plan, plannedItems: plan.plannedItems.filter(({ id }) => id !== itemId) }, extra);
      }
      const changed = item ? { ...item, status: next } : recurringPlanItem(suggestion, next);
      const plannedItems = item ? plan.plannedItems.map((entry) => (entry.id === itemId ? changed : entry))
        : [...plan.plannedItems, changed];
      return persist({ ...plan, plannedItems }, extra);
    },

    /**
     * Bắt đầu một lần thanh toán cho khoản mua đã chốt. Chỉ đọc, chưa ghi gì.
     * @returns {{status: string, request?: PaymentRequest}}
     */
    startPayment(itemId) {
      const block = paymentBlock(itemId);
      if (block) return { status: block };
      const { name, amount } = plan.plannedItems.find(({ id }) => id === itemId);
      return {
        status: 'ready',
        request: {
          id: createId(), itemId, planRevision: plan.revision, name, amount,
          ...summarizePayments(plan)[itemId], balance: plan.balance,
        },
      };
    },

    /** Kiểm tra số tiền đang nhập. Chỉ đọc. @param {PaymentRequest} request */
    checkPayment(request, text) {
      const block = paymentBlock(request.itemId);
      if (block) return { status: block };
      const parsed = parseRequest(request, text);
      return parsed.ok ? { status: 'valid' } : { status: 'invalid_amount', error: parsed.error };
    },

    /**
     * Ghi nhận một lần thanh toán. Giao dịch, số dư và trạng thái khoản nằm trong cùng một lần lưu.
     * Mã giao dịch là mã của lần thanh toán, nên gửi lại cùng lần đó không ghi thêm.
     * @param {PaymentRequest} request
     */
    recordPayment(request, text) {
      const { id, itemId, planRevision } = request;
      if (plan.transactions.some((transaction) => transaction.id === id)) return { status: 'already_recorded' };
      const block = paymentBlock(itemId);
      if (block) return { status: block };
      // Số người dùng đã xem thuộc phiên bản kế hoạch khác.
      if (planRevision !== plan.revision) return { status: 'plan_changed' };
      const parsed = parseRequest(request, text);
      if (!parsed.ok) return { status: 'invalid_amount', error: parsed.error };
      // Thanh toán tiền ăn mang danh mục Ăn uống nên cùng giao dịch được Thực đơn và kỳ thử 7 ngày đọc.
      const category = baseIds.has(itemId) ? ITEM_CATEGORIES[itemId] : undefined;
      const candidate = addPayment(plan, itemId, parsed.value, id, { category });
      const { name } = plan.plannedItems.find((item) => item.id === itemId);
      const { remaining } = summarizePayments(candidate)[itemId];
      return persist(candidate, { itemId, name, amount: parsed.value, remaining });
    },

    /** Mở một lần ghi khoản thu hoặc khoản chi phát sinh. Mã được cấp ngay nên xác nhận lặp không ghi thêm. */
    startEntry() {
      if (hasDraft()) return { status: 'draft_in_progress' };
      return {
        status: 'ready',
        request: { id: createId(), planRevision: plan.revision, date: plan.asOf, balance: plan.balance },
      };
    },

    /**
     * Ghi khoản thu (cộng số dư) hoặc khoản chi phát sinh có danh mục (trừ số dư) trong một lần lưu.
     * fields: {type: 'income' | 'expense', nameText, amountText, date, category}.
     */
    recordEntry(request, fields) {
      if (plan.transactions.some(({ id }) => id === request.id)) return { status: 'already_recorded' };
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const result = readEntry(fields);
      if (result.status !== 'valid') return result;
      let candidate;
      try {
        candidate = addEntry(plan, { id: request.id, ...result.entry });
      } catch {
        return { status: 'invalid_amount', error: 'too_large' };
      }
      return persist(candidate, { ...result.entry });
    },

    /**
     * Mở lần sửa hoặc đảo một giao dịch còn hiệu lực. Mã dòng đảo và mã bản sửa được cấp ngay, nên xác nhận lặp
     * không ghi thêm. Chỉ đọc.
     */
    startCorrection(transactionId) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const block = correctionBlock(plan, transactionId);
      if (block) return { status: block };
      const original = plan.transactions.find(({ id }) => id === transactionId);
      const item = original.plannedItemId !== undefined
        ? plan.plannedItems.find(({ id }) => id === original.plannedItemId) : null;
      const meal = original.mealId !== undefined ? plan.menu.meals.find(({ id }) => id === original.mealId) : null;
      return {
        status: 'ready',
        request: {
          transactionId,
          reversalId: createId(),
          replacementId: createId(),
          planRevision: plan.revision,
          transaction: { ...original },
          balance: plan.balance,
          item: item && { id: item.id, name: item.name, amount: item.amount, ...summarizePayments(plan)[item.id] },
          meal: meal && { id: meal.id, name: meal.name, date: meal.date, slot: meal.slot },
          menuPeriod: original.mealId !== undefined ? menuPeriod() : null,
        },
      };
    },

    /** Xem lại kết quả sửa hoặc đảo trước khi xác nhận. Chỉ đọc. */
    previewCorrection(request, change) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const { candidate, ...result } = buildCorrection(request, change);
      return structuredClone(result);
    },

    /**
     * Đảo giao dịch, hoặc sửa bằng cách đảo rồi ghi bản thay thế. Giao dịch gốc giữ làm dấu vết; số dư, phần đã trả,
     * trạng thái khoản và bữa liên kết đổi trong cùng một lần lưu.
     */
    applyCorrection(request, change) {
      if (plan.transactions.some(({ id }) => id === request.reversalId)) return { status: 'already_recorded' };
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const result = buildCorrection(request, change);
      if (result.status !== 'valid') return result;
      return persist(result.candidate, { kind: result.preview.kind, preview: structuredClone(result.preview) });
    },

    /** Bỏ nháp. Nếu nơi khác đã lưu bản mới hơn thì mở bản đã lưu. */
    cancelTrial() {
      if (!draft) return { status: 'no_draft' };
      return cancelDraft();
    },

    /**
     * Đủ dự phòng thì lưu ngay. Thiếu thì trả cảnh báo và chưa lưu.
     * Sửa khoản mà giá giữ nguyên (chỉ đổi tên) thì số tiền không đổi nên lưu ngay.
     */
    requestCommit() {
      if (!draft) return { status: 'no_draft' };
      if (priceError) return { status: 'invalid_price' };
      if (nameError) return { status: 'invalid_name' };
      const { trial } = evaluateDraft(plan, draft);
      const samePrice = plan.plannedItems
        .some(({ id, amount }) => id === draft.item.id && amount === draft.item.amount);
      if (trial.status === 'ok' || samePrice) return save();
      confirmation = {
        planRevision: plan.revision,
        draftVersion: draft.version,
        reason: trial.status,
        shortCost: trial.shortCost,
        shortTotal: trial.shortTotal,
      };
      return done('needs_confirmation', { confirmation: { ...confirmation } });
    },

    /** Từ chối cảnh báo: không lưu, giữ nháp để thử lại hoặc hủy. */
    rejectCommit() {
      if (!confirmation) return { status: 'no_confirmation' };
      confirmation = null;
      return done('rejected');
    },

    /** Đồng ý đúng cảnh báo đã thấy. Cảnh báo của giá cũ không dùng được. */
    confirmCommit(shown) {
      if (!confirmation || shown?.draftVersion !== confirmation.draftVersion
        || shown.planRevision !== confirmation.planRevision) {
        return { status: 'no_confirmation' };
      }
      return save();
    },

    /** Mở bản nháp mục tiêu, điền sẵn từ lộ trình đã chốt hoặc mẫu. */
    startGoalDraft() {
      if (hasDraft()) return { status: 'draft_in_progress' };
      if (!plan.goal && !goalTemplate) return { status: 'no_template' };
      goalDraft = startGoal(plan, goalTemplate);
      removed = null;
      return done('started');
    },

    /** Nhận chuỗi trong ô nhập: name, target, saved hoặc deadline. Đổi ô thì phải chọn lại phương án. */
    changeGoal(field, text) {
      if (!goalDraft) return { status: 'no_draft' };
      goalDraft = setGoalField(goalDraft, field, text);
      return done(evaluateGoalDraft(goalDraft).evaluation ? 'changed' : 'invalid_goal');
    },

    /** Chọn phương án để xem trước. Chưa lưu. */
    selectGoalOption(optionId) {
      if (!goalDraft) return { status: 'no_draft' };
      // Xét theo tiến độ thực tế: đã đủ tiền nhờ các lần ghi nhận thì không chốt lại được.
      const { evaluation } = evaluateDraftRoute(goalDraft);
      if (!evaluation) return { status: 'invalid_goal' };
      const option = evaluation.result.options.find(({ id }) => id === optionId);
      if (!option || !canCommit(option)) return { status: 'option_unavailable' };
      goalDraft = { ...goalDraft, optionId };
      return done('selected');
    },

    /**
     * So sánh gửi tiết kiệm cho một phương án của nháp, tính từ bây giờ: số đã dành thực tế và số tháng chưa
     * ghi nhận còn lại đến hạn. Lộ trình chưa có lần ghi nhận thì trùng số trong biểu mẫu. Chỉ đọc.
     */
    compareSavings(optionId, rateText) {
      if (!goalDraft) return { status: 'no_draft' };
      const { evaluation } = evaluateDraftRoute(goalDraft);
      if (!evaluation) return { status: 'invalid_goal' };
      const { target, saved, monthsLeft, options } = evaluation.result;
      const deadline = monthsLeft === null || monthsLeft === 0 ? null : monthsLeft;
      const option = options.find(({ id }) => id === optionId);
      if (!option) return { status: 'option_unavailable' };
      const rate = parseRate(rateText);
      if (!rate.ok) return { status: 'invalid_rate', error: rate.error };
      return {
        status: 'compared',
        comparison: compareSavings({
          target, saved, deadline, contribution: option.perPeriod, rateUnits: rate.value,
        }),
      };
    },

    /** Lưu lộ trình dự kiến. Không ghi giao dịch, không đổi số dư và số đã dành. */
    commitGoal() {
      if (!goalDraft) return { status: 'no_draft' };
      if (!goalDraft.optionId) return { status: 'no_option' };
      return persist(applyGoal(plan, goalDraft));
    },

    cancelGoal() {
      if (!goalDraft) return { status: 'no_draft' };
      return cancelDraft();
    },

    /**
     * Mở một lần ghi nhận tiền đã để riêng cho mục tiêu. Mã lần ghi được cấp ngay, nên xác nhận lặp không ghi thêm.
     * Chỉ đọc, chưa lưu gì.
     */
    startContribution() {
      const block = contributionBlock();
      if (block) return { status: block };
      return {
        status: 'ready',
        request: { id: createId(), planRevision: plan.revision, progress: progressOf(plan), balance: plan.balance },
      };
    },

    /** Xem trước tiến độ nếu ghi số tiền đang nhập. Chỉ đọc. */
    checkContribution(request, text) {
      const block = contributionBlock();
      if (block) return { status: block };
      const parsed = parseContribution(text);
      if (!parsed.ok) return { status: 'invalid_amount', error: parsed.error };
      try {
        return { status: 'valid', progress: progressOf(addContribution(plan, { id: request.id, amount: parsed.value })) };
      } catch {
        return { status: 'invalid_amount', error: 'too_large' };
      }
    },

    /**
     * Ghi nhận khoản đã để riêng cho mục tiêu (G5): tăng số đã dành thực tế, không đổi số dư, không ghi giao dịch.
     * Cùng một lần ghi (cùng mã) chỉ lưu một lần.
     */
    recordContribution(request, text) {
      if ((plan.goal?.contributions ?? []).some(({ id }) => id === request.id)) return { status: 'already_recorded' };
      const block = contributionBlock();
      if (block) return { status: block };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const parsed = parseContribution(text);
      if (!parsed.ok) return { status: 'invalid_amount', error: parsed.error };
      let candidate;
      try {
        candidate = addContribution(plan, { id: request.id, amount: parsed.value });
      } catch {
        return { status: 'invalid_amount', error: 'too_large' };
      }
      return persist(candidate, { amount: parsed.value, progress: progressOf(candidate) });
    },

    /** Mở lần sửa số tiền của một lần ghi tiền đã dành. Chỉ đọc. */
    startContributionEdit(contributionId) {
      const block = contributionEditBlock(contributionId);
      if (block) return { status: block };
      const { amount, date } = plan.goal.contributions.find(({ id }) => id === contributionId);
      return {
        status: 'ready',
        request: {
          contributionId, planRevision: plan.revision, amount, date, progress: progressOf(plan), balance: plan.balance,
        },
      };
    },

    /** Xem trước tiến độ nếu lần ghi có số tiền đang nhập. Chỉ đọc. */
    checkContributionEdit(request, text) {
      const block = contributionEditBlock(request.contributionId);
      if (block) return { status: block };
      const { candidate, ...result } = readContributionEdit(request, text);
      return result;
    },

    /** Lưu số tiền mới của lần ghi. Số dư và giao dịch giữ nguyên (G5). */
    saveContributionEdit(request, text) {
      const block = contributionEditBlock(request.contributionId);
      if (block) return { status: block };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const result = readContributionEdit(request, text);
      if (result.status !== 'valid') return { status: result.status, error: result.error };
      return persist(result.candidate, { amount: result.amount, progress: result.progress });
    },

    /** Mở lần xóa một lần ghi tiền đã dành, kèm tiến độ trước và sau khi xóa. Chỉ đọc. */
    startContributionRemoval(contributionId) {
      const block = contributionEditBlock(contributionId);
      if (block) return { status: block };
      const { amount, date } = plan.goal.contributions.find(({ id }) => id === contributionId);
      return {
        status: 'ready',
        request: {
          contributionId, planRevision: plan.revision, amount, date,
          progress: progressOf(plan), after: progressOf(withoutContribution(plan, contributionId)),
        },
      };
    },

    /** Xóa lần ghi tiền đã dành. Số dư và giao dịch giữ nguyên (G5). Xóa lặp không xóa gì thêm. */
    removeContribution(request) {
      const block = contributionEditBlock(request.contributionId);
      if (block) return { status: block };
      if (request.planRevision !== plan.revision) return { status: 'plan_changed' };
      const candidate = withoutContribution(plan, request.contributionId);
      return persist(candidate, { amount: request.amount, progress: progressOf(candidate) });
    },

    /** Kết quả nếu dùng số dư và dự phòng đang nhập. Chỉ đọc. */
    previewSettings(texts) {
      const { errors, candidate } = readSettings(texts);
      return { errors, budget: candidate && calculateBudget(candidate) };
    },

    /** Lưu số dư khai báo và dự phòng giữ lại. Lộ trình và khoản dự kiến giữ nguyên. */
    saveSettings(texts) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const { errors, candidate } = readSettings(texts);
      if (!candidate) return { status: 'invalid_settings', errors };
      return persist(candidate);
    },

    /** Bỏ nháp và đọc lại bản đã lưu, dùng sau 'conflict'. */
    reload() {
      clearDraft();
      removed = null;
      loadPlan();
      return done('reloaded');
    },
  };
}
