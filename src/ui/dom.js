import { describeNotices } from '../explain/templates.js';

/** Tạo phần tử; nội dung luôn là văn bản, không phải HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children);
  return node;
}

/**
 * Tạo dialog. Sự kiện close đến sau lúc đóng, có thể đến khi hộp đã mở lại cho lượt khác; khi đó onclose
 * không được gọi, để lượt cũ không phá lượt mới.
 */
export function dialogEl({ onclose, ...props }, ...children) {
  const node = el('dialog', props, ...children);
  node.addEventListener('close', () => { if (!node.open) onclose(); });
  return node;
}

/** Chỉ ghi khi đổi, để vùng aria-live không đọc lại câu cũ. */
export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function renderNotices(container, state, onReload) {
  const messages = describeNotices(state);
  const signature = JSON.stringify(messages);
  if (container.dataset.signature === signature) return;
  container.dataset.signature = signature;
  container.replaceChildren(...messages.map(({ text, action }) => el(
    'div',
    { class: 'notice' },
    el('p', {}, text),
    ...(action === 'reload'
      ? [el('button', { type: 'button', class: 'button', 'data-action': 'reload', onclick: onReload }, 'Tải bản mới')]
      : []),
  )));
}
