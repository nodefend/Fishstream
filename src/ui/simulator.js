import { formatVnd } from '../core/money.js';
import { describeGoalImpact } from '../explain/goal-templates.js';
import {
  describeAutoName, describeBudget, formatChange, formatDate, formatPerDay, NAME_ERRORS, PRICE_ERRORS,
} from '../explain/templates.js';
import { dialogEl, el, renderNotices, setText } from './dom.js';

const DEFAULT_SLIDER_MAX = 2_000_000;
const priceText = (amount) => formatVnd(amount).replace(' đ', '');

function createBalanceSuggestions() {
  const list = el('ul', { class: 'items', 'data-part': 'balance-cuts' });
  const hint = el('p', { class: 'muted' });
  const total = el('dd', { 'data-part': 'balance-cut-total' });
  const cost = el('dd', { 'data-part': 'balance-remaining-cost' });
  const totalGap = el('dd', { 'data-part': 'balance-remaining-total' });
  const node = el('section', { class: 'card', 'aria-labelledby': 'balance-suggestions-title', 'data-part': 'balance-suggestions', hidden: true },
    el('h3', { id: 'balance-suggestions-title' }, 'Gợi ý cân đối'), hint, list,
    el('dl', { class: 'steps' },
      el('dt', {}, 'Tổng có thể giảm'), total,
      el('dt', {}, 'Còn thiếu để trả chi phí'), cost,
      el('dt', {}, 'Còn thiếu để trả chi phí và giữ dự phòng'), totalGap));

  return {
    node,
    render(suggestions) {
      node.hidden = !suggestions;
      if (!suggestions) return;
      const { reductions, total: totalAmount, remainingCost, remainingTotal } = suggestions;
      setText(hint, reductions.length ? 'Ước tính nếu bỏ các lượt chi dưới đây. Kế hoạch chưa thay đổi.'
        : 'Không có khoản tùy chọn phù hợp trong kỳ để giảm.');
      list.hidden = reductions.length === 0;
      list.replaceChildren(...reductions.map(({ id, name, amount, dueDate }) => el('li', { 'data-balance-cut': id },
        el('span', { class: 'item-name' }, name), el('span', { class: 'item-amount' }, formatVnd(amount)),
        el('span', { class: 'muted' }, `Bỏ 1 lượt · ${formatDate(dueDate)}`))));
      setText(total, formatVnd(totalAmount));
      setText(cost, formatVnd(remainingCost));
      setText(totalGap, formatVnd(remainingTotal));
    },
  };
}

function planColumn(title, name) {
  const perDay = el('p', { class: 'per-day' });
  const headline = el('p', { class: 'headline' });
  const detail = el('p');
  const expected = el('dd');
  const left = el('dd');
  const node = el('section', { class: 'card result', 'data-plan': name, 'aria-label': title },
    el('h3', {}, title), perDay, headline, detail,
    el('dl', { class: 'steps' },
      el('dt', {}, 'Tổng dự kiến'), expected,
      el('dt', {}, 'Còn trước dự phòng'), left));
  return {
    node,
    render(result) {
      const text = describeBudget(result);
      node.dataset.status = result.status;
      setText(perDay, formatPerDay(result.perDay));
      setText(headline, text.headline);
      setText(detail, text.detail);
      setText(expected, formatVnd(result.expected));
      setText(left, formatVnd(result.beforeReserve));
    },
  };
}

export function createSimulator({
  onName, onPrice, onCompare, onCommit, onSalaryDelay, onPurchaseDelay, onExpenseReduction, onClose, onReload,
}) {
  const title = el('h2', { id: 'trial-title' }, 'Thử phương án');
  const notices = el('div', { role: 'status', 'data-part': 'notices' });
  const name = el('input', {
    id: 'trial-name', type: 'text', autocomplete: 'off',
    'aria-describedby': 'trial-name-hint trial-name-error', oninput: () => onName(name.value),
  });
  const nameHint = el('p', { id: 'trial-name-hint', class: 'muted', 'data-part': 'name-hint' });
  const nameMessage = el('p', { id: 'trial-name-error', class: 'error', role: 'status', 'data-part': 'name-error' });
  const input = el('input', {
    id: 'trial-price', type: 'text', inputmode: 'numeric', autocomplete: 'off', autofocus: true,
    'aria-describedby': 'trial-error', oninput: () => onPrice(input.value),
  });
  const slider = el('input', {
    id: 'trial-price-slider', type: 'range', min: 0, max: DEFAULT_SLIDER_MAX, step: 1, value: 0,
    'aria-describedby': 'trial-slider-hint',
    oninput() {
      input.value = priceText(slider.valueAsNumber);
      onPrice(slider.value);
    },
  });
  const sliderMax = el('span');
  const error = el('p', { id: 'trial-error', class: 'error', role: 'status', 'data-part': 'price-error' });
  const current = planColumn('Kế hoạch đang dùng', 'current');
  const trial = planColumn('Phương án đang thử', 'trial');
  const balanceSuggestions = createBalanceSuggestions();
  const change = el('p', { 'data-part': 'change' });
  const goalImpact = el('p', { 'data-part': 'goal-impact' });
  const live = el('p', { class: 'sr-only', role: 'status', 'data-part': 'live' });
  const compare = el('button', {
    type: 'button', class: 'button', 'data-action': 'compare', onclick: onCompare,
  }, 'So sánh phương án');
  const commit = el('button', {
    type: 'submit', class: 'button primary', 'data-action': 'commit',
  }, 'Chốt kế hoạch');
  const salaryDelay = el('button', {
    type: 'button', class: 'button', 'data-action': 'try-salary-delay', onclick: onSalaryDelay,
  }, 'Thử lương về trễ');
  const purchaseDelay = el('button', {
    type: 'button', class: 'button', 'data-action': 'try-purchase-delay', onclick: onPurchaseDelay,
  }, 'Thử hoãn mua');
  const expenseReduction = el('button', {
    type: 'button', class: 'button', 'data-action': 'try-expense-reduction', onclick: onExpenseReduction,
  }, 'Thử giảm chi');

  const node = dialogEl({ class: 'panel', 'aria-labelledby': 'trial-title', onclose: onClose },
    el('form', { onsubmit: (event) => { event.preventDefault(); onCommit(); } },
      el('header', { class: 'panel-head' }, title, el('p', { class: 'muted' }, 'Khoản muốn mua')),
      notices,
      el('label', { for: 'trial-name' }, 'Tên khoản muốn mua'), name, nameHint, nameMessage,
      el('label', { for: 'trial-price' }, 'Giá đang thử (đ)'), input, error,
      el('label', { for: slider.id }, 'Kéo để thử giá'), slider,
      el('div', { class: 'price-slider-scale muted' }, el('span', {}, '0 đ'), sliderMax),
      el('p', { id: 'trial-slider-hint', class: 'muted' }, 'Có thể nhập giá cao hơn trong ô giá.'),
      change,
      el('div', { class: 'pair' }, current.node, trial.node),
      balanceSuggestions.node,
      goalImpact,
      live,
      el('p', { class: 'muted' }, 'Chốt chỉ lưu vào kế hoạch dự kiến, chưa trừ số dư.'),
      el('div', { class: 'actions' },
        commit, compare, salaryDelay, purchaseDelay, expenseReduction,
        el('button', {
          type: 'button', class: 'button', 'data-action': 'cancel', onclick: () => node.close(),
        }, 'Hủy, giữ kế hoạch hiện tại'))));

  function syncSlider(amount) {
    if (amount > Number(slider.max)) slider.max = String(amount);
    if (slider.valueAsNumber !== amount) slider.value = String(amount);
    slider.setAttribute('aria-valuetext', formatVnd(amount));
    setText(sliderMax, formatVnd(Number(slider.max)));
  }

  return {
    node,
    open(state) {
      const { draft, priceError } = state.trial;
      // Ô giá giữ chuỗi người dùng nhập đến khi họ kéo thanh giá hoặc mở lượt thử khác.
      name.value = draft.item.name;
      input.value = priceError ? '' : priceText(draft.item.amount);
      slider.max = String(DEFAULT_SLIDER_MAX);
      syncSlider(draft.item.amount);
      node.showModal();
      input.focus();
      input.select();
    },
    get isOpen() { return node.open; },
    close() { if (node.open) node.close(); },
    focusPrice() { input.focus(); },
    render(state) {
      const { draft, priceError, nameError, autoName, evaluation } = state.trial;
      setText(title, draft.mode === 'edit' ? 'Sửa khoản đã chốt' : 'Thử phương án');
      salaryDelay.hidden = purchaseDelay.hidden = expenseReduction.hidden = draft.mode === 'edit';
      renderNotices(notices, state, onReload);

      setText(error, priceError ? PRICE_ERRORS[priceError] : '');
      input.setAttribute('aria-invalid', String(Boolean(priceError)));
      syncSlider(draft.item.amount);
      nameHint.hidden = !autoName;
      setText(nameHint, autoName ? describeAutoName(autoName) : '');
      setText(nameMessage, nameError ? NAME_ERRORS[nameError] : '');
      name.setAttribute('aria-invalid', String(Boolean(nameError)));
      commit.disabled = !evaluation || Boolean(nameError);
      compare.disabled = !evaluation;

      current.render(state.budget);
      trial.node.hidden = !evaluation;
      change.hidden = !evaluation;
      balanceSuggestions.render(state.trial.balanceSuggestions);
      const impact = state.trial.goalImpact;
      goalImpact.hidden = !evaluation || !impact;
      setText(goalImpact, evaluation && impact ? describeGoalImpact(state.plan.goal.name, impact) : '');
      if (!evaluation) {
        setText(live, '');
        return;
      }
      trial.render(evaluation.trial);
      setText(change, `So với kế hoạch đang dùng: dự kiến ${formatChange(evaluation.change.expected)}`
        + (evaluation.change.perDay === null
          ? '.' : `, mức mỗi ngày ${formatChange(evaluation.change.perDay)}.`));
      const text = describeBudget(evaluation.trial);
      setText(live, `Giá ${formatVnd(draft.item.amount)}: ${formatPerDay(evaluation.trial.perDay)}. `
        + `${text.headline}. ${text.detail}`);
    },
  };
}
