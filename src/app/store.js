/** @import { Draft, GoalDraft, PaymentRequest, Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { addPayment, hasPayments, parsePayment, summarizePayments } from '../core/ledger.js';
import { parseVnd } from '../core/money.js';
import { parseName } from '../core/name.js';
import { compareSavings, parseRate } from '../core/savings.js';
import {
  applyDraft, dismissItem, evaluateDraft, restoreItem, setName, setPrice, startEditItem, startNewItem,
} from '../simulation/draft.js';
import {
  applyGoal, canCommit, evaluateGoal, evaluateGoalDraft, setGoalField, startGoal,
} from '../simulation/goal-draft.js';
import { createPlanStorage } from '../storage/localStore.js';

const DEFAULT_NAME = 'Khoản muốn mua';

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
  let nameError = null;
  /** Tên dùng khi ô tên của khoản mới để trống. Null khi sửa khoản đã có. @type {string | null} */
  let autoName = null;
  let confirmation = null;
  /** Khoản vừa xóa, để hoàn tác trong phiên. @type {{itemId: string, name: string, status: string} | null} */
  let removed = null;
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
    nameError = null;
    autoName = null;
    confirmation = null;
    goalDraft = null;
  }

  const hasDraft = () => draft !== null || goalDraft !== null;

  function getState() {
    return structuredClone({
      plan,
      budget: calculateBudget(plan),
      // Đã trả và còn phải trả theo mã khoản, luôn tính lại từ giao dịch.
      payments: summarizePayments(plan),
      source,
      notice,
      removed: removed && { itemId: removed.itemId, name: removed.name },
      trial: draft && {
        draft,
        priceError,
        nameError,
        autoName,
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

  /** Lý do chưa ghi nhận thanh toán được cho khoản; null khi được. */
  function paymentBlock(itemId) {
    if (hasDraft()) return 'draft_in_progress';
    if (base.plannedItems.some(({ id }) => id === itemId)) return 'item_protected';
    const item = plan.plannedItems.find(({ id }) => id === itemId);
    if (item?.status === 'paid') return 'already_paid';
    if (item?.status !== 'confirmed') return 'item_unavailable';
    return summarizePayments(plan)[itemId].remaining === 0 ? 'nothing_to_pay' : null;
  }

  /** @param {PaymentRequest} request */
  const parseRequest = ({ itemId }, text) => parsePayment(text, {
    remaining: summarizePayments(plan)[itemId].remaining, balance: plan.balance,
  });

  loadPlan();

  return {
    getState,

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
      const candidate = addPayment(plan, itemId, parsed.value, id);
      const { name } = plan.plannedItems.find((item) => item.id === itemId);
      const { remaining } = summarizePayments(candidate)[itemId];
      return persist(candidate, { itemId, name, amount: parsed.value, remaining });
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
      const { evaluation } = evaluateGoalDraft(goalDraft);
      if (!evaluation) return { status: 'invalid_goal' };
      const option = evaluation.result.options.find(({ id }) => id === optionId);
      if (!option || !canCommit(option)) return { status: 'option_unavailable' };
      goalDraft = { ...goalDraft, optionId };
      return done('selected');
    },

    /** So sánh gửi tiết kiệm cho một phương án của nháp. Chỉ đọc, không báo listener. */
    compareSavings(optionId, rateText) {
      if (!goalDraft) return { status: 'no_draft' };
      const { evaluation } = evaluateGoalDraft(goalDraft);
      if (!evaluation) return { status: 'invalid_goal' };
      const { target, saved, deadline, options } = evaluation.result;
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
