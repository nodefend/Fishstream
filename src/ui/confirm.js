import { formatVnd } from '../core/money.js';
import { describeConfirmation } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';

/** Đóng bằng Escape, nút từ chối hay cách khác đều là từ chối. */
export function createConfirm({ onAccept, onClose }) {
  let shown = null;
  const price = el('p');
  const headline = el('p', { class: 'headline', 'data-part': 'warning' });
  const detail = el('p', { 'data-part': 'warning-detail' });
  const box = el('div', { class: 'card result' }, headline, detail);
  const node = dialogEl({
    class: 'panel narrow', role: 'alertdialog',
    'aria-labelledby': 'confirm-title', 'aria-describedby': 'confirm-body', onclose: onClose,
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'confirm-title' }, 'Xác nhận chốt kế hoạch')),
  el('div', { id: 'confirm-body' }, price, box,
    el('p', {}, 'Nếu chốt, khoản này vào kế hoạch dự kiến. Số dư thực tế không đổi.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'reject', autofocus: true,
      onclick: () => node.close(),
    }, 'Chưa chốt, quay lại sửa'),
    el('button', {
      type: 'button', class: 'button primary', 'data-action': 'accept',
      onclick: () => onAccept(shown),
    }, 'Vẫn chốt kế hoạch')));

  return {
    node,
    open(item, confirmation) {
      shown = confirmation;
      const text = describeConfirmation(confirmation);
      setText(price, `${item.name}: ${formatVnd(item.amount)}`);
      setText(headline, text.headline);
      setText(detail, text.detail);
      box.dataset.status = confirmation.reason;
      node.showModal();
    },
    close() { if (node.open) node.close(); },
  };
}
