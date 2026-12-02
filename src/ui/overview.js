import { formatVnd } from '../core/money.js';
import { describeBudget, describeDue, formatPerDay } from '../explain/templates.js';
import { el, setText } from './dom.js';

export function createOverview({ sampleItemIds, onTry, onPay, onEdit, onRemove, onGoal }) {
  const period = el('p', { class: 'muted' });
  const balance = el('dd', { 'data-part': 'balance' });
  const expected = el('dd', { 'data-part': 'expected' });
  const reserve = el('dd', { 'data-part': 'reserve' });
  const items = el('ul', { class: 'items', 'data-part': 'items' });
  const paidItems = el('ul', { class: 'items', 'data-part': 'paid-items' });
  const paidGroup = el('div', {}, el('h3', {}, 'Đã thanh toán'), paidItems);
  const tryButton = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'try', onclick: onTry,
  }, 'Thử khoản chi');
  const goalButton = el('button', {
    type: 'button', class: 'button', 'data-action': 'overview-goal', onclick: onGoal,
  });
  const perDay = el('p', { class: 'per-day', 'data-part': 'per-day' });
  const headline = el('p', { class: 'headline', 'data-part': 'headline' });
  const detail = el('p', { 'data-part': 'detail' });
  const steps = el('dl', { class: 'steps' });
  const result = el('section', { class: 'card result', 'aria-label': 'Mức có thể chi thêm' },
    el('p', { class: 'caption' }, 'Có thể chi thêm khoảng'),
    perDay, headline, detail,
    el('details', {}, el('summary', { class: 'button' }, 'Xem cách tính'), steps));

  const summaryCard = (label, value) => el('div', { class: 'card' }, el('dt', {}, label), value);

  const node = el('section', { class: 'page' },
    el('h1', {}, 'Kế hoạch tháng'), period,
    el('dl', { class: 'summary' },
      summaryCard('Số dư thực tế', balance),
      summaryCard('Dự kiến trong kỳ', expected),
      summaryCard('Dự phòng muốn giữ', reserve)),
    el('div', { class: 'columns' },
      el('section', { class: 'card', 'aria-label': 'Khoản sắp chi' },
        el('h2', {}, 'Khoản sắp chi'), items, paidGroup,
        el('div', { class: 'actions' }, tryButton, goalButton)),
      result));

  function paidRow({ id, name, amount }) {
    return el('li', { 'data-item': id },
      el('span', { class: 'item-name' }, name),
      el('span', { class: 'item-amount' }, formatVnd(amount)),
      el('span', { class: 'muted item-note' }, 'Đã thanh toán'));
  }

  /** Số tiền của dòng là phần còn phải trả, để cộng các dòng ra đúng dự kiến. */
  function itemRow(item, { paid, remaining }, asOf) {
    const isSample = sampleItemIds.includes(item.id);
    const amount = formatVnd(remaining);
    const note = describeDue({ isSample, overdue: item.dueDate < asOf, paid, amount: item.amount });
    const payButton = item.status === 'confirmed' && remaining > 0 ? [el('button', {
      type: 'button', class: 'button small', 'data-pay': item.id,
      'aria-label': `Ghi nhận thanh toán ${item.name}, còn phải trả ${amount}`,
      // Cú bấm nối tiếp sau khi xác nhận không được mở thêm một lần thanh toán.
      onclick: (event) => { if (event.detail <= 1) onPay(item.id); },
    }, 'Ghi nhận thanh toán')] : [];
    return el('li', { 'data-item': item.id },
      el('span', { class: 'item-name' }, item.name),
      el('span', { class: 'item-amount' }, amount),
      el('span', { class: 'muted item-note' }, note),
      // Tiền trọ, tiền ăn của hồ sơ chỉ ghi nhận thanh toán; không sửa, không xóa.
      ...(isSample ? (payButton.length ? [el('div', { class: 'item-actions' }, ...payButton)] : [])
        : [el('div', { class: 'item-actions' },
        ...payButton,
        // Khoản đã có giao dịch thì không sửa, không xóa được.
        ...(paid > 0 ? [] : [el('button', {
          type: 'button', class: 'button small', 'data-edit': item.id,
          'aria-label': `Sửa ${item.name}, hiện là ${amount}`,
          onclick: () => onEdit(item.id),
        }, 'Sửa'),
        el('button', {
          type: 'button', class: 'button small', 'data-remove': item.id,
          'aria-label': `Xóa ${item.name}, ${amount}`,
          onclick: () => onRemove(item),
        }, 'Xóa')]))]));
  }

  const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

  return {
    node,
    /** Danh sách được vẽ lại nên tiêu điểm phải đặt theo mã khoản. */
    focus(itemId) {
      const edit = [...items.querySelectorAll('[data-edit]')].find((b) => b.dataset.edit === itemId);
      (edit ?? tryButton).focus();
    },
    focusRemove(itemId) {
      [...items.querySelectorAll('[data-remove]')].find((b) => b.dataset.remove === itemId)?.focus();
    },
    focusPay(itemId) {
      [...items.querySelectorAll('[data-pay]')].find((b) => b.dataset.pay === itemId)?.focus();
    },
    render(state) {
      const { plan, budget } = state;
      setText(period, `Dữ liệu minh họa · Còn ${budget.days} ngày trong kỳ`);
      setText(goalButton, state.goal ? 'Xem mục tiêu' : 'Tạo mục tiêu');
      setText(balance, formatVnd(budget.balance));
      setText(expected, formatVnd(budget.expected));
      setText(reserve, formatVnd(budget.reserve));
      items.replaceChildren(...plan.plannedItems
        .filter(({ status }) => status !== 'dismissed' && status !== 'paid')
        .map((item) => itemRow(item, state.payments[item.id], plan.asOf)));
      const paid = plan.plannedItems.filter(({ status }) => status === 'paid');
      paidGroup.hidden = paid.length === 0;
      paidItems.replaceChildren(...paid.map(paidRow));

      const text = describeBudget(budget);
      result.dataset.status = budget.status;
      setText(perDay, formatPerDay(budget.perDay));
      setText(headline, text.headline);
      setText(detail, text.detail);
      steps.replaceChildren(
        ...row('Số dư thực tế', formatVnd(budget.balance)),
        ...row('Trừ dự kiến trong kỳ', formatVnd(budget.expected)),
        ...row('Còn trước dự phòng', formatVnd(budget.beforeReserve)),
        ...row('Trừ dự phòng muốn giữ', formatVnd(budget.reserve)),
        ...row('Có thể chia cho chi thêm', formatVnd(budget.available)),
        ...row('Số ngày, tính cả hôm nay', String(budget.days)),
        ...row('Mức mỗi ngày, làm tròn xuống, thấp nhất 0 đ', formatPerDay(budget.perDay)),
      );
    },
  };
}
