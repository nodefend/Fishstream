import { simulateSalaryDelay } from '../core/cashflow.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';

const errors = {
  period_ended: 'Kỳ hiện tại đã kết thúc.',
  invalid_salary: 'Nhập số tiền lương hợp lệ, lớn hơn 0 đ.',
  invalid_expected_date: 'Chọn ngày nhận dự kiến từ ngày bắt đầu mô phỏng trở đi.',
  invalid_delayed_date: 'Chọn ngày nhận trễ sau ngày nhận dự kiến.',
};

const originalLabel = 'Lịch gốc';
const delayedLabel = 'Lương về trễ';

function dueText(item, date) {
  return `${item.name} · ${formatVnd(item.remaining)}${item.dueDate < date ? ' (quá hạn)' : ''}`;
}

function summaryCard(title, key, result) {
  const short = result.firstShortfall;
  const reserve = result.firstReserveGap;

  return el('section', { class: 'card', 'data-salary-summary': key },
    el('h3', {}, title),
    el('p', {}, `Ngày nhận lương: ${formatDate(result.payDate)}`),
    ...(result.outsidePeriod ? [el('p', { class: 'strong' }, 'Thu nhập ngoài kỳ')] : []),
    el('p', { 'data-part': 'first-shortfall' }, short
      ? `Ngày thiếu tiền đầu tiên: ${formatDate(short.date)} · Thiếu ${formatVnd(short[key].gap)}`
      : 'Đủ trả các khoản trong kỳ'),
    ...(short ? [el('p', {}, `Khoản đến hạn hôm đó: ${short.due.map((item) => dueText(item, short.date)).join(', ')}.`)] : []),
    ...(reserve ? [el('p', {}, `Ngày dưới dự phòng đầu tiên: ${formatDate(reserve.date)} · Thiếu ${formatVnd(reserve[key].gap)} để đủ dự phòng.`)] : []),
    el('p', { class: 'strong', 'data-part': 'ending-balance' }, `Số dư cuối kỳ: ${formatVnd(result.endingBalance)}`));
}

function balanceCell(label, value) {
  const { income, balance, status, gap } = value;
  return el('td', { 'data-label': label, 'data-cashflow-status': status },
    el('div', {},
      el('strong', {}, formatVnd(balance)),
      ...(income ? [el('div', { class: 'muted' }, `Nhận lương ${formatVnd(income)}`)] : []),
      ...(status === 'short_cost' ? [el('div', {}, `Thiếu ${formatVnd(gap)} để trả`)] : []),
      ...(status === 'short_reserve' ? [el('div', {}, `Dưới dự phòng ${formatVnd(gap)}`)] : [])));
}

function comparisonTable(days) {
  return el('table', { class: 'compare-table salary-table' },
    el('caption', {}, 'Số dư cuối ngày'),
    el('thead', {}, el('tr', {}, ...['Ngày', 'Khoản đến hạn', originalLabel, delayedLabel].map((label) => (
      el('th', { scope: 'col' }, label)
    )))),
    el('tbody', {}, ...days.map(({ date, due, original, delayed }) => el('tr', { 'data-salary-day': date },
      el('th', { scope: 'row' }, formatDate(date)),
      el('td', { 'data-label': 'Khoản đến hạn' },
        el('div', {}, ...(due.length ? due.map((item) => el('div', {}, dueText(item, date))) : ['—']))),
      balanceCell(originalLabel, original),
      balanceCell(delayedLabel, delayed)))));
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
      const heading = el('h3', { tabindex: '-1' }, 'So sánh hai lịch');
      results.replaceChildren(
        heading,
        el('div', { class: 'pair' },
          summaryCard(originalLabel, 'original', outcome.original),
          summaryCard(delayedLabel, 'delayed', outcome.delayed)),
        comparisonTable(outcome.days));
      heading.focus();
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
