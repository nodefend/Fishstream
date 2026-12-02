import { reversals } from '../core/ledger.js';
import { describeEntry, describeEntryAmount } from '../explain/ledger-templates.js';
import { el } from './dom.js';

/**
 * Trang Lịch sử: giao dịch đã ghi, mới nhất ở trên. Giao dịch gốc đã đảo hoặc đã sửa vẫn hiện làm dấu vết;
 * chỉ giao dịch còn hiệu lực có nút Sửa và Đảo.
 */
export function createHistory({ onFoodEntry, onEntry, onEdit, onReverse }) {
  const empty = el('p', { class: 'muted' }, 'Chưa có giao dịch nào.');
  const list = el('ul', { class: 'items', 'data-part': 'history' });
  const node = el('section', { class: 'page' },
    el('h1', { tabindex: '-1' }, 'Lịch sử'),
    el('div', { class: 'actions' },
      el('button', {
        type: 'button', class: 'button primary', 'data-action': 'entry-add', onclick: () => onEntry(),
      }, 'Ghi khoản thu chi'),
      el('button', {
        type: 'button', class: 'button', 'data-action': 'food-entry', onclick: () => onFoodEntry(),
      }, 'Ghi chi ăn uống')),
    el('section', { class: 'card', 'aria-label': 'Danh sách giao dịch' }, empty, list));

  function row(transaction, { prices, byId, reversed, replacedIds }) {
    const { id, name, plannedItemId, type } = transaction;
    const original = type === 'reversal' ? byId.get(transaction.reverses) : null;
    let state = 'effective';
    if (reversed.has(id)) state = replacedIds.has(id) ? 'replaced' : 'reversed';
    const effective = state === 'effective' && type !== 'reversal';
    return el('li', {
      'data-transaction': id,
      'data-planned-item': plannedItemId ?? false,
      'data-effective': String(effective || type === 'reversal'),
      'data-kind': type,
    },
    el('span', { class: 'entry-name' }, name),
    el('span', { class: 'item-amount' }, describeEntryAmount(transaction, original)),
    el('span', { class: 'muted' }, describeEntry(transaction, { price: prices.get(plannedItemId), original, state })),
    ...(effective ? [el('div', { class: 'item-actions' },
      el('button', {
        type: 'button', class: 'button small', 'data-correct-edit': id, 'aria-label': `Sửa giao dịch ${name}`,
        onclick: (event) => { if (event.detail <= 1) onEdit(id); },
      }, 'Sửa'),
      el('button', {
        type: 'button', class: 'button small', 'data-correct-reverse': id, 'aria-label': `Đảo giao dịch ${name}`,
        onclick: (event) => { if (event.detail <= 1) onReverse(id); },
      }, 'Đảo'))] : []));
  }

  return {
    node,
    focus() { node.querySelector('h1').focus(); },
    focusRow(transactionId) {
      const target = [...list.querySelectorAll('[data-correct-edit]')].find((b) => b.dataset.correctEdit === transactionId);
      (target ?? node.querySelector('h1')).focus();
    },
    render({ plan }) {
      const prices = new Map(plan.plannedItems.map((item) => [item.id, item.amount]));
      const byId = new Map(plan.transactions.map((transaction) => [transaction.id, transaction]));
      const reversed = reversals(plan.transactions);
      const replacedIds = new Set(plan.transactions.map(({ replaces }) => replaces).filter(Boolean));
      empty.hidden = plan.transactions.length > 0;
      list.hidden = plan.transactions.length === 0;
      list.replaceChildren(...plan.transactions.toReversed()
        .map((transaction) => row(transaction, { prices, byId, reversed, replacedIds })));
    },
  };
}
