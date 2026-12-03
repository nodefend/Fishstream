import { formatVnd } from '../core/money.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el } from './dom.js';

/** Hiện các kết quả store đã trả cho những giá người dùng chọn đem so sánh. */
export function createCompare({ onClose }) {
  const cards = el('div', { class: 'stack', 'data-part': 'cards' });
  const node = el('dialog', { class: 'panel', 'aria-labelledby': 'compare-title', onclose: onClose },
    el('header', { class: 'panel-head' },
      el('h2', { id: 'compare-title' }, 'So sánh'),
      el('p', { class: 'muted' }, 'Cùng số dư và thời gian')),
    cards,
    el('p', { class: 'muted' }, 'Muốn thêm một giá, quay lại, đổi giá rồi mở So sánh lần nữa.'),
    el('div', { class: 'actions' },
      el('button', {
        type: 'button', class: 'button', 'data-action': 'back', autofocus: true,
        onclick: () => node.close(),
      }, 'Quay lại')));

  function card(title, result) {
    const text = describeBudget(result);
    return el('section', { class: 'card result', 'data-status': result.status },
      el('h3', {}, title),
      el('p', { class: 'headline' }, text.headline),
      el('p', {}, `${formatPerDay(result.perDay)} · Tổng dự kiến ${formatVnd(result.expected)}`),
      el('p', {}, text.detail));
  }

  return {
    node,
    open(current, options) {
      cards.replaceChildren(
        card('Kế hoạch đang dùng', current),
        ...options.map(({ amount, result }) => card(`Mua với giá ${formatVnd(amount)}`, result)),
      );
      node.showModal();
    },
  };
}
