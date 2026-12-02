import { categoryLabel } from '../core/ledger.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from './templates.js';

const NOT_SAVED = 'Dữ liệu chỉ giữ trong phiên này.';

/**
 * Số tiền hiển thị của một dòng Lịch sử. Khoản chi giữ dạng cũ; khoản thu và dòng đảo khoản chi làm số dư tăng
 * nên có dấu cộng; dòng đảo khoản thu làm số dư giảm nên có dấu trừ.
 */
export function describeEntryAmount(transaction, original) {
  if (transaction.type === 'income') return `+${formatVnd(transaction.amount)}`;
  if (transaction.type === 'reversal') {
    return `${original?.type === 'income' ? '−' : '+'}${formatVnd(transaction.amount)}`;
  }
  return formatVnd(transaction.amount);
}

/**
 * Dòng mô tả của một giao dịch ở Lịch sử.
 * @param {object} transaction
 * @param {{price?: number, original?: object, state: 'effective' | 'reversed' | 'replaced'}} context
 */
export function describeEntry(transaction, { price, original, state }) {
  const { type, category, plannedItemId, amount, date } = transaction;
  const parts = [];
  if (type === 'income') parts.push('Thu');
  else if (type === 'reversal') {
    parts.push(`Đảo giao dịch ngày ${formatDate(original.date)}`);
  } else {
    parts.push('Chi');
    if (category !== undefined) parts.push(categoryLabel(category));
    if (plannedItemId !== undefined) parts.push(amount === price ? 'Đã thanh toán' : 'Trả một phần');
  }
  parts.push(formatDate(date));
  if (transaction.replaces !== undefined) parts.push('Bản sửa');
  if (state === 'reversed') parts.push('Đã đảo');
  if (state === 'replaced') parts.push('Đã sửa');
  return parts.join(' · ');
}

export const ENTRY_ERRORS = {
  invalid_type: 'Chọn khoản thu hoặc khoản chi.',
  invalid_name: 'Nhập tên khoản, tối đa 60 ký tự.',
  invalid_date: 'Nhập ngày hợp lệ.',
  invalid_category: 'Chọn danh mục cho khoản chi.',
  plan_changed: 'Kế hoạch đã thay đổi. Mở lại hộp để ghi.',
  draft_in_progress: 'Hãy đóng bản nháp đang mở rồi ghi lại.',
};

/** Lý do số tiền chưa dùng được khi ghi hoặc sửa giao dịch. */
export function describeAmountError(error, { balance, remaining } = {}) {
  return {
    empty: 'Nhập số tiền.',
    format: 'Số tiền chưa đúng. Nhập số nguyên dương, ví dụ 150000 hoặc 150.000.',
    too_large: 'Số tiền quá lớn.',
    zero: 'Số tiền phải lớn hơn 0 đ. Muốn bỏ giao dịch thì dùng Đảo.',
    over_balance: balance === undefined
      ? 'Số dư sau khi ghi sẽ âm. Kiểm tra lại số tiền hoặc số dư trong Thiết lập.'
      : `Số dư sau khi ghi sẽ âm (số dư hiện có ${formatVnd(balance)}).`,
    over_remaining: remaining === undefined
      ? 'Số tiền làm phần đã trả vượt giá khoản dự kiến.'
      : `Khoản này chỉ nhận tối đa ${formatVnd(remaining)} cho lần trả này.`,
  }[error] ?? 'Nhập số tiền hợp lệ bằng VND.';
}

export const CORRECTION_ERRORS = {
  ...ENTRY_ERRORS,
  not_found: 'Không còn giao dịch này. Mở lại Lịch sử.',
  not_editable: 'Dòng đảo không sửa được.',
  already_reversed: 'Giao dịch này đã được đảo hoặc sửa trước đó.',
  already_recorded: 'Lần sửa này đã được ghi.',
  no_change: 'Chưa có gì thay đổi so với giao dịch đang có.',
  meal_link: 'Giao dịch gắn với bữa ăn phải giữ danh mục Ăn uống. Muốn bỏ liên kết, hãy đảo giao dịch.',
  outside_menu_period: 'Ngày của giao dịch gắn với bữa ăn phải nằm trong kỳ thực đơn.',
  link_changed: 'Không đổi được liên kết của giao dịch.',
  type_changed: 'Không đổi được loại giao dịch. Hãy đảo rồi ghi khoản mới.',
  plan_changed: 'Kế hoạch đã thay đổi. Mở lại giao dịch để xem số mới.',
};

/** Câu báo sau khi ghi khoản thu hoặc khoản chi phát sinh. */
export function describeEntryRecorded({ type, name, amount, persisted }) {
  const text = type === 'income' ? `Đã ghi khoản thu ${name}: +${formatVnd(amount)}.`
    : `Đã ghi khoản chi ${name}: ${formatVnd(amount)}.`;
  return persisted ? text : `${text} ${NOT_SAVED}`;
}

/** Câu báo sau khi sửa hoặc đảo giao dịch. */
export function describeCorrected({ kind, preview, persisted }) {
  const head = kind === 'edit' ? `Đã sửa giao dịch ${preview.original.name}.` : `Đã đảo giao dịch ${preview.original.name}.`;
  const text = `${head} Số dư ${formatVnd(preview.balance.after)}.`;
  return persisted ? text : `${text} ${NOT_SAVED}`;
}

const MEAL_LABELS = { breakfast: 'sáng', lunch: 'trưa', dinner: 'tối' };

/**
 * Các dòng xem lại trước khi xác nhận sửa hoặc đảo: [nhãn, giá trị].
 * Chỉ dùng số store trả về.
 */
export function describeCorrectionReview(preview) {
  const { original, replacement, balance, item, meal } = preview;
  const rows = [];
  const label = (t) => (t.type === 'income' ? 'Thu' : (categoryLabel(t.category) ?? 'Thanh toán khoản dự kiến'));
  if (replacement) {
    if (replacement.name !== original.name) rows.push(['Tên', `${original.name} → ${replacement.name}`]);
    if (replacement.amount !== original.amount) {
      rows.push(['Số tiền', `${formatVnd(original.amount)} → ${formatVnd(replacement.amount)}`]);
    }
    if (replacement.date !== original.date) rows.push(['Ngày', `${formatDate(original.date)} → ${formatDate(replacement.date)}`]);
    if (replacement.category !== original.category) rows.push(['Danh mục', `${label(original)} → ${label(replacement)}`]);
  } else {
    rows.push(['Giao dịch đảo', `${original.name}, ${formatVnd(original.amount)}, ${formatDate(original.date)}`]);
  }
  rows.push(['Số dư', `${formatVnd(balance.before)} → ${formatVnd(balance.after)}`]);
  if (item) {
    rows.push([`Còn phải trả: ${item.name}`, `${formatVnd(item.before.remaining)} → ${formatVnd(item.after.remaining)}`]);
    rows.push(['Trạng thái khoản', item.paidAfter ? 'Đã thanh toán' : 'Chưa trả đủ']);
  }
  if (meal) {
    rows.push([`Bữa ${MEAL_LABELS[meal.slot]} ${formatDate(meal.date)}`,
      meal.reopened ? 'Quay về chưa thực hiện' : 'Vẫn là bữa đã ăn, dùng giao dịch mới']);
  }
  return rows;
}

/** Ghi chú dưới phần xem lại. */
export function describeCorrectionNote(preview) {
  return preview.kind === 'edit'
    ? 'Giao dịch gốc được giữ trong Lịch sử với nhãn “Đã sửa”. Tổng chi theo danh mục và theo kỳ chỉ tính bản sửa.'
    : 'Giao dịch gốc được giữ trong Lịch sử với nhãn “Đã đảo”, kèm một dòng đảo. Tổng chi không còn tính giao dịch này.';
}
