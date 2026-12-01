import { formatVnd } from '../core/money.js';
import { el, setText } from './dom.js';

/** Hỏi trước khi xóa hoặc ghi nhận thanh toán một khoản. Escape hay nút Hủy đều là không làm. */
export function createItemConfirm({ id, title, note, acceptLabel, onAccept, onCancel }) {
  /** Khoản đang hỏi; null khi đã trả lời. */
  let itemId = null;
  const text = el('p', { 'data-part': `${id}-item` });
  const node = el('dialog', {
    class: 'panel narrow', role: 'alertdialog',
    'aria-labelledby': `${id}-title`, 'aria-describedby': `${id}-body`,
    onclose() {
      if (itemId === null) return;
      const asked = itemId;
      itemId = null;
      onCancel(asked);
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: `${id}-title` }, title)),
  el('div', { id: `${id}-body`, class: 'stack' }, text, el('p', {}, note)),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': `${id}-cancel`, autofocus: true,
      onclick: () => node.close(),
    }, 'Hủy'),
    el('button', {
      type: 'button', class: 'button primary', 'data-action': `${id}-accept`,
      onclick() {
        // Bấm hai lần thì lần sau không còn khoản để làm.
        if (itemId === null) return;
        const asked = itemId;
        itemId = null;
        node.close();
        onAccept(asked);
      },
    }, acceptLabel)));

  return {
    node,
    open(item) {
      itemId = item.id;
      setText(text, `${item.name}: ${formatVnd(item.amount)}`);
      node.showModal();
    },
  };
}
