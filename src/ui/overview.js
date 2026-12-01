import { formatVnd } from '../core/money.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el, setText } from './dom.js';

export function createOverview({ sampleItemIds, onTry, onEdit, onRemove, onGoal }) {
  const period = el('p', { class: 'muted' });
  const balance = el('dd', { 'data-part': 'balance' });
  const expected = el('dd', { 'data-part': 'expected' });
  const reserve = el('dd', { 'data-part': 'reserve' });
  const items = el('ul', { class: 'items', 'data-part': 'items' });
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
        el('h2', {}, 'Khoản sắp chi'), items, el('div', { class: 'actions' }, tryButton, goalButton)),
      result));

  function itemRow(item) {
    const isSample = sampleItemIds.includes(item.id);
    const amount = formatVnd(item.amount);
    return el('li', { 'data-item': item.id },
      el('span', { class: 'item-name' }, item.name),
      el('span', { class: 'item-amount' }, amount),
      el('span', { class: 'muted item-note' }, isSample ? 'Khoản đã khai báo' : 'Đã chốt, chưa trả tiền'),
      ...(isSample ? [] : [el('div', { class: 'item-actions' },
        el('button', {
          type: 'button', class: 'button small', 'data-edit': item.id,
          'aria-label': `Sửa ${item.name}, hiện là ${amount}`,
          onclick: () => onEdit(item.id),
        }, 'Sửa'),
        el('button', {
          type: 'button', class: 'button small', 'data-remove': item.id,
          'aria-label': `Xóa ${item.name}, ${amount}`,
          onclick: () => onRemove(item),
        }, 'Xóa'))]));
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
    render(state) {
      const { plan, budget } = state;
      setText(period, `Dữ liệu minh họa · Còn ${budget.days} ngày trong kỳ`);
      setText(goalButton, state.goal ? 'Xem mục tiêu' : 'Tạo mục tiêu');
      setText(balance, formatVnd(budget.balance));
      setText(expected, formatVnd(budget.expected));
      setText(reserve, formatVnd(budget.reserve));
      items.replaceChildren(...plan.plannedItems
        .filter(({ status }) => status !== 'dismissed').map(itemRow));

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
