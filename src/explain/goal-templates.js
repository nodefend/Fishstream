import { formatVnd } from '../core/money.js';
import { formatDate } from './templates.js';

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
  const lines = [];
  // Lộ trình đã có lần ghi nhận: nêu số đã dành thực tế, mức cần dành chỉ tính cho các tháng còn lại.
  if (result.contributed > 0) {
    lines.push(`Đã dành thực tế ${formatVnd(result.saved)} (${formatVnd(result.saved - result.contributed)} `
      + `khi lập lộ trình, ${formatVnd(result.contributed)} đã ghi nhận).`);
  }
  lines.push(`Còn cần tích lũy ${formatVnd(result.remaining)}.`);
  if (result.required !== null) {
    lines.push(result.monthsLeft === undefined || result.monthsLeft === result.deadline
      ? `Để đủ trong ${result.deadline} tháng cần dành ${perMonth(result.required)}.`
      : `Để đủ trong hạn ${result.deadline} tháng, ${result.monthsLeft} tháng còn lại cần dành ${perMonth(result.required)}.`);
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

const KIND_LABELS = { actual: 'thực tế', expected: 'dự kiến', missed: 'chưa ghi nhận' };

/** Một mốc của tiến độ: số có ở cuối tháng, thực tế hay dự kiến. */
export function describeProgressMilestone({ period, kind, amount, reached }) {
  return `Tháng ${period}: ${formatVnd(amount)}${reached ? ', đủ tiền' : ''} (${KIND_LABELS[kind]})`;
}

/** Mốc đạt dự kiến so với lộ trình đã chốt. @param {import('../core/types.js').GoalProgress} progress */
export function describeReach({ reachedPeriod, plannedPeriods, delay, perPeriod }) {
  if (reachedPeriod === 0) return 'Đã đủ tiền';
  if (reachedPeriod === null) return 'Chưa thể đủ tiền với mức dành hiện tại';
  const base = `Dự kiến đủ tiền ở tháng ${reachedPeriod}`;
  // Mốc so sánh: từ số đã dành khi lập lộ trình, tháng nào cũng dành đủ mức của phương án, không mua thêm.
  const full = `khi tháng nào cũng dành đủ ${perMonth(perPeriod)}`;
  if (delay === null || delay === 0) return `${base}, đúng như ${full}`;
  return delay > 0
    ? `${base}, muộn ${delay} tháng so với ${full} (tháng ${plannedPeriods})`
    : `${base}, sớm ${-delay} tháng so với ${full} (tháng ${plannedPeriods})`;
}

/**
 * Căn cứ của phần so sánh lộ trình khi đã có lần ghi nhận hoặc khoản mua thêm. Rỗng khi tính như lộ trình mới.
 * @param {{startDate: string, initial: number, contributed: number, saved: number, purchases: number}} basis
 */
export function describeBasis({ startDate, initial, contributed, saved, purchases }) {
  if (contributed === 0 && purchases === 0) return '';
  const parts = [`Tính từ ngày bắt đầu lộ trình ${formatDate(startDate)}.`];
  if (contributed > 0) {
    parts.push(`Đã dành thực tế ${formatVnd(saved)} (${formatVnd(initial)} khi lập lộ trình, `
      + `${formatVnd(contributed)} đã ghi nhận); tháng đã ghi nhận dùng số thực góp.`);
  }
  parts.push(purchases > 0
    ? `Các tháng còn lại dùng mức dành của từng phương án, trừ khoản mua thêm ${formatVnd(purchases)} trong tháng đến hạn.`
    : 'Các tháng còn lại dùng mức dành của từng phương án.');
  return parts.join(' ');
}

/** Phần dành của kỳ hiện tại: đã ghi nhận, hoặc dự kiến sau khi trừ khoản mua trong kỳ. */
export function describeCurrentPeriod({ current, perPeriod }) {
  if (current.recorded !== null) {
    return `Tháng ${current.period}: đã ghi nhận ${formatVnd(current.recorded)}. `
      + 'Khoản mua trong tháng này đã nằm trong số thực góp, không trừ thêm.';
  }
  if (current.purchases > 0) {
    return `Tháng ${current.period}: dự kiến dành ${formatVnd(current.expected)} `
      + `(${formatVnd(perPeriod)} trừ khoản mua ${formatVnd(current.purchases)} trong tháng).`;
  }
  return `Tháng ${current.period}: dự kiến dành ${formatVnd(current.expected)}.`;
}

/**
 * Ảnh hưởng của khoản đang thử lên mục tiêu. Chỉ là phần dự kiến; số đã dành thực tế không đổi.
 * @param {string} name @param {{before: import('../core/types.js').GoalProgress, after: import('../core/types.js').GoalProgress}} impact
 */
export function describeGoalImpact(name, { before, after }) {
  const reach = (progress) => (progress.reachedPeriod === null ? 'chưa thể đủ' : `tháng ${progress.reachedPeriod}`);
  if (after.current.recorded !== null) {
    return `Mục tiêu ${name}: tháng ${after.current.period} đã ghi nhận ${formatVnd(after.current.recorded)} tiền đã dành, `
      + `nên khoản này không đổi mốc dự kiến (${reach(after)}).`;
  }
  const saving = after.current.expected === before.current.expected
    ? `tháng ${after.current.period} vẫn dự kiến dành ${formatVnd(after.current.expected)}`
    : `tháng ${after.current.period} dự kiến dành ${formatVnd(after.current.expected)} thay vì ${formatVnd(before.current.expected)}`;
  const time = after.reachedPeriod === before.reachedPeriod
    ? `mốc đủ tiền giữ ở ${reach(after)}`
    : `mốc đủ tiền chuyển từ ${reach(before)} sang ${reach(after)}`;
  return `Mục tiêu ${name}: ${saving}, ${time}. Số đã dành thực tế không đổi.`;
}

export const CONTRIBUTION_ERRORS = {
  empty: 'Nhập số tiền đã để riêng.',
  format: 'Chưa đúng. Nhập số nguyên, ví dụ 2200000 hoặc 2.200.000.',
  too_large: 'Quá lớn. Mức cao nhất là 1.000.000.000 đ mỗi lần.',
  zero: 'Số tiền phải lớn hơn 0 đ.',
};

export function describeContributed({ amount, progress, persisted }) {
  const text = `Đã ghi nhận ${formatVnd(amount)} tiền đã dành. Đã dành ${formatVnd(progress.saved)}, `
    + `còn thiếu ${formatVnd(progress.remaining)}. ${describeReach(progress)}. Số dư khả dụng không đổi.`;
  return persisted ? text : `${text} Dữ liệu chỉ giữ trong phiên này.`;
}

/** Câu báo sau khi sửa (kind 'edit') hoặc xóa (kind 'remove') một lần ghi tiền đã dành. */
export function describeContributionChanged({ kind, amount, progress, persisted }) {
  const head = kind === 'edit' ? `Đã sửa lần ghi thành ${formatVnd(amount)}.` : `Đã xóa lần ghi ${formatVnd(amount)}.`;
  const text = `${head} Đã dành ${formatVnd(progress.saved)}, còn thiếu ${formatVnd(progress.remaining)}. `
    + `${describeReach(progress)}. Số dư khả dụng không đổi.`;
  return persisted ? text : `${text} Dữ liệu chỉ giữ trong phiên này.`;
}

/** Lý do chưa sửa hoặc xóa được lần ghi. */
export const CONTRIBUTION_CHANGE_REFUSED = {
  plan_changed: 'Kế hoạch vừa thay đổi nên chưa lưu. Mở lại lần ghi để xem số mới.',
  not_found: 'Lần ghi này không còn.',
  no_change: 'Số tiền chưa đổi.',
  draft_in_progress: 'Hãy đóng bản nháp đang mở rồi thử lại.',
};

export const CONTRIBUTION_NOTE ='Khoản dành được lập sau mỗi lần nhận thu nhập, '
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
