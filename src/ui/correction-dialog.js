import { categoryLabel } from '../core/ledger.js';
import { formatVnd } from '../core/money.js';
import { MAX_NAME_LENGTH } from '../core/name.js';
import {
  CORRECTION_ERRORS, describeAmountError, describeCorrectionNote, describeCorrectionReview,
} from '../explain/ledger-templates.js';
import { formatDate } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';
import { categorySelect } from './entry-dialog.js';

/**
 * Sửa hoặc đảo một giao dịch đã ghi, luôn qua bước xem lại rồi mới xác nhận. Nội dung xác nhận là đúng nội dung
 * đã xem lại. Không dùng form: Enter không ghi sổ. Escape hay nút Hủy đều là không ghi.
 */
export function createCorrectionDialog({ onPreview, onApply, onCancel }) {
  /** Lần sửa đang mở; null khi đã ghi hoặc đã hủy. */
  let request = null;
  /** Thay đổi đã xem lại và đang chờ xác nhận. */
  let reviewed = null;
  let mode = 'edit';
  const title = el('h2', { id: 'correction-title' });
  const original = el('p', { class: 'strong', 'data-part': 'correction-original' });
  const link = el('p', { class: 'muted', 'data-part': 'correction-link' });
  const name = el('input', { id: 'correction-name', maxlength: MAX_NAME_LENGTH, autocomplete: 'off' });
  const amount = el('input', { id: 'correction-amount', inputmode: 'numeric', autocomplete: 'off' });
  const date = el('input', { id: 'correction-date', type: 'date' });
  const category = categorySelect('correction-category');
  const categoryField = el('div', {}, el('label', { for: category.id }, 'Danh mục'), category);
  const form = el('div', { class: 'stack', 'data-part': 'correction-form' },
    el('div', {}, el('label', { for: name.id }, 'Tên khoản'), name),
    el('div', {}, el('label', { for: amount.id }, 'Số tiền (đ)'), amount),
    el('div', {}, el('label', { for: date.id }, 'Ngày'), date),
    categoryField);
  const rows = el('dl', { class: 'review', 'data-part': 'correction-review' });
  const note = el('p', { class: 'muted', 'data-part': 'correction-note' });
  const review = el('section', { class: 'card stack', 'aria-label': 'Xem lại trước khi xác nhận' },
    el('h3', {}, 'Xem lại'), rows, note);
  const error = el('p', { class: 'error', role: 'status', 'data-part': 'correction-error' });

  const cancel = el('button', {
    type: 'button', class: 'button', 'data-action': 'correction-cancel', onclick: () => node.close(),
  }, 'Hủy');
  const back = el('button', {
    type: 'button', class: 'button', 'data-action': 'correction-back', onclick: () => showForm(),
  }, 'Quay lại');
  const next = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'correction-review',
    onclick: (event) => { if (event.detail <= 1) preview(); },
  }, 'Xem lại');
  const accept = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'correction-confirm',
    onclick: (event) => { if (event.detail <= 1) submit(); },
  });

  const node = dialogEl({
    class: 'panel narrow', 'aria-labelledby': 'correction-title',
    onclose() {
      if (request === null) return;
      const { transactionId } = request;
      request = null;
      reviewed = null;
      onCancel(transactionId);
    },
  },
  el('header', { class: 'panel-head' }, title),
  el('div', { class: 'stack' }, original, link, form, review, error),
  el('div', { class: 'actions' }, cancel, back, next, accept));

  function change() {
    if (mode === 'reverse') return { kind: 'reverse' };
    return { kind: 'edit', nameText: name.value, amountText: amount.value, date: date.value, category: category.value };
  }

  function describeError(result) {
    if (result.status === 'invalid_amount') {
      return describeAmountError(result.error, {
        balance: request.balance,
        remaining: request.item ? request.item.remaining + request.transaction.amount : undefined,
      });
    }
    return CORRECTION_ERRORS[result.status] ?? 'Chưa thể sửa giao dịch. Hãy mở lại.';
  }

  function showForm() {
    reviewed = null;
    form.hidden = mode === 'reverse';
    review.hidden = true;
    back.hidden = true;
    next.hidden = mode === 'reverse';
    accept.hidden = true;
    setText(error, '');
    if (mode === 'edit') amount.focus();
  }

  function showReview(change, preview) {
    reviewed = change;
    form.hidden = true;
    review.hidden = false;
    rows.replaceChildren(...describeCorrectionReview(preview).flatMap(([label, value]) => [
      el('dt', {}, label), el('dd', {}, value)]));
    setText(note, describeCorrectionNote(preview));
    back.hidden = mode === 'reverse';
    next.hidden = true;
    accept.hidden = false;
    accept.disabled = false;
    setText(error, '');
    accept.focus();
  }

  function preview() {
    if (request === null) return;
    const shown = change();
    const result = onPreview(request, shown);
    if (result.status === 'valid') showReview(shown, result.preview);
    else {
      setText(error, describeError(result));
      if (mode === 'reverse') {
        review.hidden = true;
        accept.hidden = false;
        accept.disabled = true;
      }
    }
  }

  function submit() {
    // Bấm hai lần thì lần sau không còn gì để ghi. Store cũng tự chặn theo mã dòng đảo.
    if (request === null || reviewed === null) return;
    const sent = request;
    const confirmed = reviewed;
    const result = onApply(sent, confirmed);
    if (['committed', 'conflict', 'already_recorded', 'plan_changed', 'not_found', 'already_reversed']
      .includes(result.status)) {
      request = null;
      reviewed = null;
      node.close();
      return;
    }
    setText(error, describeError(result));
    if (mode === 'edit') {
      form.hidden = false;
      review.hidden = true;
      back.hidden = true;
      next.hidden = false;
      accept.hidden = true;
      reviewed = null;
    }
  }

  return {
    node,
    get isOpen() { return node.open; },
    open(opened, kind) {
      request = opened;
      mode = kind;
      const { transaction } = opened;
      setText(title, kind === 'edit' ? 'Sửa giao dịch' : 'Đảo giao dịch');
      setText(accept, kind === 'edit' ? 'Xác nhận sửa' : 'Xác nhận đảo');
      const label = transaction.type === 'income' ? 'Thu'
        : (categoryLabel(transaction.category) ?? 'Thanh toán khoản dự kiến');
      setText(original, `${transaction.name} · ${formatVnd(transaction.amount)} · ${label} · ${formatDate(transaction.date)}`);
      const links = [];
      if (opened.item) links.push(`Gắn với khoản dự kiến ${opened.item.name}: đã trả ${formatVnd(opened.item.paid)} trên ${formatVnd(opened.item.amount)}.`);
      if (opened.meal) links.push(`Gắn với bữa đã ăn ${opened.meal.name} ngày ${formatDate(opened.meal.date)}.`);
      setText(link, links.join(' '));
      link.hidden = links.length === 0;
      name.value = transaction.name;
      amount.value = formatVnd(transaction.amount).replace(' đ', '');
      date.value = transaction.date;
      const fixedCategory = transaction.type === 'income'
        || (transaction.plannedItemId !== undefined && transaction.category === undefined);
      categoryField.hidden = fixedCategory;
      if (!fixedCategory) category.value = transaction.category;
      // Giao dịch của bữa phải ở danh mục Ăn uống; vẫn hiện ô để người dùng thấy, store chặn nếu đổi.
      showForm();
      node.showModal();
      if (kind === 'reverse') preview();
      else amount.focus();
    },
  };
}
