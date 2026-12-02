import { formatVnd } from '../core/money.js';
import { CONTRIBUTION_ERRORS, describeReach } from '../explain/goal-templates.js';
import { formatDate } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';

const afterText = (label, progress) => `${label}: đã dành ${formatVnd(progress.saved)}, `
  + `còn thiếu ${formatVnd(progress.remaining)}. ${describeReach(progress)}.`;

/**
 * Ghi nhận tiền đã để riêng cho mục tiêu, hoặc sửa số tiền của một lần ghi: nhập, xem trước, xác nhận.
 * Escape hay nút Hủy đều là không ghi. Theo G5, khoản này nằm ngoài số dư khả dụng: không trừ số dư,
 * không ghi giao dịch chi.
 */
export function createContributionDialog({ onCheck, onAccept, onCancel }) {
  /** Lần ghi đang nhập; null khi đã ghi hoặc đã hủy. Lần sửa có contributionId. */
  let request = null;
  const title = el('h2', { id: 'contribution-title' });
  const goalName = el('p', { class: 'strong entry-name', 'data-part': 'contribution-goal' });
  const periodLabel = el('dt', {});
  const period = el('dd', { 'data-part': 'contribution-period' });
  const expected = el('dd', { 'data-part': 'contribution-expected' });
  const saved = el('dd', { 'data-part': 'contribution-saved' });
  const remaining = el('dd', { 'data-part': 'contribution-remaining' });
  const balance = el('dd', { 'data-part': 'contribution-balance' });
  const inputLabel = el('label', { for: 'contribution-amount' });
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
  });

  // Không dùng form: Enter trong ô tiền không được ghi khi người dùng chưa bấm nút xác nhận.
  const node = dialogEl({
    class: 'panel narrow', 'aria-labelledby': 'contribution-title',
    onclose() {
      if (request === null) return;
      const closed = request;
      request = null;
      onCancel(closed);
    },
  },
  el('header', { class: 'panel-head' }, title),
  el('div', { class: 'stack' },
    goalName,
    el('dl', { class: 'steps' },
      periodLabel, period,
      el('dt', {}, 'Dự kiến dành kỳ này'), expected,
      el('dt', {}, 'Đã dành thực tế'), saved,
      el('dt', {}, 'Còn thiếu'), remaining,
      el('dt', {}, 'Số dư khả dụng'), balance),
    el('div', {}, inputLabel, input, error),
    preview,
    el('p', { id: 'contribution-note', class: 'muted' }, 'Chỉ ghi số tiền bạn đã thật sự để riêng cho mục tiêu, '
      + 'ví dụ đã chuyển sang tài khoản tiết kiệm. Fishstream không chuyển tiền. Tiền đã để riêng nằm ngoài số dư '
      + 'khả dụng nên số dư không đổi. Ghi nhầm thì sửa hoặc xóa ở danh sách Các lần ghi nhận.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'contribution-cancel', onclick: () => node.close(),
    }, 'Hủy'),
    accept));

  const editing = () => request?.contributionId !== undefined;

  function check() {
    const result = onCheck(request, input.value);
    const invalid = result.status === 'invalid_amount';
    setText(error, invalid && input.value.trim() !== '' ? CONTRIBUTION_ERRORS[result.error] : '');
    input.setAttribute('aria-invalid', String(invalid && input.value.trim() !== ''));
    let text = '';
    if (result.status === 'valid') text = afterText(editing() ? 'Sau khi sửa' : 'Sau khi ghi', result.progress);
    else if (result.status === 'no_change') text = 'Số tiền chưa đổi.';
    setText(preview, text);
    accept.disabled = result.status !== 'valid';
  }

  function submit() {
    // Bấm hai lần thì lần sau không còn gì để ghi. Store cũng tự chặn theo mã lần ghi hoặc phiên bản kế hoạch.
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
      setText(title, editing() ? 'Sửa lần ghi tiền đã dành' : 'Ghi nhận tiền đã dành');
      setText(accept, editing() ? 'Xác nhận sửa' : 'Xác nhận đã để riêng');
      setText(inputLabel, editing() ? 'Số tiền đã để riêng của lần ghi này (đ)' : 'Số tiền đã để riêng lần này (đ)');
      setText(goalName, name);
      setText(periodLabel, editing() ? 'Lần ghi' : 'Kỳ ghi nhận');
      setText(period, editing()
        ? `${formatVnd(next.amount)} · ngày ${formatDate(next.date)}`
        : `Tháng ${progress.current.period}`);
      setText(expected, formatVnd(progress.current.expected)
        + (progress.current.recorded !== null ? ` · đã ghi ${formatVnd(progress.current.recorded)}` : ''));
      setText(saved, formatVnd(progress.saved));
      setText(remaining, formatVnd(progress.remaining));
      setText(balance, `${formatVnd(next.balance)}, không đổi`);
      input.value = editing() ? formatVnd(next.amount).replace(' đ', '') : '';
      check();
      node.showModal();
      input.focus();
      if (editing()) input.select();
    },
  };
}

/** Hỏi trước khi xóa một lần ghi tiền đã dành, kèm tiến độ sau khi xóa. Escape hay nút Hủy đều là không xóa. */
export function createContributionRemove({ onAccept, onCancel }) {
  let request = null;
  const text = el('p', { class: 'strong', 'data-part': 'contribution-remove-item' });
  const after = el('p', { 'data-part': 'contribution-remove-after' });
  const node = dialogEl({
    class: 'panel narrow', role: 'alertdialog',
    'aria-labelledby': 'contribution-remove-title', 'aria-describedby': 'contribution-remove-body',
    onclose() {
      if (request === null) return;
      const closed = request;
      request = null;
      onCancel(closed);
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'contribution-remove-title' }, 'Xóa lần ghi tiền đã dành?')),
  el('div', { id: 'contribution-remove-body', class: 'stack' }, text, after,
    el('p', { class: 'muted' }, 'Số dư khả dụng và Lịch sử giao dịch không đổi. Mốc dự kiến được tính lại.')),
  el('div', { class: 'actions' },
    el('button', {
      type: 'button', class: 'button', 'data-action': 'contribution-remove-cancel', autofocus: true,
      onclick: () => node.close(),
    }, 'Hủy'),
    el('button', {
      type: 'button', class: 'button primary', 'data-action': 'contribution-remove-accept',
      onclick(event) {
        if (request === null || event.detail > 1) return;
        const sent = request;
        request = null;
        node.close();
        onAccept(sent);
      },
    }, 'Xóa lần ghi')));

  return {
    node,
    get isOpen() { return node.open; },
    open(next) {
      request = next;
      setText(text, `Lần ghi ${formatVnd(next.amount)} ngày ${formatDate(next.date)}`);
      setText(after, afterText('Sau khi xóa', next.after));
      node.showModal();
    },
  };
}
