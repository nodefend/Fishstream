import { formatVnd } from '../core/money.js';
import { MAX_MONTHS } from '../core/savings.js';

// Mẫu câu cho phần so sánh khi gửi tiết kiệm. Không tính thêm số tiền nào ở đây.

const count = (number) => formatVnd(number).replace(' đ', '');

export const RATE_ERRORS = {
  empty: 'Nhập lãi suất. Không tính lãi thì nhập 0.',
  negative: 'Lãi suất không được âm.',
  format: 'Chưa đúng. Nhập số, nhiều nhất 4 chữ số lẻ, ví dụ 6 hoặc 5,5.',
  too_large: 'Quá lớn. Mức cao nhất là 100%/năm.',
};

export const METHOD_LABELS = {
  none: { name: 'Không tính lãi', note: '' },
  simple: { name: 'Lãi đơn', note: 'Lãi giữ riêng, chỉ tiền gốc sinh lãi' },
  compound: { name: 'Lãi kép', note: 'Lãi nhập gốc mỗi tháng và tiếp tục sinh lãi' },
};

export const COLUMNS = ['Tiền gốc tích lũy', 'Tiền lãi dự kiến', 'Tổng tiền tại hạn', 'Còn thiếu tại hạn', 'Tháng đạt mục tiêu'];

const REACH = {
  already: () => 'Đã đạt',
  reached: (month) => `Tháng ${count(month)}`,
  unreachable: () => 'Không thể đạt với dữ liệu hiện tại',
  out_of_range: () => `Chưa đạt trong ${count(MAX_MONTHS)} tháng mô phỏng`,
};

export function describeReach({ status, reachedMonth }) {
  return REACH[status](reachedMonth);
}

/** Năm ô của một dòng, cùng thứ tự với COLUMNS. */
export function describeSavingsRow(row) {
  const { atDeadline } = row;
  const money = (amount) => (amount === null ? 'Vượt phạm vi hiển thị' : formatVnd(amount));
  const amounts = atDeadline
    ? [atDeadline.principal, atDeadline.interest, atDeadline.total, atDeadline.short].map(money)
    : Array(4).fill('Chưa đặt hạn');
  return [...amounts, describeReach(row)];
}

export function describeSavingsInput({ target, saved, deadline, contribution }) {
  return `Mục tiêu ${formatVnd(target)}. Đã dành ${formatVnd(saved)}. Góp ${formatVnd(contribution)} `
    + `cuối mỗi tháng. ${deadline === null ? 'Chưa đặt hạn mong muốn.' : `Hạn mong muốn ${deadline} tháng.`}`;
}

export function describeAdvantage({ compoundAdvantage, deadline }) {
  return compoundAdvantage === null ? ''
    : `Sau ${deadline} tháng, lãi kép hơn lãi đơn ${formatVnd(compoundAdvantage)}.`;
}

/** Câu ngắn cho trình đọc màn hình khi kết quả đổi. */
export function summarizeSavings({ rows }) {
  return rows.map((row) => `${METHOD_LABELS[row.id].name}: ${describeReach(row)}`).join('. ');
}

export const SAVINGS_NOTES = [
  'Đây là mô phỏng theo lãi suất cố định do bạn nhập, không phải lãi suất của ngân hàng nào. Chưa tính thuế, phí và lạm phát.',
  'Mỗi tháng tính lãi trên tiền đầu tháng rồi mới cộng khoản góp cuối tháng. Cả ba dòng góp đều đến hết hạn, kể cả khi đã đạt mục tiêu.',
  'Phần này chỉ để xem. Không ghi giao dịch, không đổi số dư, quỹ dự phòng, số đã dành hay lộ trình đã chốt.',
];
