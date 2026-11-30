/** @import { Draft, GoalDraft, Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { parseVnd } from '../core/money.js';
import {
  applyDraft, evaluateDraft, setPrice, startEditItem, startNewItem,
} from '../simulation/draft.js';
import {
  applyGoal, canCommit, evaluateGoal, evaluateGoalDraft, setGoalField, startGoal,
} from '../simulation/goal-draft.js';
import { createPlanStorage } from '../storage/localStore.js';

const NOTICES = {
  corrupt: 'corrupt_data',
  unsupported: 'newer_data',
  unavailable: 'session_only',
};

/**
 * Trạng thái của luồng thử giá, lộ trình và thiết lập. Mọi thao tác trả {status} và không ném lỗi
 * với các tình huống người dùng có thể gặp.
 *
 * @param {{basePlan: Plan, goalTemplate?: Object, getStorage?: () => Storage, createId?: () => string}} options
 */
export function createStore({
  basePlan, goalTemplate = null, getStorage, createId = () => crypto.randomUUID(),
}) {
  const base = structuredClone(basePlan);
  const planStorage = createPlanStorage({
    profileId: base.profileId, stageId: base.asOf, getStorage,
  });
  const listeners = new Set();

  let plan;
  /** 'sample' | 'saved' | 'session' */
  let source;
  let notice;
  /** @type {Draft | null} */
  let draft = null;
  let priceError = null;
  let confirmation = null;
  /** @type {GoalDraft | null} */
  let goalDraft = null;

  function loadPlan() {
    const loaded = planStorage.load();
    plan = loaded.plan ?? structuredClone(base);
    source = loaded.status === 'loaded' ? 'saved' : 'sample';
    notice = NOTICES[loaded.status] ?? null;
  }

  function clearDraft() {
    draft = null;
    priceError = null;
    confirmation = null;
    goalDraft = null;
  }

  const hasDraft = () => draft !== null || goalDraft !== null;

  function getState() {
    return structuredClone({
      plan,
      budget: calculateBudget(plan),
      source,
      notice,
      trial: draft && {
        draft,
        priceError,
        // Giá sai thì không có kết quả, để số cũ không nằm cạnh giá mới.
        evaluation: priceError ? null : evaluateDraft(plan, draft),
        confirmation,
      },
      // Kết quả của lộ trình đã chốt, luôn tính lại từ dữ liệu trong plan.goal.
      goal: plan.goal ? evaluateGoal(plan.goal) : null,
      goalDraft: goalDraft && { draft: goalDraft, ...evaluateGoalDraft(goalDraft) },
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

  /** Lưu kế hoạch ứng viên thành phiên bản mới. Khi conflict, nháp được giữ lại. */
  function persist(candidate, extra = {}) {
    const next = { ...candidate, revision: plan.revision + 1 };
    const result = planStorage.save(next);
    if (result === 'conflict') {
      confirmation = null;
      notice = 'changed_elsewhere';
      return done('conflict');
    }
    const persisted = result === 'saved';
    plan = next;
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

  loadPlan();

  return {
    getState,

    /** Gọi listener sau mỗi thay đổi. Trả hàm hủy đăng ký. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Thử khoản mới. @returns {{status: 'started' | 'draft_in_progress'}} */
    startNewTrial({ name = 'Khoản muốn mua', priceText = '' } = {}) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      draft = startNewItem(plan, { id: createId(), name, amount: 0 });
      applyPriceText(priceText);
      return done('started');
    },

    /** Mở khoản đã có để thử giá khác. */
    startEditTrial(itemId) {
      if (hasDraft()) return { status: 'draft_in_progress' };
      const item = plan.plannedItems.find(({ id }) => id === itemId);
      if (!item || item.status === 'dismissed') return { status: 'item_unavailable' };
      draft = startEditItem(plan, itemId);
      priceError = null;
      confirmation = null;
      return done('started');
    },

    /** Nhận chuỗi trong ô giá. Đổi giá làm mất hiệu lực cảnh báo đang mở. */
    changePrice(text) {
      if (!draft) return { status: 'no_draft' };
      applyPriceText(text);
      return done(priceError ? 'invalid_price' : 'changed');
    },

    /** Bỏ nháp. Nếu nơi khác đã lưu bản mới hơn thì mở bản đã lưu. */
    cancelTrial() {
      if (!draft) return { status: 'no_draft' };
      return cancelDraft();
    },

    /** Đủ dự phòng thì lưu ngay. Thiếu thì trả cảnh báo và chưa lưu. */
    requestCommit() {
      if (!draft) return { status: 'no_draft' };
      if (priceError) return { status: 'invalid_price' };
      const { trial } = evaluateDraft(plan, draft);
      if (trial.status === 'ok') return save();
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
      const { evaluation } = evaluateGoalDraft(goalDraft);
      if (!evaluation) return { status: 'invalid_goal' };
      const option = evaluation.result.options.find(({ id }) => id === optionId);
      if (!option || !canCommit(option)) return { status: 'option_unavailable' };
      goalDraft = { ...goalDraft, optionId };
      return done('selected');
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
      loadPlan();
      return done('reloaded');
    },
  };
}
