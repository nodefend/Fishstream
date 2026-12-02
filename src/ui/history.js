import { FOOD_CATEGORY, FOOD_LABEL } from '../core/ledger.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { el } from './dom.js';

/** Trang Lịch sử: giao dịch đã ghi, mới nhất ở trên. */
export function createHistory({ onFoodEntry }) {
  const empty = el('p', { class: 'muted' }, 'Chưa có giao dịch nào.');
  const list = el('ul', { class: 'items', 'data-part': 'history' });
  const node = el('section', { class: 'page' },
    el('h1', { tabindex: '-1' }, 'Lịch sử'),
    el('div', { class: 'actions' }, el('button', {
      type: 'button', class: 'button primary', 'data-action': 'food-entry', onclick: () => onFoodEntry(),
    }, 'Ghi chi ăn uống')),
    el('section', { class: 'card', 'aria-label': 'Danh sách giao dịch' }, empty, list));

  return {
    node,
    focus() { node.querySelector('h1').focus(); },
    render({ plan }) {
      const prices = new Map(plan.plannedItems.map((item) => [item.id, item.amount]));
      empty.hidden = plan.transactions.length > 0;
      list.hidden = plan.transactions.length === 0;
      list.replaceChildren(...plan.transactions.toReversed().map(({ id, name, amount, date, plannedItemId, category }) => el(
        'li',
        { 'data-transaction': id, 'data-planned-item': plannedItemId ?? false },
        el('span', { class: 'entry-name' }, name),
        el('span', { class: 'item-amount' }, formatVnd(amount)),
        el('span', { class: 'muted' },
          `Chi · ${category === FOOD_CATEGORY ? FOOD_LABEL
            : (amount === prices.get(plannedItemId) ? 'Đã thanh toán' : 'Trả một phần')} · ${formatDate(date)}`),
      )));
    },
  };
}
