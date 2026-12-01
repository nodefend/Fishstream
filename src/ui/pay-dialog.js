import { formatVnd } from '../core/money.js';
import { describePaymentError } from '../explain/templates.js';
import { el, setText } from './dom.js';

/** Ghi nhận một lần thanh toán, một phần hoặc trả hết. Escape hay nút Hủy đều là không ghi. */
export function createPayDialog({ onCheck, onAccept, onCancel }) {
  /** Lần thanh toán đang nhập; null khi đã ghi hoặc đã hủy. @type {import('../core/types.js').PaymentRequest | null} */
  let request = null;
  const name = el('p', { class: 'strong entry-name', 'data-part': 'pay-item' });
  const amount = el('dd');
  const paid = el('dd', { 'data-part': 'pay-paid' });
  const remaining = el('dd', { 'data-part': 'pay-remaining' });
  const balance = el('dd');
  const input = el('input', {
    id: 'pay-amount', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    'aria-describedby': 'pay-error pay-note', oninput: () => check(),
  });
  const error = el('p', { id: 'pay-error', class: 'error', role: 'status', 'data-part': 'pay-error' });
  const accept = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'pay-accept',
    // Cú bấm nối tiếp (detail > 1) thuộc về nút vừa mở hộp, không phải một lần xác nhận.
    onclick: (event) => { if (event.detail <= 1) submit(); },
  }, 'Xác nhận thanh toán');

  // Không dùng form: Enter trong ô tiền không được ghi sổ khi người dùng chưa bấm nút xác nhận.
  const node = el('dialog', {
    class: 'panel narrow', 'aria-labelledby': 'pay-title',
    onclose() {
      // close của lần mở trước có thể đến khi hộp đã mở lại; bỏ qua để không hủy nhầm lần mới.
      if (node.open || request === null) return;
      const { itemId } = request;
      request = null;
      onCancel(itemId);
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'pay-title' }, 'Ghi nhận thanh toán')),
  el('div', { class: 'stack' },
    name,
    el('dl', { class: 'steps' },
      el('dt', {}, 'Giá khoản mua'), amount,
      el('dt', {}, 'Đã trả'), paid,
      el('dt', {}, 'Còn phải trả'), remaining,
      el('dt', {}, 'Số dư thực tế'), balance),
    el('div', {}, el('label', { for: 'pay-amount' }, 'Số tiền đã trả lần này (đ)'), input, error),
    el('p', { id: 'pay-note', class: 'muted' }, 'Chỉ ghi số tiền bạn đã trả thật. Số dư thực tế giảm đúng số này. '
      + 'App không chuyển tiền và chưa hoàn tác được lần ghi này.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'pay-cancel', onclick: () => node.close(),
    }, 'Hủy'),
    accept));

  function check() {
    const result = onCheck(request, input.value);
    setText(error, result.status === 'invalid_amount' ? describePaymentError(result.error, request) : '');
    input.setAttribute('aria-invalid', String(result.status === 'invalid_amount'));
    accept.disabled = result.status !== 'valid';
  }

  function submit() {
    // Bấm hai lần thì lần sau không còn gì để ghi. Store cũng tự chặn theo mã lần thanh toán.
    if (request === null) return;
    const sent = request;
    request = null;
    node.close();
    onAccept(sent, input.value);
  }

  return {
    node,
    /** @param {import('../core/types.js').PaymentRequest} next */
    open(next) {
      request = next;
      setText(name, next.name);
      setText(amount, formatVnd(next.amount));
      setText(paid, formatVnd(next.paid));
      setText(remaining, formatVnd(next.remaining));
      setText(balance, formatVnd(next.balance));
      input.value = formatVnd(next.remaining).replace(' đ', '');
      check();
      node.showModal();
      input.focus();
      input.select();
    },
  };
}
