/** @import { Draft, Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { parseVnd } from '../core/money.js';
import {
  applyDraft, evaluateDraft, setPrice, startEditItem, startNewItem,
} from '../simulation/draft.js';
import { createPlanStorage } from '../storage/localStore.js';

const NOTICES = {
  corrupt: 'corrupt_data',
  unsupported: 'newer_data',
  unavailable: 'session_only',
};

/**
 * Trạng thái của luồng thử giá. Mọi thao tác trả {status} và không ném lỗi
 * với các tình huống người dùng có thể gặp.
 *
 * @param {{basePlan: Plan, getStorage?: () => Storage, createId?: () => string}} options
 */
export function createStore({ basePlan, getStorage, createId = () => crypto.randomUUID() }) {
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
  }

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

  function save() {
    const candidate = applyDraft(plan, draft);
    const next = {
      ...candidate,
      revision: plan.revision + 1,
      plannedItems: candidate.plannedItems.map((item) => (
        item.id === draft.item.id ? { ...item, status: 'confirmed' } : item
      )),
    };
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
    const itemId = draft.item.id;
    clearDraft();
    return done('committed', { itemId, persisted });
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
      if (draft) return { status: 'draft_in_progress' };
      draft = startNewItem(plan, { id: createId(), name, amount: 0 });
      applyPriceText(priceText);
      return done('started');
    },

    /** Mở khoản đã có để thử giá khác. */
    startEditTrial(itemId) {
      if (draft) return { status: 'draft_in_progress' };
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
      clearDraft();
      if (source !== 'session' && planStorage.hasChanged()) loadPlan();
      return done('cancelled');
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

    /** Bỏ nháp và đọc lại bản đã lưu, dùng sau 'conflict'. */
    reload() {
      clearDraft();
      loadPlan();
      return done('reloaded');
    },
  };
}
