import { formatVnd } from '../core/money.js';
import { SETTINGS_ERRORS } from '../explain/goal-templates.js';
import { describeBudget, formatPerDay } from '../explain/templates.js';
import { el, setText } from './dom.js';

/** Trang Thiết lập: số dư khai báo và dự phòng giữ lại. onPreview chỉ đọc, onSave mới lưu. */
export function createSettings({ onPreview, onSave }) {
  const field = (name, label, hint) => {
    const input = el('input', {
      id: `settings-${name}`, type: 'text', inputmode: 'numeric', autocomplete: 'off',
      'aria-describedby': `settings-${name}-hint settings-${name}-error`, oninput: () => preview(),
    });
    const error = el('p', { id: `settings-${name}-error`, class: 'error', role: 'status' });
    const node = el('div', {}, el('label', { for: `settings-${name}` }, label), input,
      el('p', { id: `settings-${name}-hint`, class: 'muted' }, hint), error);
    return { input, error, node };
  };
  const balance = field('balance', 'Số dư khai báo (đ)', 'Số dư hiện tại, đã trừ các khoản đã ghi nhận thanh toán. Không gồm tiền đã dành riêng cho mục tiêu.');
  const reserve = field('reserve', 'Quỹ dự phòng muốn giữ (đ)',
    'Mức giữ lại trong số dư. Khác với dự phòng mỗi tháng dùng để lập lộ trình.');
  const perDay = el('p', { class: 'per-day', 'data-part': 'settings-per-day' });
  const headline = el('p', { class: 'headline', 'data-part': 'settings-headline' });
  const detail = el('p', {});
  const result = el('section', { class: 'card result', role: 'status', 'aria-label': 'Kết quả với số đang nhập' },
    el('p', { class: 'caption' }, 'Với số đang nhập, có thể chi thêm khoảng'), perDay, headline, detail);
  const save = el('button', { type: 'submit', class: 'button primary', 'data-action': 'settings-save' }, 'Lưu thiết lập');

  const texts = () => ({ balanceText: balance.input.value, reserveText: reserve.input.value });

  const node = el('section', { class: 'page' },
    el('h1', {}, 'Thiết lập'),
    el('form', { class: 'card stack', onsubmit: (event) => { event.preventDefault(); onSave(texts()); } },
      balance.node, reserve.node, result, el('div', {}, save)));

  function preview() {
    const { errors, budget } = onPreview(texts());
    for (const [name, { input, error }] of [['balance', balance], ['reserve', reserve]]) {
      setText(error, errors[name] ? SETTINGS_ERRORS[errors[name]] : '');
      input.setAttribute('aria-invalid', String(Boolean(errors[name])));
    }
    save.disabled = !budget;
    result.hidden = !budget;
    if (!budget) return;
    const text = describeBudget(budget);
    result.dataset.status = budget.status;
    setText(perDay, formatPerDay(budget.perDay));
    setText(headline, text.headline);
    setText(detail, text.detail);
  }

  return {
    node,
    /** Điền số đang dùng. Chỉ gọi khi mở trang, sau khi lưu hoặc tải bản mới. */
    fill({ plan }) {
      balance.input.value = formatVnd(plan.balance).replace(' đ', '');
      reserve.input.value = formatVnd(plan.reserve).replace(' đ', '');
      preview();
    },
    prepare(fields) {
      if (fields.balanceText !== undefined) balance.input.value = fields.balanceText;
      if (fields.reserveText !== undefined) reserve.input.value = fields.reserveText;
      preview();
    },
    focus() { balance.input.focus(); },
  };
}
