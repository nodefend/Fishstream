import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { el } from './dom.js';

/** Trang Lịch sử: giao dịch đã ghi, mới nhất ở trên. Chỉ đọc. */
export function createHistory() {
  const empty = el('p', { class: 'muted' }, 'Chưa có giao dịch nào.');
  const list = el('ul', { class: 'items', 'data-part': 'history' });
  const node = el('section', { class: 'page' },
    el('h1', { tabindex: '-1' }, 'Lịch sử'),
    el('p', { class: 'muted' }, 'Giao dịch đã ghi nhận'),
    el('section', { class: 'card', 'aria-label': 'Danh sách giao dịch' }, empty, list));

  return {
    node,
    focus() { node.querySelector('h1').focus(); },
    render({ plan }) {
      const prices = new Map(plan.plannedItems.map((item) => [item.id, item.amount]));
      empty.hidden = plan.transactions.length > 0;
      list.hidden = plan.transactions.length === 0;
      list.replaceChildren(...plan.transactions.toReversed().map(({ id, name, amount, date, plannedItemId }) => el(
        'li',
        { 'data-transaction': id, 'data-planned-item': plannedItemId },
        el('span', { class: 'entry-name' }, name),
        el('span', { class: 'item-amount' }, formatVnd(amount)),
        el('span', { class: 'muted' },
          `Chi · ${amount === prices.get(plannedItemId) ? 'Đã thanh toán' : 'Trả một phần'} · ${formatDate(date)}`),
      )));
    },
  };
}
