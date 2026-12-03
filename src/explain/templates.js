import { formatVnd } from '../core/money.js';

// Mẫu câu điền số do bộ tính và store trả về. Không tính thêm số tiền nào ở đây.

/** Dùng được cho kết quả bộ tính và cho cảnh báo của store. */
function describeShortage(status, shortCost, shortTotal) {
  if (status === 'short_reserve') {
    return {
      headline: `Thiếu ${formatVnd(shortTotal)} dự phòng`,
      detail: 'Các chi phí trong kỳ vẫn được đáp ứng.',
    };
  }
  return {
    headline: `Thiếu ${formatVnd(shortCost)} chi phí`,
    detail: `Cần thêm tổng cộng ${formatVnd(shortTotal)} để vừa trả chi phí vừa giữ đủ dự phòng `
      + `(đã gồm ${formatVnd(shortCost)} thiếu chi phí).`,
  };
}

/** @param {import('../core/types.js').BudgetResult} result */
export function describeBudget(result) {
  if (result.status !== 'ok') {
    return describeShortage(result.status, result.shortCost, result.shortTotal);
  }
  return {
    headline: 'Đủ giữ dự phòng',
    detail: `Sau khi dành tiền cho chi phí dự kiến và dự phòng, còn ${formatVnd(result.available)} `
      + `trong ${result.days} ngày.`,
  };
}

/** Cảnh báo trước khi chốt, lấy đúng số trong confirmation của store. */
export function describeConfirmation({ reason, shortCost, shortTotal }) {
  return describeShortage(reason, shortCost, shortTotal);
}

export function formatPerDay(perDay) {
  return perDay === null ? 'Kỳ đã kết thúc' : `${formatVnd(perDay)}/ngày`;
}

export function formatChange(value) {
  return value > 0 ? `+${formatVnd(value)}` : formatVnd(value);
}

export const PRICE_ERRORS = {
  empty: 'Giá đang trống. Nhập giá để xem kết quả.',
  format: 'Giá chưa đúng. Nhập số nguyên, ví dụ 800000 hoặc 800.000.',
  too_large: 'Giá quá lớn. Mức cao nhất là 1.000.000.000 đ.',
};

export const NAME_ERRORS = {
  empty: 'Nhập tên khoản muốn mua.',
  too_large: 'Tên dài quá 60 ký tự.',
};

export function describeAutoName(name) {
  return `Để trống thì dùng tên "${name}".`;
}

const NOT_SAVED = 'Thay đổi này chưa lưu được để mở lại.';

export function describeRemoved({ name, persisted }) {
  return `Đã xóa ${name}. ${persisted ? 'Số dư thực tế không đổi.' : NOT_SAVED}`;
}

export function describeRestored({ name, persisted }) {
  return `Đã khôi phục ${name}.${persisted ? '' : ` ${NOT_SAVED}`}`;
}

/** Ngày ISO thành ngày/tháng/năm. */
export function formatDate(iso) {
  return iso.split('-').reverse().join('/');
}

export function describePaid({ name, amount, remaining, persisted }) {
  const left = remaining > 0 ? ` Còn phải trả ${formatVnd(remaining)}.` : '';
  return persisted
    ? `Đã ghi nhận thanh toán ${name}: ${formatVnd(amount)}.${left}`
    : `Đã ghi nhận thanh toán ${name}: ${formatVnd(amount)} trong phiên này. ${NOT_SAVED}${left}`;
}

/** Tình trạng của khoản còn phải trả. */
export function describeDue({ isSample, overdue, paid, amount }) {
  if (paid > 0) {
    const progress = `đã trả ${formatVnd(paid)} trên ${formatVnd(amount)}`;
    return overdue ? `Quá hạn, ${progress}` : `Đã chốt, ${progress}`;
  }
  if (overdue) return 'Quá hạn, chưa trả tiền';
  return isSample ? 'Khoản đã khai báo' : 'Đã chốt, chưa trả tiền';
}

/** Lý do số tiền của lần thanh toán chưa dùng được. */
export function describePaymentError(error, { remaining, balance }) {
  return {
    empty: 'Nhập số tiền đã trả.',
    format: 'Số tiền chưa đúng. Nhập số nguyên dương, ví dụ 150000 hoặc 150.000.',
    too_large: 'Số tiền quá lớn. Mức cao nhất là 1.000.000.000 đ.',
    zero: 'Số tiền phải lớn hơn 0 đ.',
    over_remaining: `Khoản này chỉ còn phải trả ${formatVnd(remaining)}.`,
    over_balance: `Số dư trong app chỉ còn ${formatVnd(balance)}. Nếu số dư chưa đúng, bấm Hủy rồi vào Thiết lập `
      + 'nhập số dư trước khi trả khoản này.',
  }[error];
}

/** Chưa ghi nhận được thanh toán. conflict đã có thông báo chung. */
export function describePaymentRefused({ status }) {
  return {
    already_paid: 'Khoản này đã được ghi nhận trả đủ trước đó.',
    already_recorded: 'Lần thanh toán này đã được ghi nhận trước đó.',
    plan_changed: 'Kế hoạch vừa thay đổi nên chưa ghi nhận. Mở lại khoản này để xem số mới.',
  }[status] ?? '';
}

/** Thông báo cần hiện theo trạng thái store. action: 'reload' thì kèm nút tải bản mới. */
export function describeNotices({ notice, source, trial, goalDraft }) {
  const messages = [];
  if (notice === 'changed_elsewhere') {
    const lost = [
      (trial || goalDraft) && 'bản nháp đang thử',
      source === 'session' && 'kế hoạch chỉ giữ trong phiên này',
    ].filter(Boolean).join(' và ');
    messages.push({
      text: 'Kế hoạch đã thay đổi ở nơi khác nên chưa thể chốt.'
        + (lost ? ` Tải bản mới sẽ bỏ ${lost}.` : ''),
      action: 'reload',
    });
  }
  if (notice === 'corrupt_data') {
    messages.push({
      text: 'Không đọc được kế hoạch đã lưu nên đang mở hồ sơ mẫu. Bản cũ được giữ lại nếu trình duyệt cho phép.',
    });
  }
  if (notice === 'newer_data') {
    messages.push({
      text: 'Kế hoạch đã lưu thuộc phiên bản Fishstream mới hơn. Bản đó không bị ghi đè.',
    });
  }
  if (source === 'session') {
    messages.push({
      text: 'Kế hoạch đã chốt chỉ giữ trong phiên này và chưa được lưu để mở lại. Tải lại hoặc đóng trang sẽ mất.',
    });
  } else if (notice === 'session_only' || notice === 'newer_data') {
    messages.push({
      text: 'Trình duyệt này hiện không lưu được. Kế hoạch bạn chốt sẽ không mở lại được sau khi tải lại trang.',
    });
  }
  return messages;
}

export function describeCommitted(persisted) {
  return persisted
    ? 'Đã chốt và lưu kế hoạch. Số dư thực tế không đổi.'
    : 'Đã chốt trong phiên này nhưng chưa lưu được để mở lại. Số dư thực tế không đổi.';
}
