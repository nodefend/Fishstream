import { FOOD_LABEL } from '../core/ledger.js';
import { formatVnd } from '../core/money.js';
import { MAX_NAME_LENGTH } from '../core/name.js';
import { dialogEl, el, setText } from './dom.js';

const ERRORS = {
  invalid_name: 'Nhập tên khoản chi.',
  invalid_date: 'Nhập ngày chi hợp lệ.',
  outside_menu_period: 'Ngày chi của bữa phải nằm trong kỳ thực đơn.',
  plan_changed: 'Kế hoạch đã thay đổi. Mở lại hộp để ghi khoản chi.',
  meal_locked: 'Bữa này đã được ghi nhận.',
};

export function createFoodExpenseDialog({ onRecord }) {
  let request = null;
  const title = el('h2', { id: 'food-title' });
  const note = el('p', { class: 'muted' });
  const name = el('input', { id: 'food-name', maxlength: MAX_NAME_LENGTH, autocomplete: 'off' });
  const amount = el('input', { id: 'food-amount', inputmode: 'numeric', autocomplete: 'off' });
  const date = el('input', { id: 'food-date', type: 'date' });
  const error = el('p', { class: 'error', role: 'status', 'data-part': 'food-error' });
  const accept = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'food-confirm',
    onclick(event) {
      if (!request || !node.open || event.detail > 1) return;
      const result = onRecord(request, { nameText: name.value, amountText: amount.value, date: date.value });
      if (['committed', 'conflict', 'already_recorded'].includes(result.status)) {
        request = null;
        node.close();
      } else if (result.status === 'invalid_amount') {
        setText(error, result.error === 'over_balance'
          ? `Số tiền đã chi vượt số dư ${formatVnd(request.balance)}.`
          : 'Nhập số tiền hợp lệ bằng VND.');
      } else {
        setText(error, ERRORS[result.status] ?? 'Chưa thể ghi khoản chi. Hãy mở lại hộp.');
      }
    },
  }, 'Xác nhận');
  const node = dialogEl({
    class: 'panel narrow', 'aria-labelledby': 'food-title',
    onclose() { request = null; },
  },
  el('header', { class: 'panel-head' }, title),
  el('div', { class: 'stack' },
    el('p', {}, 'Danh mục: ', el('strong', {}, FOOD_LABEL)),
    el('div', {}, el('label', { for: name.id }, 'Tên khoản chi'), name),
    el('div', {}, el('label', { for: amount.id }, 'Số tiền đã chi (đ)'), amount),
    el('div', {}, el('label', { for: date.id }, 'Ngày chi'), date),
    note, error),
  el('div', { class: 'actions' },
    el('button', { type: 'button', class: 'button', onclick: () => node.close() }, 'Hủy'), accept));

  return {
    node,
    open(next) {
      request = next;
      const meal = next.mealId !== undefined;
      setText(title, meal ? 'Ghi nhận bữa đã ăn' : 'Ghi chi ăn uống');
      setText(note, meal ? 'Nhập 0 đ nếu bữa này không phát sinh khoản chi mới hoặc khoản chi đã có trong Lịch sử.'
        : 'Xác nhận sẽ ghi khoản chi vào Lịch sử và cập nhật số dư.');
      name.value = next.name;
      amount.value = '';
      date.value = next.date;
      setText(error, '');
      node.showModal();
      (meal ? amount : name).focus();
    },
  };
}
