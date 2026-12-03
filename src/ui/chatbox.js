import { answerUserQuery } from '../explain/chat-assistant.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el } from './dom.js';

const GREETING = 'Chào bạn! Tôi là trợ lý Fishstream. Tôi giải thích từ số liệu kế hoạch hiện tại. '
  + 'Bạn có thể hỏi mức chi mỗi ngày, thử một khoản mua, xem lộ trình mục tiêu, lập thực đơn, đổi một bữa hoặc xếp lại bữa theo ngân sách 7 ngày.';

/** Hội thoại chỉ giữ trong bộ nhớ của lần mount app này. */
export function createChatbox({ onAction, getTrial7, communication, menuCatalog }) {
  let state = null;
  let chipSignature = '';
  let mealRequest = null;
  let messageVersion = 0;
  let active = true;

  const messages = el('div', {
    class: 'chat-messages', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions',
    'aria-label': 'Hội thoại với trợ lý Fishstream', 'data-part': 'chat-messages',
  });
  const chips = el('div', {
    class: 'chat-chips', 'aria-label': 'Câu hỏi gợi ý', 'data-part': 'chat-suggestions',
  });
  const input = el('input', {
    id: 'chat-question', type: 'text', maxlength: '240', autocomplete: 'off',
    placeholder: 'Nhập câu hỏi của bạn', 'data-part': 'chat-input',
  });
  const send = el('button', {
    type: 'submit', class: 'button primary', 'data-action': 'chat-send',
  }, 'Gửi');
  const fishAsset = new URL('../assets/clay/fish.webp', import.meta.url).href;
  const launcher = el('button', {
    type: 'button', class: 'button primary chat-launcher', 'data-action': 'chat-toggle',
    'aria-expanded': 'false', 'aria-controls': 'fishstream-chat-panel',
    onclick: () => { if (panel.hidden) open(); else close(); },
  }, el('img', { class: 'chat-launcher-fish', src: fishAsset, alt: '', width: 56, height: 56 }),
  'Hỏi Fishstream');
  const panel = el('section', {
    id: 'fishstream-chat-panel', class: 'chat-panel', hidden: true, role: 'dialog',
    'aria-labelledby': 'chat-title', 'aria-describedby': 'chat-subtitle', 'data-part': 'chat-panel',
  },
  el('header', { class: 'chat-header' },
    el('div', { class: 'chat-heading' },
      el('img', { src: fishAsset, alt: '', width: 72, height: 72 }),
      el('div', {},
        el('h2', { id: 'chat-title' }, 'Trợ lý Fishstream'),
        el('p', { id: 'chat-subtitle' }, 'Giải thích từ số liệu kế hoạch'))),
    el('div', { class: 'chat-controls' },
      el('button', {
        type: 'button', class: 'button small', 'data-action': 'chat-clear',
        onclick: () => { clear(); input.focus(); },
      }, 'Xóa'),
      el('button', {
        type: 'button', class: 'button small', 'data-action': 'chat-close', onclick: () => close(),
      }, 'Đóng'))),
  messages, chips,
  el('form', {
    class: 'chat-form', 'data-part': 'chat-form',
    onsubmit: (event) => { event.preventDefault(); submit(input.value); },
  },
  el('label', { for: 'chat-question', class: 'sr-only' }, 'Câu hỏi cho trợ lý Fishstream'),
  input, send));
  const node = el('div', { class: 'chatbox', 'data-part': 'chat-root' }, launcher, panel);

  function onEscape(event) {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.preventDefault();
    close();
  }

  function open() {
    panel.hidden = false;
    launcher.setAttribute('aria-expanded', 'true');
    node.ownerDocument.addEventListener('keydown', onEscape);
    input.focus();
    scrollToLatest();
  }

  function close({ restoreFocus = true } = {}) {
    const wasOpen = !panel.hidden;
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    node.ownerDocument.removeEventListener('keydown', onEscape);
    if (wasOpen && restoreFocus) launcher.focus();
  }

  function scrollToLatest() {
    messages.scrollTop = messages.scrollHeight;
  }

  function bubble(role, text) {
    return el('article', {
      class: `chat-bubble chat-${role}`, 'data-part': 'chat-message', 'data-role': role,
      'aria-label': role === 'user' ? 'Bạn' : 'Trợ lý Fishstream',
    }, el('p', { class: 'chat-text' }, text));
  }

  function clear() {
    mealRequest = null;
    messageVersion += 1;
    messages.replaceChildren(bubble('assistant', GREETING));
    input.value = '';
    scrollToLatest();
  }

  function submit(text) {
    const question = text.trim().slice(0, 240);
    if (!question || !state) return;
    const version = ++messageVersion;
    const answer = answerUserQuery(question, state, { trial7: getTrial7(), communication, mealRequest, menuCatalog });
    mealRequest = answer.mealRequest ?? null;
    const response = bubble('assistant', answer.text);
    if (answer.metrics) {
      const description = describeBudget(answer.metrics);
      response.append(el('div', {
        class: 'chat-metrics result', 'data-part': 'chat-metrics', 'data-status': answer.metrics.status,
      },
      el('p', { class: 'per-day' }, formatPerDay(answer.metrics.perDay)),
      el('p', { class: 'headline' }, description.headline),
      el('p', {}, description.detail)));
    }
    for (const action of answer.actions ?? (answer.action ? [answer.action] : [])) {
      response.append(el('button', {
        type: 'button', class: 'button primary chat-action', 'data-action': 'chat-action',
        onclick: () => {
          if (!active || panel.hidden) return;
          if (action.basis && version !== messageVersion) {
            messages.append(bubble('assistant', 'Câu trả lời này đã cũ. Hãy gửi lại yêu cầu để tính đề xuất mới.'));
            scrollToLatest();
            return;
          }
          onAction(action);
        },
      }, action.label));
    }
    messages.append(bubble('user', question), response);
    input.value = '';
    input.focus();
    scrollToLatest();
  }

  clear();
  return {
    node, close,
    render(nextState) {
      state = nextState;
      const questions = answerUserQuery('', state).suggestions;
      const signature = JSON.stringify(questions);
      if (signature === chipSignature) return;
      chipSignature = signature;
      chips.replaceChildren(...questions.map((question) => el('button', {
        type: 'button', class: 'chat-chip', 'data-action': 'chat-suggest',
        onclick: () => submit(question),
      }, question)));
    },
    destroy() { active = false; close({ restoreFocus: false }); },
  };
}
