import { el, renderNotices, setText } from './dom.js';

/** Khung chung: menu, thông báo và các trang. Mỗi lúc chỉ hiện một trang. */
export function createShell({ pages, onOpen, onReload, profileName, profileSessionOnly }) {
  const notices = el('div', { role: 'status', 'data-part': 'notices' });
  const message = el('p', { class: 'message', role: 'status', 'data-part': 'message' });
  const action = el('div', { class: 'message-action', 'data-part': 'message-action' });
  const links = new Map(pages.map(({ id, label }) => [id, el('button', {
    type: 'button', class: 'menu-item', 'data-nav': id, onclick: () => onOpen(id),
  }, label)]));

  const node = el('div', { class: 'shell' },
    el('header', { class: 'brand' }, 'Fishstream', ...(profileName ? [el('span', {
      class: 'brand-profile', 'data-part': 'active-profile',
    }, `${profileName} · Dữ liệu mẫu`)] : [])),
    el('nav', { class: 'menu', 'aria-label': 'Menu chính' }, ...links.values()),
    el('main', {}, ...(profileSessionOnly ? [el('p', {
      class: 'notice', role: 'status', 'data-part': 'profile-session-only',
    }, 'Lựa chọn hồ sơ chỉ giữ trong phiên này.')] : []), notices, message, action, ...pages.map(({ page }) => page.node)));

  return {
    node,
    /** Nút hành động (nếu có) sống cùng thông báo và mất khi thông báo đổi. */
    showMessage(text, button = null) {
      setText(message, text);
      action.replaceChildren(...(button ? [el('button', {
        type: 'button', class: 'button small', 'data-action': button.id, onclick: button.onClick,
      }, button.label)] : []));
    },
    focusAction() { action.firstElementChild?.focus(); },
    show(id) {
      for (const entry of pages) {
        entry.page.node.hidden = entry.id !== id;
        if (entry.id === id) links.get(entry.id).setAttribute('aria-current', 'page');
        else links.get(entry.id).removeAttribute('aria-current');
      }
    },
    render(state) { renderNotices(notices, state, onReload); },
  };
}
