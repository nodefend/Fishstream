import { FOOD_LABEL } from '../core/ledger.js';
import { formatVnd, parseVnd } from '../core/money.js';
import { calculateTrial7, trial7EndDate } from '../core/trial7.js';
import { SETTINGS_ERRORS } from '../explain/goal-templates.js';
import { formatDate } from '../explain/templates.js';
import { el, setText } from './dom.js';

function field(id, label, props) {
  const input = el('input', { id, 'aria-describedby': `${id}-error`, ...props });
  const error = el('p', { id: `${id}-error`, class: 'error', role: 'status' });
  return { input, error, node: el('div', {}, el('label', { for: id }, label), input, error) };
}

function setError({ input, error }, message = '') {
  setText(error, message);
  input.setAttribute('aria-invalid', String(Boolean(message)));
}

function dateError(input) {
  if (input.validity.badInput) return 'Nhập ngày bắt đầu hợp lệ.';
  if (!input.value) return 'Nhập ngày bắt đầu.';
  try {
    trial7EndDate(input.value);
    return '';
  } catch {
    return 'Nhập ngày bắt đầu hợp lệ cho kỳ 7 ngày.';
  }
}

function limitError(input, parsed) {
  if (parsed.ok) return '';
  if (input.value.trim().startsWith('-')) return 'Hạn mức không được âm.';
  return SETTINGS_ERRORS[parsed.error];
}

export function createTrial7Page({ getPlan, onPreview, onInvalidate }) {
  let submitted = null;
  const heading = el('h1', { tabindex: '-1' }, 'Thử ngân sách 7 ngày');
  const limit = field('trial7-limit', 'Hạn mức ăn uống (đ)', { type: 'text', inputmode: 'numeric', autocomplete: 'off' });
  const start = field('trial7-start', 'Ngày bắt đầu', { type: 'date' });
  const form = el('form', { class: 'card stack', novalidate: true, onsubmit: submit },
    el('div', { class: 'pair' }, limit.node, start.node),
    el('div', {}, el('button', { type: 'submit', class: 'button primary', 'data-action': 'trial7-try' }, 'Thử')));

  const period = el('p', { class: 'muted', 'data-part': 'trial7-period' });
  const status = el('p', { 'data-part': 'trial7-status' });
  const outcome = el('h2', { class: 'headline per-day', tabindex: '-1', 'data-part': 'trial7-result' });
  const limitValue = el('dd', { 'data-part': 'trial7-limit' });
  const spent = el('dd', { 'data-part': 'trial7-spent' });
  const card = el('section', { class: 'card result' },
    outcome, status, period,
    el('dl', { class: 'steps' }, el('dt', {}, 'Hạn mức'), limitValue, el('dt', {}, 'Đã chi'), spent));

  const reference = el('p', { class: 'muted' });
  const progressTitle = el('h2', { 'data-part': 'trial7-progress' });
  const bar = el('progress', { 'aria-label': 'Tiến độ kỳ thử ngân sách' });
  const daysLeft = el('p', { 'data-part': 'trial7-days-left' });
  const perDay = el('p', { class: 'muted', 'data-part': 'trial7-per-day' });
  const progress = el('section', { class: 'card result' },
    progressTitle, reference, bar, daysLeft, perDay);

  const items = el('ul', { class: 'items', 'data-part': 'trial7-transactions' });
  const empty = el('p', { class: 'muted note' }, 'Chưa có giao dịch Ăn uống trong kỳ.');
  const details = el('details', { class: 'card' },
    el('summary', { class: 'button', 'data-action': 'trial7-view-transactions' }, 'Xem giao dịch trong kỳ'),
    empty, items);
  const preview = el('button', {
    type: 'button', class: 'button', 'data-action': 'trial7-replan',
    onclick: () => previewSubmitted(),
  }, 'Xem đề xuất điều chỉnh bữa còn lại');
  const results = el('div', { class: 'stack', hidden: true, 'data-part': 'trial7-results' },
    card, progress, el('div', { class: 'card-actions' }, preview), details);
  const replanError = el('p', { class: 'error', role: 'status', hidden: true, 'data-part': 'trial7-replan-error' });
  const node = el('section', { class: 'tool-page' }, heading, form, replanError, results);

  function invalidate() {
    if (submitted) onInvalidate();
    submitted = null;
    replanError.hidden = true;
    results.hidden = true;
  }

  function previewSubmitted(expected = submitted) {
    if (!submitted || submitted !== expected) return false;
    replanError.hidden = true;
    onPreview(submitted);
    return true;
  }

  for (const entry of [limit, start]) {
    entry.input.addEventListener('input', () => {
      setError(entry);
      invalidate();
    });
  }

  function render(result, asOf) {
    const over = result.overLimit > 0;
    card.dataset.status = over ? 'over_limit' : 'ok';
    setText(outcome, over ? `Vượt ${formatVnd(result.overLimit)}` : `Còn ${formatVnd(result.remaining)}`);
    setText(status, over ? 'Vượt hạn mức' : 'Còn trong hạn mức');
    setText(period, `Từ ${formatDate(result.startDate)} đến ${formatDate(result.endDate)}`);
    setText(limitValue, formatVnd(result.limit));
    setText(spent, formatVnd(result.spent));

    const time = result.progress;
    setText(reference, `Ngày tham chiếu của app: ${formatDate(asOf)}`);
    bar.max = time.totalDays;
    bar.value = time.day;
    if (time.phase === 'upcoming') {
      setText(progressTitle, 'Kỳ chưa bắt đầu');
      setText(daysLeft, `Còn ${time.daysLeft} ngày trong kỳ.`);
    } else if (time.phase === 'ended') {
      setText(progressTitle, 'Kỳ đã kết thúc');
      setText(daysLeft, 'Kết quả tính cho cả kỳ.');
    } else {
      setText(progressTitle, `Ngày ${time.day} trên ${time.totalDays}`);
      setText(daysLeft, `Còn ${time.daysLeft} ngày sau hôm nay.`);
    }
    perDay.hidden = time.perDay === null;
    if (time.perDay !== null) setText(perDay, `Chi tham khảo cho các ngày còn lại: ${formatVnd(time.perDay)}/ngày.`);

    empty.hidden = result.transactions.length > 0;
    items.replaceChildren(...result.transactions.toReversed().map(({ id, name, amount, date }) => el('li', {
      'data-trial7-transaction': id,
    },
    el('span', { class: 'entry-name' }, name),
    el('span', { class: 'item-amount' }, formatVnd(amount)),
    el('span', { class: 'muted' }, `${FOOD_LABEL} · ${formatDate(date)}`))));
    results.hidden = false;
    outcome.focus();
  }

  function submit(event) {
    event.preventDefault();
    invalidate();
    const amount = parseVnd(limit.input.value);
    const limitMessage = limitError(limit.input, amount);
    const dateMessage = dateError(start.input);
    setError(limit, limitMessage);
    setError(start, dateMessage);
    if (limitMessage || dateMessage) {
      (limitMessage ? limit.input : start.input).focus();
      return;
    }

    const { asOf, transactions } = getPlan();
    submitted = Object.freeze({ limit: amount.value, startDate: start.input.value });
    render(calculateTrial7({ ...submitted, asOf, transactions }), asOf);
  }

  return {
    node,
    getSubmission: () => submitted,
    previewSubmitted,
    focus() { heading.focus(); },
    showReplanError(message) {
      setText(replanError, message);
      replanError.hidden = false;
    },
    reset() {
      invalidate();
      form.reset();
      setError(limit);
      setError(start);
      details.open = false;
      items.replaceChildren();
    },
  };
}
