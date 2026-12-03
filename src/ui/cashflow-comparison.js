import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { el } from './dom.js';

const originalLabel = 'Lịch gốc';

function dueText(item, date) {
  return `${item.name} · ${formatVnd(item.remaining)}${item.dueDate < date ? ' (quá hạn)' : ''}`;
}

function summaryCard(title, key, result, mode, notes) {
  const short = result.firstShortfall;
  const reserve = result.firstReserveGap;
  const due = short && (key === 'original' ? short.due : short.delayedDue);

  return el('section', { class: 'card', [`data-${mode}-summary`]: key },
    el('h3', {}, title),
    ...notes,
    el('p', { 'data-part': 'first-shortfall' }, short
      ? `Ngày thiếu tiền đầu tiên: ${formatDate(short.date)} · Thiếu ${formatVnd(short[key].gap)}`
      : 'Đủ trả các khoản trong kỳ'),
    ...(due?.length ? [el('p', {}, `Khoản đến hạn hôm đó: ${due.map((item) => dueText(item, short.date)).join(', ')}.`)] : []),
    ...(reserve ? [el('p', {}, `Ngày dưới dự phòng đầu tiên: ${formatDate(reserve.date)} · Thiếu ${formatVnd(reserve[key].gap)} để đủ dự phòng.`)] : []),
    el('p', { class: 'strong', 'data-part': 'ending-balance' }, `Số dư cuối kỳ: ${formatVnd(result.endingBalance)}`));
}

function balanceCell(label, { income, balance, status, gap }, due = []) {
  return el('td', { 'data-label': label, 'data-cashflow-status': status },
    el('div', {},
      el('strong', {}, formatVnd(balance)),
      ...(income ? [el('div', { class: 'muted' }, `Nhận lương ${formatVnd(income)}`)] : []),
      ...(status === 'short_cost' ? [el('div', {}, `Thiếu ${formatVnd(gap)} để trả`)] : []),
      ...(status === 'short_reserve' ? [el('div', {}, `Dưới dự phòng ${formatVnd(gap)}`)] : []),
      ...due.map((text) => el('div', { class: 'muted' }, text))));
}

function comparisonTable(days, mode, delayedLabel) {
  const sharedDue = mode === 'salary';
  const headings = ['Ngày', ...(sharedDue ? ['Khoản đến hạn'] : []), originalLabel, delayedLabel];
  return el('table', { class: 'compare-table cashflow-table' },
    el('caption', {}, 'Số dư cuối ngày'),
    el('thead', {}, el('tr', {}, ...headings.map((label) => el('th', { scope: 'col' }, label)))),
    el('tbody', {}, ...days.map(({ date, due, delayedDue, original, delayed }) => el('tr', { [`data-${mode}-day`]: date },
      el('th', { scope: 'row' }, formatDate(date)),
      ...(sharedDue ? [el('td', { 'data-label': 'Khoản đến hạn' },
        el('div', {}, ...(due.length ? due.map((item) => el('div', {}, dueText(item, date))) : ['—'])))] : []),
      balanceCell(originalLabel, original, sharedDue ? [] : due.map((item) => dueText(item, date))),
      balanceCell(delayedLabel, delayed, sharedDue ? [] : delayedDue.map((item) => dueText(item, date)))))));
}

export function renderCashflowComparison(results, { days, original, delayed }, {
  mode, delayedLabel, originalNotes, delayedNotes,
}) {
  const heading = el('h3', { tabindex: '-1' }, 'So sánh hai lịch');
  results.replaceChildren(
    heading,
    el('div', { class: 'pair' },
      summaryCard(originalLabel, 'original', original, mode, originalNotes),
      summaryCard(delayedLabel, 'delayed', delayed, mode, delayedNotes)),
    comparisonTable(days, mode, delayedLabel));
  heading.focus();
}
