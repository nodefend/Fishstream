import { formatVnd } from '../core/money.js';

// Mẫu câu cho lộ trình và thiết lập, điền số do bộ tính trả về. Không tính thêm số tiền nào ở đây.

const perMonth = (amount) => `${formatVnd(amount)}/tháng`;

const AMOUNT_ERRORS = {
  empty: 'Ô này đang trống.',
  format: 'Chưa đúng. Nhập số nguyên, ví dụ 800000 hoặc 800.000.',
  too_large: 'Quá lớn. Mức cao nhất là 1.000.000.000 đ.',
  zero: 'Số tiền cần phải lớn hơn 0 đ.',
};

export const SETTINGS_ERRORS = AMOUNT_ERRORS;

export const GOAL_ERRORS = {
  name: { empty: 'Nhập tên mục tiêu.', too_large: 'Tên dài quá 60 ký tự.' },
  target: AMOUNT_ERRORS,
  saved: AMOUNT_ERRORS,
  deadline: {
    format: 'Chưa đúng. Nhập số tháng nguyên từ 1, hoặc để trống.',
    too_large: 'Quá dài. Nhiều nhất là 600 tháng.',
  },
};

/** Câu tóm tắt dưới biểu mẫu mục tiêu. @param {import('../core/types.js').GoalResult} result */
export function describeGoal(result) {
  if (result.remaining === 0) return 'Mục tiêu đã đủ tiền, không cần lập lộ trình.';
  const lines = [`Còn cần tích lũy ${formatVnd(result.remaining)}.`];
  if (result.required !== null) {
    lines.push(`Để đủ trong ${result.deadline} tháng cần dành ${perMonth(result.required)}.`);
  }
  lines.push(`Mức chi hiện tại cho phép dành ${perMonth(result.currentPerPeriod)}.`);
  if (result.extraNeeded !== null) {
    lines.push(result.extraNeeded > 0
      ? `Cần dành thêm ${perMonth(result.extraNeeded)}.`
      : 'Mức hiện tại đã đủ để kịp hạn.');
  }
  return lines.join(' ');
}

export function optionTitle({ totalCut }) {
  return totalCut === 0 ? 'Giữ mức chi hiện tại' : `Giảm ${perMonth(totalCut)}`;
}

/** @param {import('../core/types.js').GoalOption} option */
export function describeOption(option, { deadline }) {
  if (option.status === 'reached') return { saving: perMonth(option.perPeriod), time: 'Đã đủ tiền', gap: '' };
  if (option.status === 'unreachable') {
    const cause = option.deficit > 0
      ? `Các khoản đã khai báo vượt thu nhập ${perMonth(option.deficit)}.`
      : 'Không còn tiền để dành mỗi tháng.';
    return {
      saving: perMonth(option.perPeriod),
      time: 'Chưa thể đủ tiền với phương án này',
      gap: deadline === null ? cause
        : `${cause} Đến hạn ${deadline} tháng còn thiếu ${formatVnd(option.shortAtDeadline)}.`,
    };
  }
  let time = `Đủ tiền sau ${option.periods} tháng`;
  let gap = '';
  if (option.status === 'on_time') time += ' · Đúng hạn';
  if (option.status === 'late') {
    time += ` · Muộn ${option.latePeriods} tháng`;
    gap = `Đến hạn ${deadline} tháng còn thiếu ${formatVnd(option.shortAtDeadline)}. `
      + `Muốn kịp hạn cần dành thêm ${perMonth(option.shortPerPeriod)}.`;
  }
  if (option.lastAmount !== option.perPeriod) {
    gap = `${gap} Tháng cuối chỉ cần ${formatVnd(option.lastAmount)}.`.trim();
  }
  return { saving: perMonth(option.perPeriod), time, gap };
}

export function describeAdjustment({ name, before, limit, cut }) {
  return `${name}: từ ${formatVnd(before)} còn tối đa ${formatVnd(limit)}, giảm ${formatVnd(cut)}`;
}

/** Chênh lệch khoản dành so với mức chi hiện tại. */
export function describeDifference({ totalCut, perPeriod }, { currentPerPeriod }) {
  return totalCut === 0
    ? `Dành ${perMonth(perPeriod)}, bằng mức hiện tại.`
    : `Hiện dành được ${perMonth(currentPerPeriod)}. Sau điều chỉnh dành ${perMonth(perPeriod)}.`;
}

export function describeMilestone({ period, amount }) {
  return `Tháng ${period}: ${formatVnd(amount)}`;
}

export const CONTRIBUTION_NOTE = 'Khoản dành được lập sau mỗi lần nhận thu nhập, '
  + 'nên chưa tính vào dự kiến của kỳ này.';

export function describeGoalCommitted(persisted) {
  return persisted
    ? 'Đã chốt và lưu lộ trình. Số dư và số đã dành thực tế không đổi.'
    : 'Đã chốt lộ trình trong phiên này nhưng chưa lưu được để mở lại. Số dư và số đã dành thực tế không đổi.';
}

export function describeSettingsSaved(persisted) {
  return persisted
    ? 'Đã lưu số dư và quỹ dự phòng.'
    : 'Đã đổi số dư và quỹ dự phòng trong phiên này nhưng chưa lưu được để mở lại.';
}
