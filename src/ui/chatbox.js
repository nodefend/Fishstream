import { answerUserQuery } from '../explain/chat-assistant.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el } from './dom.js';
import { agentContext, agentStateSignature, prepareAgentReply } from '../agent/actions.js';

const GREETING = 'Chào bạn! Tôi là trợ lý Fishstream. Tôi giải thích từ số liệu kế hoạch hiện tại. '
  + 'Bạn có thể hỏi mức chi mỗi ngày, thử một khoản mua hoặc xem lộ trình mục tiêu.';

/** Hội thoại chỉ giữ trong bộ nhớ của lần mount app này. */
export function createChatbox({ onAction, agent = null, protectedIds = [] }) {
  let state = null;
  let chipSignature = '';
  let history = [];
  let pending = null;
  let destroyed = false;
  const subtitle = el('p', { id: 'chat-subtitle' }, 'Trợ lý cơ bản · chưa kết nối AI');
  const aiChoice = el('input', { type: 'checkbox', 'data-part': 'chat-ai-choice' });
  const aiStatus = el('label', { class: 'chat-ai-mode', hidden: true }, aiChoice,
    'Dùng AI OpenAI (gửi câu hỏi và số liệu kế hoạch)');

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
  const launcher = el('button', {
    type: 'button', class: 'button primary chat-launcher', 'data-action': 'chat-toggle',
    'aria-expanded': 'false', 'aria-controls': 'fishstream-chat-panel',
    onclick: () => { if (panel.hidden) open(); else close(); },
  }, 'Hỏi Fishstream');
  const panel = el('section', {
    id: 'fishstream-chat-panel', class: 'chat-panel', hidden: true, role: 'dialog',
    'aria-labelledby': 'chat-title', 'aria-describedby': 'chat-subtitle', 'data-part': 'chat-panel',
  },
  el('header', { class: 'chat-header' },
    el('div', {},
      el('h2', { id: 'chat-title' }, 'Trợ lý Fishstream'),
      subtitle),
    el('div', { class: 'chat-controls' },
      el('button', {
        type: 'button', class: 'button small', 'data-action': 'chat-clear',
        onclick: () => { clear(); input.focus(); },
      }, 'Xóa'),
      el('button', {
        type: 'button', class: 'button small', 'data-action': 'chat-close', onclick: () => close(),
      }, 'Đóng'))),
  messages, chips, aiStatus,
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
    cancelPending();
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
    cancelPending();
    history = [];
    messages.replaceChildren(bubble('assistant', GREETING));
    input.value = '';
    scrollToLatest();
  }

  function showReply(answer, response) {
    response.replaceChildren(el('p', { class: 'chat-text' }, answer.text));
    if (answer.metrics) {
      const description = describeBudget(answer.metrics);
      response.append(el('div', {
        class: 'chat-metrics result', 'data-part': 'chat-metrics', 'data-status': answer.metrics.status,
      },
      el('p', { class: 'per-day' }, formatPerDay(answer.metrics.perDay)),
      el('p', { class: 'headline' }, description.headline),
      el('p', {}, description.detail)));
    }
    if (answer.action && !answer.autoExecute) response.append(el('button', {
      type: 'button', class: 'button primary chat-action', 'data-action': 'chat-action',
      onclick: () => onAction(answer.action),
    }, answer.action.label));
    scrollToLatest();
  }

  function setBusy(busy) {
    send.disabled = busy;
    send.textContent = busy ? 'Đang xử lý…' : 'Gửi';
    messages.setAttribute('aria-busy', String(busy));
    chips.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
  }

  function cancelPending() {
    if (!pending) return;
    pending.controller.abort();
    clearTimeout(pending.timer);
    pending.response.replaceChildren(el('p', { class: 'chat-text' }, 'Đã hủy yêu cầu AI. Kế hoạch chưa thay đổi.'));
    pending = null;
    setBusy(false);
  }

  async function submit(text) {
    const question = text.trim().slice(0, 240);
    if (!question || !state || pending) return;
    const response = bubble('assistant', 'AI đang xử lý yêu cầu…');
    messages.append(bubble('user', question), response);
    input.value = '';
    input.focus();
    scrollToLatest();
    if (!agent || !aiChoice.checked) {
      showReply(answerUserQuery(question, state), response);
      return;
    }
    const signature = agentStateSignature(state);
    const context = agentContext(state, protectedIds);
    const controller = new AbortController();
    const job = { controller, response, timer: null };
    pending = job;
    setBusy(true);
    job.timer = setTimeout(() => {
      if (pending !== job) return;
      cancelPending();
      response.replaceChildren(el('p', { class: 'chat-text' }, 'AI phản hồi quá lâu. Hãy thử lại. Kế hoạch chưa thay đổi.'));
    }, 40000);
    try {
      const result = await agent.answer({ question, history: history.slice(-8), context, signal: controller.signal });
      if (destroyed || pending !== job || controller.signal.aborted) return;
      if (agentStateSignature(state) !== signature) {
        throw new Error('Kế hoạch hoặc bản nháp đã thay đổi trong lúc chờ AI. Hãy gửi lại yêu cầu.');
      }
      const answer = prepareAgentReply(result, state, protectedIds);
      clearTimeout(job.timer);
      pending = null;
      setBusy(false);
      showReply(answer, response);
      if (answer.autoExecute) {
        const outcome = onAction(answer.action);
        if (outcome?.error) throw new Error(outcome.error);
      }
      history.push({ role: 'user', content: question }, { role: 'assistant', content: answer.text });
      history = history.slice(-8);
    } catch (error) {
      if (destroyed || controller.signal.aborted) return;
      showReply({ text: error.message || 'Không thể xử lý yêu cầu AI. Hãy thử lại.' }, response);
    } finally {
      clearTimeout(job.timer);
      if (pending === job) { pending = null; setBusy(false); }
    }
  }

  clear();
  aiChoice.addEventListener('change', () => {
    cancelPending();
    input.placeholder = aiChoice.checked ? 'Ví dụ: Thêm tai nghe 800k' : 'Nhập câu hỏi của bạn';
  });
  if (agent) agent.ready.then(({ enabled }) => {
    if (destroyed) return;
    subtitle.textContent = enabled ? 'AI có thể chuẩn bị thao tác · bạn xác nhận trước khi lưu'
      : 'Trợ lý cơ bản · máy chủ chưa cấu hình OpenAI';
    aiStatus.hidden = !enabled;
  }).catch(() => {});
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
    destroy() { destroyed = true; close({ restoreFocus: false }); },
  };
}
