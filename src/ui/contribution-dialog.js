import { formatVnd } from '../core/money.js';
import { CONTRIBUTION_ERRORS, describeReach } from '../explain/goal-templates.js';
import { dialogEl, el, setText } from './dom.js';

/**
 * Ghi nhận tiền đã để riêng cho mục tiêu: nhập, xem trước, xác nhận. Escape hay nút Hủy đều là không ghi.
 * Theo G5, khoản này nằm ngoài số dư khả dụng: không trừ số dư, không ghi giao dịch chi.
 */
export function createContributionDialog({ onCheck, onAccept, onCancel }) {
  /** Lần ghi đang nhập; null khi đã ghi hoặc đã hủy. */
  let request = null;
  const goalName = el('p', { class: 'strong entry-name', 'data-part': 'contribution-goal' });
  const period = el('dd', { 'data-part': 'contribution-period' });
  const expected = el('dd', { 'data-part': 'contribution-expected' });
  const saved = el('dd', { 'data-part': 'contribution-saved' });
  const remaining = el('dd', { 'data-part': 'contribution-remaining' });
  const balance = el('dd', { 'data-part': 'contribution-balance' });
  const input = el('input', {
    id: 'contribution-amount', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    'aria-describedby': 'contribution-error contribution-preview contribution-note', oninput: () => check(),
  });
  const error = el('p', { id: 'contribution-error', class: 'error', role: 'status', 'data-part': 'contribution-error' });
  const preview = el('p', { id: 'contribution-preview', class: 'strong', role: 'status', 'data-part': 'contribution-preview' });
  const accept = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'contribution-accept',
    // Cú bấm nối tiếp (detail > 1) không phải một lần xác nhận mới.
    onclick: (event) => { if (event.detail <= 1) submit(); },
  }, 'Xác nhận đã để riêng');

  // Không dùng form: Enter trong ô tiền không được ghi khi người dùng chưa bấm nút xác nhận.
  const node = dialogEl({
    class: 'panel narrow', 'aria-labelledby': 'contribution-title',
    onclose() {
      if (request === null) return;
      request = null;
      onCancel();
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'contribution-title' }, 'Ghi nhận tiền đã dành')),
  el('div', { class: 'stack' },
    goalName,
    el('dl', { class: 'steps' },
      el('dt', {}, 'Kỳ ghi nhận'), period,
      el('dt', {}, 'Dự kiến dành kỳ này'), expected,
      el('dt', {}, 'Đã dành thực tế'), saved,
      el('dt', {}, 'Còn thiếu'), remaining,
      el('dt', {}, 'Số dư khả dụng'), balance),
    el('div', {}, el('label', { for: 'contribution-amount' }, 'Số tiền đã để riêng lần này (đ)'), input, error),
    preview,
    el('p', { id: 'contribution-note', class: 'muted' }, 'Chỉ ghi số tiền bạn đã thật sự để riêng cho mục tiêu, '
      + 'ví dụ đã chuyển sang tài khoản tiết kiệm. Fishstream không chuyển tiền. Tiền đã để riêng nằm ngoài số dư '
      + 'khả dụng nên số dư không đổi. Chưa hoàn tác được lần ghi này.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'contribution-cancel', onclick: () => node.close(),
    }, 'Hủy'),
    accept));

  function check() {
    const result = onCheck(request, input.value);
    const invalid = result.status === 'invalid_amount';
    setText(error, invalid && input.value.trim() !== '' ? CONTRIBUTION_ERRORS[result.error] : '');
    input.setAttribute('aria-invalid', String(invalid && input.value.trim() !== ''));
    setText(preview, result.status === 'valid'
      ? `Sau khi ghi: đã dành ${formatVnd(result.progress.saved)}, còn thiếu ${formatVnd(result.progress.remaining)}. `
        + `${describeReach(result.progress)}.`
      : '');
    accept.disabled = result.status !== 'valid';
  }

  function submit() {
    // Bấm hai lần thì lần sau không còn gì để ghi. Store cũng tự chặn theo mã lần ghi.
    if (request === null) return;
    const sent = request;
    request = null;
    node.close();
    onAccept(sent, input.value);
  }

  return {
    node,
    get isOpen() { return node.open; },
    open(next, name) {
      request = next;
      const { progress } = next;
      setText(goalName, name);
      setText(period, `Tháng ${progress.current.period}`);
      setText(expected, formatVnd(progress.current.expected)
        + (progress.current.recorded !== null ? ` · đã ghi ${formatVnd(progress.current.recorded)}` : ''));
      setText(saved, formatVnd(progress.saved));
      setText(remaining, formatVnd(progress.remaining));
      setText(balance, `${formatVnd(next.balance)}, không đổi`);
      input.value = '';
      check();
      node.showModal();
      input.focus();
    },
  };
}
