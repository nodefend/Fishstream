import { formatVnd } from '../core/money.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el, renderNotices, setText } from './dom.js';

export function createOverview({ sampleItemIds, onTry, onEdit, onReload }) {
  const notices = el('div', { role: 'status', 'data-part': 'notices' });
  const message = el('p', { class: 'message', role: 'status', 'data-part': 'message' });
  const period = el('p', { class: 'muted' });
  const balance = el('dd', { 'data-part': 'balance' });
  const expected = el('dd', { 'data-part': 'expected' });
  const reserve = el('dd', { 'data-part': 'reserve' });
  const items = el('ul', { class: 'items', 'data-part': 'items' });
  const tryButton = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'try', onclick: onTry,
  }, 'Thử khoản chi');
  const perDay = el('p', { class: 'per-day', 'data-part': 'per-day' });
  const headline = el('p', { class: 'headline', 'data-part': 'headline' });
  const detail = el('p', { 'data-part': 'detail' });
  const steps = el('dl', { class: 'steps' });
  const result = el('section', { class: 'card result', 'aria-label': 'Mức có thể chi thêm' },
    el('p', { class: 'caption' }, 'Có thể chi thêm khoảng'),
    perDay, headline, detail,
    el('details', {}, el('summary', { class: 'button' }, 'Xem cách tính'), steps));

  const summaryCard = (label, value) => el('div', { class: 'card' }, el('dt', {}, label), value);

  const node = el('div', { class: 'shell' },
    el('header', { class: 'brand' }, 'Fishstream'),
    el('nav', { class: 'menu', 'aria-label': 'Menu chính' },
      el('span', { class: 'menu-item', 'aria-current': 'page' }, 'Tổng quan')),
    el('main', {},
      el('h1', {}, 'Kế hoạch tháng'), period, notices, message,
      el('dl', { class: 'summary' },
        summaryCard('Số dư thực tế', balance),
        summaryCard('Dự kiến trong kỳ', expected),
        summaryCard('Dự phòng muốn giữ', reserve)),
      el('div', { class: 'columns' },
        el('section', { class: 'card', 'aria-label': 'Khoản sắp chi' },
          el('h2', {}, 'Khoản sắp chi'), items, tryButton),
        result)));

  function itemRow(item) {
    const isSample = sampleItemIds.includes(item.id);
    const amount = formatVnd(item.amount);
    return el('li', { 'data-item': item.id },
      el('span', { class: 'item-name' }, item.name),
      el('span', { class: 'item-amount' }, amount),
      el('span', { class: 'muted item-note' }, isSample ? 'Khoản đã khai báo' : 'Đã chốt, chưa trả tiền'),
      ...(isSample ? [] : [el('button', {
        type: 'button', class: 'button small', 'data-edit': item.id,
        'aria-label': `Sửa giá ${item.name}, hiện là ${amount}`,
        onclick: () => onEdit(item.id),
      }, 'Sửa giá')]));
  }

  const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

  return {
    node,
    showMessage(text) { setText(message, text); },
    /** Danh sách được vẽ lại nên tiêu điểm phải đặt theo mã khoản. */
    focus(itemId) {
      const edit = [...items.querySelectorAll('[data-edit]')].find((b) => b.dataset.edit === itemId);
      (edit ?? tryButton).focus();
    },
    render(state) {
      const { plan, budget } = state;
      setText(period, `Dữ liệu minh họa · Còn ${budget.days} ngày trong kỳ`);
      renderNotices(notices, state, onReload);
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
