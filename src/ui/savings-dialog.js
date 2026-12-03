import {
  COLUMNS, describeAdvantage, describeSavingsInput, describeSavingsRow, METHOD_LABELS, RATE_ERRORS,
  SAVINGS_NOTES, summarizeSavings,
} from '../explain/savings-templates.js';
import { el, setText } from './dom.js';

/** So sánh khi gửi tiết kiệm. onCompare chỉ đọc; lãi suất chỉ sống trong màn này. */
export function createSavingsDialog({ onCompare }) {
  let optionId = null;
  const subtitle = el('p', { class: 'muted' });
  const inputs = el('p', { 'data-part': 'savings-input' });
  const rate = el('input', {
    id: 'savings-rate', type: 'text', inputmode: 'decimal', autocomplete: 'off', autofocus: true,
    'aria-describedby': 'savings-rate-error', oninput: () => update(),
  });
  const error = el('p', { id: 'savings-rate-error', class: 'error', role: 'status' });
  const rows = el('tbody', { role: 'rowgroup', 'data-part': 'savings-rows' });
  // Khai báo role để bảng vẫn là bảng khi CSS xếp dọc ở màn hẹp.
  const table = el('table', { class: 'compare-table', role: 'table', 'aria-labelledby': 'savings-title' },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' },
      ...['Cách tính', ...COLUMNS].map((name) => el('th', { role: 'columnheader', scope: 'col' }, name)))),
    rows);
  const advantage = el('p', { class: 'strong', 'data-part': 'savings-advantage' });
  const live = el('p', { class: 'sr-only', role: 'status' });

  const node = el('dialog', { class: 'panel wide', 'aria-labelledby': 'savings-title' },
    el('header', { class: 'panel-head' },
      el('h2', { id: 'savings-title' }, 'So sánh khi gửi tiết kiệm'), subtitle),
    inputs,
    el('label', { for: 'savings-rate' }, 'Lãi suất giả định (%/năm)'), rate, error,
    table, advantage, live,
    ...SAVINGS_NOTES.map((note) => el('p', { class: 'muted note' }, note)),
    el('div', { class: 'actions' }, el('button', {
      type: 'button', class: 'button', 'data-action': 'savings-close', onclick: () => node.close(),
    }, 'Đóng')));

  function row(result) {
    const { name, note } = METHOD_LABELS[result.id];
    return el('tr', { role: 'row', 'data-method': result.id },
      el('th', { role: 'rowheader', scope: 'row' }, name,
        ...(note ? [el('span', { class: 'muted' }, note)] : [])),
      ...describeSavingsRow(result).map((text, index) => el('td', {
        role: 'cell', 'data-label': COLUMNS[index],
        // Số tiền và số tháng giữ trên một dòng; câu dài vẫn được xuống dòng.
        class: /^([\d.]+ đ|Tháng [\d.]+)$/.test(text) ? 'one-line' : '',
      }, text)));
  }

  function update() {
    const result = onCompare(optionId, rate.value);
    const { comparison } = result;
    setText(error, result.status === 'invalid_rate' ? RATE_ERRORS[result.error] : '');
    rate.setAttribute('aria-invalid', String(!comparison));
    table.hidden = !comparison;
    // Lãi suất sai thì không giữ kết quả cũ cạnh số mới.
    rows.replaceChildren(...(comparison ? comparison.rows.map(row) : []));
    setText(advantage, comparison ? describeAdvantage(comparison) : '');
    setText(live, comparison ? summarizeSavings(comparison) : '');
    if (comparison) setText(inputs, describeSavingsInput(comparison));
  }

  return {
    node,
    open(id, title) {
      optionId = id;
      setText(subtitle, title);
      rate.value = '0';
      update();
      node.showModal();
      rate.select();
    },
    close() { if (node.open) node.close(); },
  };
}
