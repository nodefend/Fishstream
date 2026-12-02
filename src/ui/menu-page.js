import { addDays } from '../core/dates.js';
import { MAX_MENU_DAYS, MEAL_SLOTS } from '../core/menu.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';

const MEAL_LABELS = { breakfast: 'Sáng', lunch: 'Trưa', dinner: 'Tối' };

function showResult(result) {
  if (result.status === 'over_budget') return `Thiếu ${formatVnd(result.shortage)} để xếp các bữa trong kỳ.`;
  if (result.status === 'invalid_budget') return 'Nhập ngân sách lớn hơn 0 bằng VND.';
  if (result.status === 'invalid_menu') return 'Kiểm tra ngày bắt đầu, số ngày và chọn ít nhất một bữa.';
  if (result.status === 'no_dish') return 'Danh mục chưa có món phù hợp cho các bữa đã chọn.';
  if (result.status === 'stale_proposal') return 'Kế hoạch đã thay đổi. Hãy xem đề xuất mới.';
  return 'Chưa thể cập nhật thực đơn.';
}

export function createMenuPage({ onCreate, onFoodEntry, onPreview }) {
  const budget = el('input', { id: 'menu-budget', inputmode: 'numeric', value: '3.000.000' });
  const start = el('input', { id: 'menu-start', type: 'date' });
  const days = el('input', { id: 'menu-days', type: 'number', min: 1, max: MAX_MENU_DAYS, value: 30 });
  const slots = MEAL_SLOTS.map((slot) => el('input', {
    type: 'checkbox', value: slot, checked: slot !== 'breakfast',
  }));
  const message = el('p', { role: 'status', class: 'error', 'data-part': 'menu-error' });
  const form = el('form', {
    class: 'card stack',
    onsubmit(event) {
      event.preventDefault();
      const result = onCreate({
        budgetText: budget.value, startDate: start.value, days: days.valueAsNumber,
        slots: slots.filter(({ checked }) => checked).map(({ value }) => value),
      });
      if (result.status === 'committed') replan.focus();
      else if (result.status !== 'conflict') setText(message, showResult(result));
    },
  },
  el('h2', {}, 'Lập thực đơn cá nhân'),
  el('div', {}, el('label', { for: budget.id }, 'Ngân sách ăn uống (đ)'), budget),
  el('div', {}, el('label', { for: start.id }, 'Ngày bắt đầu'), start),
  el('div', {}, el('label', { for: days.id }, 'Số ngày'), days),
  el('fieldset', {}, el('legend', {}, 'Bữa mỗi ngày'), ...slots.map((input) => (
    el('label', { class: 'menu-slot' }, input, MEAL_LABELS[input.value])
  ))),
  el('div', {}, el('button', { type: 'submit', class: 'button primary', 'data-action': 'menu-create' }, 'Lưu thực đơn')));

  const period = el('p', { class: 'muted' });
  const metrics = ['budget', 'spent', 'remaining', 'planned'].map((key) => el('dd', { 'data-menu-total': key }));
  const replan = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'menu-replan',
    onclick() {
      const result = onPreview();
      setText(message, result.status === 'proposed' ? '' : showResult(result));
    },
  }, 'Xem đề xuất xếp lại');
  const list = el('ul', { class: 'items menu-meals', 'data-part': 'menu-meals' });
  const content = el('div', { class: 'stack' },
    el('section', { class: 'card' }, period,
      el('dl', { class: 'steps' },
        el('dt', {}, 'Ngân sách'), metrics[0],
        el('dt', {}, 'Đã chi trong kỳ'), metrics[1],
        el('dt', {}, 'Còn lại cho các bữa chưa thực hiện'), metrics[2],
        el('dt', {}, 'Dự kiến cho các bữa chưa thực hiện'), metrics[3]),
      replan),
    el('section', { class: 'card' }, el('h2', {}, 'Các bữa trong kỳ'), list));
  const node = el('section', { class: 'tool-page' },
    el('h1', { tabindex: '-1' }, 'Thực đơn'), form, message, content);
  let displayedMenu;

  return {
    node,
    focusReplan() { replan.focus(); },
    showError(result) { setText(message, showResult(result)); },
    render({ menu, plan }) {
      if (!start.value) start.value = `${plan.asOf.slice(0, 7)}-01`;
      form.hidden = menu !== null;
      content.hidden = menu === null;
      if (!menu) {
        displayedMenu = undefined;
        return;
      }
      const signature = JSON.stringify(menu);
      if (signature === displayedMenu) return;
      displayedMenu = signature;
      setText(message, '');
      setText(period, `${formatDate(menu.startDate)} – ${formatDate(addDays(menu.startDate, menu.days - 1))}`);
      for (const value of metrics) setText(value, formatVnd(menu.summary[value.dataset.menuTotal]));
      list.replaceChildren(...menu.meals.map((meal) => el('li', { 'data-meal-id': meal.id },
        el('span', { class: 'entry-name' }, `${formatDate(meal.date)} · ${MEAL_LABELS[meal.slot]} · ${meal.name}`),
        el('span', { class: 'item-amount' }, formatVnd(meal.actualCost ?? meal.cost)),
        meal.status === 'planned'
          ? el('button', {
            type: 'button', class: 'button small', 'data-action': 'meal-eaten',
            'aria-label': `Ghi bữa đã ăn: ${meal.name}, ${MEAL_LABELS[meal.slot]}, ${formatDate(meal.date)}`,
            onclick: () => onFoodEntry(meal.id),
          }, 'Ghi bữa đã ăn')
          : el('span', { class: 'muted' }, meal.status === 'eaten' ? 'Đã ăn' : 'Đã bỏ'),
      )));
    },
  };
}

export function createMenuPreview({ onApply, onClose }) {
  const summary = el('div', { 'data-part': 'menu-preview-summary' });
  const changes = el('ul', { class: 'items', 'data-part': 'menu-preview-changes' });
  const node = dialogEl({ class: 'panel', 'aria-labelledby': 'menu-preview-title', onclose: onClose },
    el('header', { class: 'panel-head' }, el('h2', { id: 'menu-preview-title' }, 'Đề xuất xếp lại thực đơn')),
    summary, changes,
    el('div', { class: 'actions' },
      el('button', {
        type: 'button', class: 'button', 'data-action': 'menu-cancel', onclick: () => node.close(),
      }, 'Hủy'),
      el('button', {
        type: 'button', class: 'button primary', 'data-action': 'menu-apply',
        onclick(event) {
          if (!node.open || event.detail > 1) return;
          node.close();
          onApply();
        },
      }, 'Áp dụng')));
  return {
    node,
    open(proposal) {
      summary.replaceChildren(
        el('p', {}, `Đã chi ${formatVnd(proposal.spent)} · Còn lại ${formatVnd(proposal.remaining)}`),
        el('p', {}, `Chi phí các bữa chưa thực hiện: ${formatVnd(proposal.plannedBefore)} → ${formatVnd(proposal.plannedAfter)}`),
        el('p', {}, `Tổng ước tính cả kỳ: ${formatVnd(proposal.totalAfter)}`),
        el('p', {}, proposal.changes.length ? 'Giữ nguyên các bữa đã thực hiện.' : 'Các bữa hiện tại đã phù hợp với số tiền còn lại.'),
      );
      changes.replaceChildren(...proposal.changes.map(({ date, slot, before, after, difference }) => el('li', {},
        el('span', { class: 'muted' }, `${formatDate(date)} · ${MEAL_LABELS[slot]}`),
        el('span', { class: 'entry-name' }, `${before.name} → ${after.name}`),
        el('span', { class: 'item-amount' }, formatVnd(difference)),
      )));
      node.showModal();
    },
  };
}
