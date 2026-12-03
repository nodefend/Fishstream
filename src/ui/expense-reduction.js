import { reducibleExpenses, simulateExpenseReduction } from '../core/cashflow.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { renderCashflowComparison } from './cashflow-comparison.js';
import { dialogEl, el, setText } from './dom.js';

export function createExpenseReductionDialog({ protectedIds, onClose }) {
  let plan = null;
  const expense = el('select', {
    id: 'expense-reduction-item', class: 'cashflow-select', 'aria-describedby': 'expense-reduction-error',
  });
  const amount = el('input', {
    id: 'expense-reduction-amount', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    'aria-describedby': 'expense-reduction-error',
  });
  const period = el('p', { class: 'muted' });
  const error = el('p', { id: 'expense-reduction-error', class: 'error', role: 'status' });
  const results = el('div');
  const compare = el('button', {
    type: 'submit', class: 'button primary', 'data-action': 'expense-reduction-compare',
  }, 'So sánh lịch');
  const cancel = el('button', {
    type: 'button', class: 'button', 'data-action': 'expense-reduction-cancel', onclick: () => node.close(),
  }, 'Hủy');

  function clearResults() {
    setText(error, '');
    expense.removeAttribute('aria-invalid');
    amount.removeAttribute('aria-invalid');
    results.replaceChildren();
  }

  function showError(field, message) {
    setText(error, message);
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }

  function submit(event) {
    event.preventDefault();
    if (!node.open || !plan || compare.disabled) return;
    clearResults();
    const outcome = simulateExpenseReduction(plan, { itemId: expense.value, reductionText: amount.value }, protectedIds);
    if (outcome.status === 'invalid_expense') {
      showError(expense, 'Chọn khoản chi muốn giảm.');
      return;
    }
    if (outcome.status === 'invalid_reduction') {
      showError(amount, 'Nhập số tiền giảm hợp lệ, lớn hơn 0 đ.');
      return;
    }
    if (outcome.status === 'reduction_exceeds_price') {
      showError(amount, `Mức giảm tối đa là ${formatVnd(outcome.maximum)}.`);
      return;
    }
    if (outcome.status !== 'compared') return;

    const { name, remaining } = outcome.expense;
    renderCashflowComparison(results, outcome, {
      mode: 'expense-reduction',
      delayedLabel: 'Lịch giảm chi',
      originalNotes: [el('p', {}, `${name} · ${formatVnd(remaining)}`)],
      delayedNotes: [el('p', {}, `${name} · Giảm ${formatVnd(outcome.reduction)} · Còn ${formatVnd(outcome.reducedAmount)}`)],
    });
  }

  const fields = el('div', { class: 'stack' },
    el('div', {}, el('label', { for: expense.id }, 'Khoản chi tùy chọn đã chốt'), expense),
    el('div', {}, el('label', { for: amount.id }, 'Số tiền muốn giảm (đ)'), amount),
    el('p', { class: 'muted' }, 'Kết quả mô phỏng chỉ để xem trước. Kế hoạch đang dùng vẫn giữ nguyên.'));
  const form = el('form', { oninput: clearResults, onsubmit: submit },
    fields, error, el('div', { class: 'actions' }, compare, cancel));
  const node = dialogEl({
    class: 'panel wide', 'aria-labelledby': 'expense-reduction-title',
    onclose() {
      plan = null;
      clearResults();
      onClose();
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'expense-reduction-title' }, 'Thử giảm chi'), period),
  form, results);

  return {
    node,
    get isOpen() { return node.open; },
    open(snapshot) {
      plan = snapshot;
      const choices = reducibleExpenses(plan, protectedIds);
      expense.replaceChildren(el('option', { value: '' }, 'Chọn khoản chi'),
        ...choices.map(({ id, name, remaining, dueDate }) => el('option', { value: id },
          `${name} · ${formatVnd(remaining)} · ${formatDate(dueDate)}`)));
      form.reset();
      clearResults();
      setText(period, `Kỳ mô phỏng: ${formatDate(plan.asOf)} – ${formatDate(plan.periodEnd)} · `
        + `Số dư hiện tại ${formatVnd(plan.balance)}`);
      fields.hidden = compare.hidden = compare.disabled = choices.length === 0;
      if (!choices.length) setText(error, plan.periodEnd < plan.asOf ? 'Kỳ hiện tại đã kết thúc.'
        : 'Chưa có khoản chi tùy chọn đã chốt, chưa thanh toán và đến hạn trong phần còn lại của kỳ.');
      node.showModal();
      (choices.length ? expense : cancel).focus();
    },
    close() { if (node.open) node.close(); },
  };
}
