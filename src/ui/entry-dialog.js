import { EXPENSE_CATEGORIES } from '../core/ledger.js';
import { formatVnd } from '../core/money.js';
import { MAX_NAME_LENGTH } from '../core/name.js';
import { describeAmountError, ENTRY_ERRORS } from '../explain/ledger-templates.js';
import { dialogEl, el, setText } from './dom.js';

/** Ô chọn danh mục chi. */
export function categorySelect(id) {
  return el('select', { id }, ...EXPENSE_CATEGORIES.map(({ id: value, label }) => el('option', { value }, label)));
}

/**
 * Ghi khoản thu hoặc khoản chi phát sinh từ Lịch sử. Không dùng form: Enter không ghi sổ.
 * Escape hay nút Hủy đều là không ghi.
 */
export function createEntryDialog({ onRecord }) {
  let request = null;
  const typeExpense = el('input', { type: 'radio', name: 'entry-type', id: 'entry-type-expense', value: 'expense' });
  const typeIncome = el('input', { type: 'radio', name: 'entry-type', id: 'entry-type-income', value: 'income' });
  const name = el('input', { id: 'entry-name', maxlength: MAX_NAME_LENGTH, autocomplete: 'off' });
  const amount = el('input', { id: 'entry-amount', inputmode: 'numeric', autocomplete: 'off' });
  const date = el('input', { id: 'entry-date', type: 'date' });
  const category = categorySelect('entry-category');
  const categoryField = el('div', {}, el('label', { for: category.id }, 'Danh mục'), category);
  const note = el('p', { class: 'muted', 'data-part': 'entry-note' });
  const error = el('p', { class: 'error', role: 'status', 'data-part': 'entry-error' });
  const type = () => (typeIncome.checked ? 'income' : 'expense');

  function syncType() {
    categoryField.hidden = type() === 'income';
    setText(note, type() === 'income'
      ? 'Khoản thu làm số dư tăng đúng số này. App không nhận tiền thay bạn.'
      : 'Khoản chi làm số dư giảm đúng số này. Khoản chi Ăn uống được Thực đơn và Thử ngân sách 7 ngày đọc.');
    setText(error, '');
  }
  typeExpense.addEventListener('change', syncType);
  typeIncome.addEventListener('change', syncType);

  const accept = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'entry-confirm',
    onclick(event) {
      if (!request || !node.open || event.detail > 1) return;
      const result = onRecord(request, {
        type: type(), nameText: name.value, amountText: amount.value, date: date.value, category: category.value,
      });
      if (['committed', 'conflict', 'already_recorded'].includes(result.status)) {
        request = null;
        node.close();
      } else if (result.status === 'invalid_amount') {
        setText(error, describeAmountError(result.error, { balance: request.balance }));
      } else {
        setText(error, ENTRY_ERRORS[result.status] ?? 'Chưa thể ghi. Hãy mở lại hộp.');
      }
    },
  }, 'Xác nhận');
  const node = dialogEl({
    class: 'panel narrow', 'aria-labelledby': 'entry-title',
    onclose() { request = null; },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'entry-title' }, 'Ghi khoản thu chi')),
  el('div', { class: 'stack' },
    el('fieldset', { class: 'choice' }, el('legend', {}, 'Loại'),
      el('label', { class: 'menu-slot', for: typeExpense.id }, typeExpense, 'Khoản chi'),
      el('label', { class: 'menu-slot', for: typeIncome.id }, typeIncome, 'Khoản thu')),
    el('div', {}, el('label', { for: name.id }, 'Tên khoản'), name),
    el('div', {}, el('label', { for: amount.id }, 'Số tiền (đ)'), amount),
    el('div', {}, el('label', { for: date.id }, 'Ngày'), date),
    categoryField,
    el('p', { class: 'muted', 'data-part': 'entry-balance' }),
    note, error),
  el('div', { class: 'actions' },
    el('button', { type: 'button', class: 'button', 'data-action': 'entry-cancel', onclick: () => node.close() }, 'Hủy'),
    accept));

  return {
    node,
    get isOpen() { return node.open; },
    open(next) {
      request = next;
      typeExpense.checked = true;
      name.value = '';
      amount.value = '';
      date.value = next.date;
      category.value = EXPENSE_CATEGORIES.at(-1).id;
      setText(node.querySelector('[data-part="entry-balance"]'), `Số dư hiện có: ${formatVnd(next.balance)}`);
      syncType();
      node.showModal();
      name.focus();
    },
  };
}
