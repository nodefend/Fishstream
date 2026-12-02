import { MAX_INPUT_VND, formatVnd } from '../core/money.js';
import { parseName } from '../core/name.js';
import { MAX_PERIODS } from '../core/goal.js';
import { isPaid } from '../core/ledger.js';

const pages = ['overview', 'goal', 'history', 'settings'];
const invalid = () => { throw new Error('AI trả về thao tác không hợp lệ. Kế hoạch chưa thay đổi.'); };
const money = (value) => {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_INPUT_VND) invalid();
  return String(value);
};
const name = (value) => {
  if (typeof value !== 'string' || !parseName(value).ok) invalid();
  return value.trim();
};

/** Chỉ cho phép chuẩn bị thao tác. Không có công cụ lưu, chạy mã hay truy cập URL. */
export function prepareAgentReply(result, state, protectedIds = []) {
  if (!result || typeof result.text !== 'string' || result.text.length > 2000) invalid();
  const reply = (text, action) => ({ intent: 'agent', text, ...(action ? { action, autoExecute: true } : {}) });
  if (result.operation === 'answer') return reply(result.text);
  if (result.operation === 'navigate') {
    if (!pages.includes(result.page)) invalid();
    return reply('Đang mở màn hình bạn yêu cầu.', { type: 'NAVIGATE', page: result.page });
  }
  if (state.trial || state.goalDraft) {
    throw new Error('Bạn đang có bản nháp. Hãy chốt hoặc hủy bản nháp hiện tại trước khi yêu cầu thao tác mới.');
  }
  if (result.operation === 'create_item') {
    const itemName = name(result.name);
    const priceText = money(result.amount);
    return reply(`Đã chuẩn bị khoản ${itemName}: ${formatVnd(result.amount)}. Xem kết quả và bấm Chốt nếu đồng ý.`,
      { type: 'OPEN_TRIAL', name: itemName, priceText });
  }
  if (result.operation === 'create_goal') {
    const fields = { name: name(result.name), target: money(result.target), saved: money(result.saved) };
    if (result.target === 0) invalid();
    if (result.deadline !== null && (!Number.isInteger(result.deadline)
      || result.deadline < 1 || result.deadline > MAX_PERIODS)) invalid();
    fields.deadline = result.deadline === null ? '' : String(result.deadline);
    return reply('Đã chuẩn bị mục tiêu. Kiểm tra số liệu thu chi, mô phỏng và chọn lộ trình trước khi chốt.',
      { type: 'PREPARE_GOAL', fields });
  }
  if (result.operation === 'update_settings') {
    if (result.balance === null && result.reserve === null) invalid();
    const fields = {};
    if (result.balance !== null) fields.balanceText = money(result.balance);
    if (result.reserve !== null) fields.reserveText = money(result.reserve);
    return reply('Đã điền số liệu vào Thiết lập. Kiểm tra kết quả rồi bấm Lưu thiết lập để áp dụng.',
      { type: 'PREPARE_SETTINGS', fields });
  }
  if (!['edit_item', 'remove_item', 'pay_item'].includes(result.operation)) invalid();
  const item = state.plan.plannedItems.find(({ id }) => id === result.itemId);
  if (!item || item.status === 'dismissed' || isPaid(state.plan, item.id)) {
    throw new Error('Khoản này không còn khả dụng hoặc đã thanh toán. Hãy chọn lại khoản đang có trong kế hoạch.');
  }
  if (protectedIds.includes(item.id)) throw new Error('Khoản của hồ sơ mẫu không hỗ trợ thao tác này.');
  // Dùng dữ liệu hiện tại, không dùng tên/giá AI tự điền cho thao tác xóa hoặc thanh toán.
  if (result.operation === 'edit_item') {
    const fields = {};
    if (result.name !== null) fields.name = name(result.name);
    if (result.amount !== null) fields.priceText = money(result.amount);
    if (!Object.keys(fields).length) invalid();
    return reply(`Đang mở bản nháp sửa ${item.name}. Bấm Chốt để lưu thay đổi.`,
      { type: 'EDIT_ITEM', itemId: item.id, fields });
  }
  if (result.operation === 'pay_item' && item.status !== 'confirmed') invalid();
  return reply(`Hãy kiểm tra và xác nhận ${result.operation === 'pay_item' ? 'ghi nhận đã thanh toán' : 'xóa'} ${item.name}: ${formatVnd(item.amount)}.`,
    { type: result.operation === 'pay_item' ? 'PAY_ITEM' : 'REMOVE_ITEM', itemId: item.id });
}

/** Phát hiện cả thay đổi nháp trong lúc chờ mạng, không chỉ revision của kế hoạch. */
export const agentStateSignature = (state) => JSON.stringify([state.plan, state.trial, state.goalDraft]);

export function agentContext(state, protectedIds) {
  return {
    plan: { balance: state.plan.balance, reserve: state.plan.reserve, asOf: state.plan.asOf,
      plannedItems: state.plan.plannedItems, goal: state.plan.goal },
    budget: state.budget, goal: state.goal, protectedIds,
    draftInProgress: Boolean(state.trial || state.goalDraft),
  };
}
