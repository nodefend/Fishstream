import { delayablePurchases, simulatePurchaseDelay } from '../core/cashflow.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { renderCashflowComparison } from './cashflow-comparison.js';
import { dialogEl, el, setText } from './dom.js';

export function createPurchaseDelayDialog({ protectedIds, onClose }) {
  let plan = null;
  const purchase = el('select', { id: 'purchase-delay-item', class: 'purchase-delay-select', 'aria-describedby': 'purchase-delay-error' });
  const date = el('input', { id: 'purchase-delay-date', type: 'date', 'aria-describedby': 'purchase-delay-error' });
  const period = el('p', { class: 'muted' });
  const error = el('p', { class: 'error', role: 'status', id: 'purchase-delay-error' });
  const results = el('div', { 'data-part': 'purchase-results' });
  const compare = el('button', { type: 'submit', class: 'button primary', 'data-action': 'purchase-delay-compare' }, 'So sánh lịch');
  const cancel = el('button', {
    type: 'button', class: 'button', 'data-action': 'purchase-delay-cancel', onclick: () => node.close(),
  }, 'Hủy');

  function clearResults() {
    setText(error, '');
    purchase.removeAttribute('aria-invalid');
    date.removeAttribute('aria-invalid');
    results.replaceChildren();
  }

  function submit(event) {
    event.preventDefault();
    if (!node.open || !plan || compare.disabled) return;
    clearResults();
    const outcome = simulatePurchaseDelay(plan, { itemId: purchase.value, delayedDate: date.value }, protectedIds);
    if (outcome.status !== 'compared') {
      const missingPurchase = outcome.status === 'invalid_purchase';
      setText(error, missingPurchase ? 'Chọn khoản mua muốn hoãn.'
        : 'Chọn ngày hợp lệ sau ngày đến hạn và sau ngày bắt đầu mô phỏng.');
      const field = missingPurchase ? purchase : date;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }

    renderCashflowComparison(results, outcome, {
      mode: 'purchase',
      delayedLabel: 'Lịch hoãn',
      originalNotes: [el('p', {}, `${outcome.purchase.name} · Ngày đến hạn ${formatDate(outcome.purchase.dueDate)}`)],
      delayedNotes: [
        el('p', {}, `${outcome.purchase.name} · Ngày thử dời tới ${formatDate(outcome.delayedDate)}`),
        ...(outcome.outsidePeriod ? [el('p', { class: 'strong' },
          `Khoản mua ${formatVnd(outcome.purchase.remaining)} được dời ra ngoài kỳ này.`)] : []),
      ],
    });
  }

  const fields = el('div', { class: 'stack' },
    el('div', {}, el('label', { for: purchase.id }, 'Khoản mua đã chốt'), purchase),
    el('div', {}, el('label', { for: date.id }, 'Ngày muốn dời tới'), date));
  const form = el('form', { oninput: clearResults, onsubmit: submit },
    fields, error, el('div', { class: 'actions' }, compare, cancel));

  const node = dialogEl({
    class: 'panel wide', 'aria-labelledby': 'purchase-delay-title',
    onclose() {
      plan = null;
      clearResults();
      onClose();
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'purchase-delay-title' }, 'Thử hoãn mua'), period),
  form, results);

  return {
    node,
    get isOpen() { return node.open; },
    open(snapshot) {
      plan = snapshot;
      const choices = delayablePurchases(plan, protectedIds);
      purchase.replaceChildren(el('option', { value: '' }, 'Chọn khoản mua'),
        ...choices.map(({ id, name, remaining, dueDate }) => el('option', { value: id },
          `${name} · ${formatVnd(remaining)} · ${formatDate(dueDate)}`)));
      form.reset();
      clearResults();
      setText(period, `Kỳ mô phỏng: ${formatDate(plan.asOf)} – ${formatDate(plan.periodEnd)} · `
        + `Số dư hiện tại ${formatVnd(plan.balance)}`);
      fields.hidden = compare.hidden = compare.disabled = choices.length === 0;
      if (!choices.length) setText(error, plan.periodEnd < plan.asOf ? 'Kỳ hiện tại đã kết thúc.'
        : 'Chưa có khoản mua đã chốt, chưa trả lần nào và đến hạn trong kỳ này hoặc đã quá hạn.');
      node.showModal();
      (choices.length ? purchase : cancel).focus();
    },
    close() { if (node.open) node.close(); },
  };
}
