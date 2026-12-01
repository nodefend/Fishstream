import { formatVnd } from '../core/money.js';
import { el, setText } from './dom.js';

/** Hỏi trước khi xóa khoản. Đóng bằng Escape hay nút Hủy đều không xóa. */
export function createRemoveConfirm({ onAccept, onCancel }) {
  /** Khoản đang hỏi; null khi đã trả lời. */
  let itemId = null;
  const text = el('p');
  const node = el('dialog', {
    class: 'panel narrow', role: 'alertdialog',
    'aria-labelledby': 'remove-title', 'aria-describedby': 'remove-body',
    onclose() {
      if (itemId === null) return;
      const id = itemId;
      itemId = null;
      onCancel(id);
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'remove-title' }, 'Xóa khoản muốn mua?')),
  el('div', { id: 'remove-body' }, text,
    el('p', {}, 'Khoản này sẽ ra khỏi kế hoạch dự kiến. Số dư thực tế không đổi.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'remove-cancel', autofocus: true,
      onclick: () => node.close(),
    }, 'Hủy'),
    el('button', {
      type: 'button', class: 'button primary', 'data-action': 'remove-accept',
      onclick() {
        // Bấm hai lần thì lần sau không còn khoản để xóa.
        if (itemId === null) return;
        const id = itemId;
        itemId = null;
        node.close();
        onAccept(id);
      },
    }, 'Xóa khoản này')));

  return {
    node,
    open(item) {
      itemId = item.id;
      setText(text, `${item.name}: ${formatVnd(item.amount)}`);
      node.showModal();
    },
  };
}
