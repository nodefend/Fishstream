import { simulateSalaryDelay } from '../core/cashflow.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { renderCashflowComparison } from './cashflow-comparison.js';
import { dialogEl, el, setText } from './dom.js';

const errors = {
  period_ended: 'Kỳ hiện tại đã kết thúc.',
  invalid_salary: 'Nhập số tiền lương hợp lệ, lớn hơn 0 đ.',
  invalid_expected_date: 'Chọn ngày nhận dự kiến từ ngày bắt đầu mô phỏng trở đi.',
  invalid_delayed_date: 'Chọn ngày nhận trễ sau ngày nhận dự kiến.',
};

function salaryNotes({ payDate, outsidePeriod }) {
  return [
    el('p', {}, `Ngày nhận lương: ${formatDate(payDate)}`),
    ...(outsidePeriod ? [el('p', { class: 'strong' }, 'Thu nhập ngoài kỳ')] : []),
  ];
}

export function createSalaryDelayDialog({ onClose }) {
  let plan = null;
  const salary = el('input', {
    id: 'salary-amount', type: 'text', inputmode: 'numeric', autocomplete: 'off',
  });
  const expected = el('input', { id: 'salary-expected', type: 'date' });
  const delayed = el('input', { id: 'salary-delayed', type: 'date' });
  const period = el('p', { class: 'muted' });
  const error = el('p', { class: 'error', role: 'status', 'data-part': 'salary-error' });
  const results = el('div', { 'data-part': 'salary-results' });

  function clearResults() {
    setText(error, '');
    results.replaceChildren();
  }

  const form = el('form', {
    oninput: clearResults,
    onsubmit(event) {
      event.preventDefault();
      if (!node.open || !plan) return;
      clearResults();
      const outcome = simulateSalaryDelay(plan, {
        salaryText: salary.value, expectedDate: expected.value, delayedDate: delayed.value,
      });
      if (outcome.status !== 'compared') {
        setText(error, errors[outcome.status]);
        return;
      }
      renderCashflowComparison(results, outcome, {
        mode: 'salary', delayedLabel: 'Lương về trễ',
        originalNotes: salaryNotes(outcome.original), delayedNotes: salaryNotes(outcome.delayed),
      });
    },
  },
  el('div', { class: 'stack' },
    el('div', {}, el('label', { for: salary.id }, 'Số tiền lương (đ)'), salary),
    el('div', { class: 'pair' },
      el('div', {}, el('label', { for: expected.id }, 'Ngày nhận dự kiến'), expected),
      el('div', {}, el('label', { for: delayed.id }, 'Ngày nhận nếu bị trễ'), delayed))),
  el('div', { class: 'actions' },
    el('button', { type: 'submit', class: 'button primary', 'data-action': 'salary-compare' }, 'So sánh lịch'),
    el('button', {
      type: 'button', class: 'button', 'data-action': 'salary-cancel', onclick: () => node.close(),
    }, 'Hủy')),
  error);

  const node = dialogEl({
    class: 'panel wide', 'aria-labelledby': 'salary-title',
    onclose() {
      plan = null;
      form.reset();
      clearResults();
      onClose();
    },
  },
  el('header', { class: 'panel-head' }, el('h2', { id: 'salary-title' }, 'Thử lương về trễ'), period),
  form, results);

  return {
    node,
    get isOpen() { return node.open; },
    open(snapshot) {
      plan = snapshot;
      form.reset();
      clearResults();
      setText(period, `Kỳ mô phỏng: ${formatDate(plan.asOf)} – ${formatDate(plan.periodEnd)} · `
        + `Số dư hiện tại ${formatVnd(plan.balance)} · Dự phòng ${formatVnd(plan.reserve)}`);
      node.showModal();
      salary.focus();
    },
    close() { if (node.open) node.close(); },
  };
}
