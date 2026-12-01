/** @import { Draft, Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { hasPayments } from '../core/ledger.js';
import { assertVnd } from '../core/money.js';

// Các hàm ở đây không sửa kế hoạch và không lưu gì. Hủy thử là bỏ bản nháp.

/** Thử một khoản chi mới. @param {Plan} plan @returns {Draft} */
export function startNewItem(plan, { id, name, amount, dueDate = plan.asOf }) {
  if (plan.plannedItems.some((item) => item.id === id)) {
    throw new Error(`Khoản ${id} đã có trong kế hoạch, hãy mở khoản đó để sửa`);
  }
  assertVnd(amount, 'Giá thử');
  return {
    baseRevision: plan.revision,
    version: 1,
    mode: 'add',
    item: { id, name, amount, dueDate, status: 'pending' },
  };
}

/** Mở khoản đã có để thử giá khác. @param {Plan} plan @returns {Draft} */
export function startEditItem(plan, itemId) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (!item) throw new Error(`Không tìm thấy khoản ${itemId}`);
  if (item.status === 'dismissed') throw new Error(`Khoản ${itemId} đã bị bỏ, cần khôi phục trước`);
  if (hasPayments(plan, itemId)) throw new Error(`Khoản ${itemId} đã thanh toán hoặc trả một phần, không sửa được`);
  return { baseRevision: plan.revision, version: 1, mode: 'edit', item: { ...item } };
}

/** @param {Draft} draft @returns {Draft} */
export function setPrice(draft, amount) {
  assertVnd(amount, 'Giá thử');
  return { ...draft, version: draft.version + 1, item: { ...draft.item, amount } };
}

/** Đổi tên không ảnh hưởng số tiền. @param {Draft} draft @returns {Draft} */
export function setName(draft, name) {
  return { ...draft, version: draft.version + 1, item: { ...draft.item, name } };
}

function withStatus(plan, itemId, status) {
  return {
    ...plan,
    plannedItems: plan.plannedItems.map((item) => (item.id === itemId ? { ...item, status } : { ...item })),
  };
}

/** Bỏ khoản khỏi kế hoạch. Khoản vẫn nằm trong danh sách để khôi phục. @returns {Plan} */
export function dismissItem(plan, itemId) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (!item || item.status === 'dismissed' || hasPayments(plan, itemId)) {
    throw new Error(`Không có khoản ${itemId} để bỏ`);
  }
  return withStatus(plan, itemId, 'dismissed');
}

/** Trả khoản đã bỏ về đúng trạng thái trước đó. @returns {Plan} */
export function restoreItem(plan, itemId, status) {
  const item = plan.plannedItems.find(({ id }) => id === itemId);
  if (item?.status !== 'dismissed') throw new Error(`Không có khoản ${itemId} để khôi phục`);
  return withStatus(plan, itemId, status);
}

/** Kế hoạch ứng viên: thêm khoản mới, hoặc thay đúng khoản đang sửa. @returns {Plan} */
export function applyDraft(plan, draft) {
  if (draft.baseRevision !== plan.revision) {
    throw new Error('Bản nháp được tạo từ phiên bản kế hoạch khác');
  }
  const exists = plan.plannedItems.some(({ id }) => id === draft.item.id);
  if (exists !== (draft.mode === 'edit')) {
    throw new Error(`Khoản ${draft.item.id} không khớp với kế hoạch`);
  }
  const item = { ...draft.item };
  const plannedItems = exists
    ? plan.plannedItems.map((current) => (current.id === item.id ? item : { ...current }))
    : [...plan.plannedItems.map((current) => ({ ...current })), item];
  return { ...plan, plannedItems };
}

/** So kế hoạch đang dùng với phương án đang thử. */
export function evaluateDraft(plan, draft) {
  const current = calculateBudget(plan);
  const trial = calculateBudget(applyDraft(plan, draft));
  return {
    planRevision: plan.revision,
    draftVersion: draft.version,
    current,
    trial,
    change: {
      expected: trial.expected - current.expected,
      perDay: trial.perDay === null ? null : trial.perDay - current.perDay,
    },
  };
}
