import { el, renderNotices, setText } from './dom.js';

/** Khung chung: menu, thông báo và các trang. Mỗi lúc chỉ hiện một trang. */
export function createShell({ pages, onOpen, onReload }) {
  const notices = el('div', { role: 'status', 'data-part': 'notices' });
  const message = el('p', { class: 'message', role: 'status', 'data-part': 'message' });
  const links = new Map(pages.map(({ id, label }) => [id, el('button', {
    type: 'button', class: 'menu-item', 'data-nav': id, onclick: () => onOpen(id),
  }, label)]));

  const node = el('div', { class: 'shell' },
    el('header', { class: 'brand' }, 'Fishstream'),
    el('nav', { class: 'menu', 'aria-label': 'Menu chính' }, ...links.values()),
    el('main', {}, notices, message, ...pages.map(({ page }) => page.node)));

  return {
    node,
    showMessage(text) { setText(message, text); },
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
