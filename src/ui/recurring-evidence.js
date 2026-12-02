import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { el } from './dom.js';

const cadenceLabels = {
  monthly: 'Hằng tháng',
  weekly: 'Hằng tuần',
  frequent: 'Nhiều lần mỗi tuần',
  long: 'Ứng viên chu kỳ dài',
};

export function recurringEvidence({ id, name, dueDate, cadence, evidence, amount, declared }) {
  return el('details', { class: 'recurring-evidence' },
    el('summary', {
      'data-recurring-evidence': id, 'aria-label': `Xem bằng chứng ${name}, ngày ${formatDate(dueDate)}`,
    }, 'Xem bằng chứng'),
    el('p', { class: 'muted' }, `${cadenceLabels[cadence]} · Trung vị ${formatVnd(amount)} · Giao dịch mẫu`),
    ...(declared ? [el('p', {}, 'Trùng khoản đã khai báo. Dự kiến dùng giá đã khai báo một lần.')] : []),
    el('dl', { class: 'steps' }, ...evidence.flatMap((entry) => [
      el('dt', {}, `${formatDate(entry.date)} · ${entry.name}`), el('dd', {}, formatVnd(entry.amount)),
    ])));
}
