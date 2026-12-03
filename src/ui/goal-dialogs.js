import { formatVnd } from '../core/money.js';
import {
  CONTRIBUTION_NOTE, describeAdjustment, describeBasis, describeDifference, describeGoal, describeMilestone,
  describeOption, describeProgressMilestone, GOAL_ERRORS, optionTitle,
} from '../explain/goal-templates.js';
import { dialogEl, el, renderNotices, setText } from './dom.js';

// Màn dài: đặt tiêu điểm ở tiêu đề để mở ra từ đầu, không cuộn tới nút ở cuối.
const FOCUS_AT_TOP = { tabindex: '-1', autofocus: true };

/** Bước 1: nhập mục tiêu. Đóng bằng cách nào cũng là hủy. */
export function createGoalForm({ onChange, onSimulate, onClose, onReload }) {
  const title = el('h2', { id: 'goal-title' });
  const notices = el('div', { role: 'status', 'data-part': 'notices' });
  const fields = [
    ['name', 'Mục tiêu', {}],
    ['target', 'Số tiền cần (đ)', { inputmode: 'numeric' }],
    ['saved', 'Đã dành riêng (đ), nằm ngoài số dư', { inputmode: 'numeric' }],
    ['deadline', 'Hạn mong muốn (tháng), để trống nếu chưa có', { inputmode: 'numeric' }],
  ].map(([field, label, extra]) => {
    const input = el('input', {
      id: `goal-${field}`, type: 'text', autocomplete: 'off', 'aria-describedby': `goal-${field}-error`,
      oninput: () => onChange(field, input.value), ...extra,
    });
    const error = el('p', { id: `goal-${field}-error`, class: 'error', role: 'status' });
    return {
      field, input, error, nodes: [el('label', { for: `goal-${field}` }, label), input, error],
    };
  });
  const summary = el('p', { class: 'strong', role: 'status', 'data-part': 'goal-summary' });
  const cashflow = el('dl', { class: 'steps' });
  const simulate = el('button', {
    type: 'submit', class: 'button primary', 'data-action': 'simulate',
  }, 'Mô phỏng lộ trình');

  const node = dialogEl({ class: 'panel', 'aria-labelledby': 'goal-title', onclose: onClose },
    el('form', { onsubmit: (event) => { event.preventDefault(); onSimulate(); } },
      el('header', { class: 'panel-head' }, title, el('p', { class: 'muted' }, 'Dữ liệu minh họa, sửa được')),
      notices,
      ...fields.flatMap(({ nodes }) => nodes),
      summary,
      el('details', {}, el('summary', { class: 'button' }, 'Xem thu chi mỗi tháng đang dùng'), cashflow),
      el('div', { class: 'actions' },
        simulate,
        el('button', {
          type: 'button', class: 'button', 'data-action': 'goal-cancel', onclick: () => node.close(),
        }, 'Hủy, giữ kế hoạch hiện tại'))));

  const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

  return {
    node,
    open(state) {
      const { texts } = state.goalDraft.draft;
      for (const { field, input } of fields) input.value = texts[field];
      setText(title, state.goal ? 'Thử lộ trình khác' : 'Mục tiêu mới');
      node.showModal();
      fields[0].input.focus();
    },
    get isOpen() { return node.open; },
    close() { if (node.open) node.close(); },
    focus() { simulate.focus(); },
    render(state) {
      const { draft, errors, evaluation } = state.goalDraft;
      renderNotices(notices, state, onReload);
      for (const { field, input, error } of fields) {
        setText(error, errors[field] ? GOAL_ERRORS[field][errors[field]] : '');
        input.setAttribute('aria-invalid', String(Boolean(errors[field])));
      }
      setText(summary, evaluation ? describeGoal(evaluation.result) : '');
      simulate.disabled = !evaluation || evaluation.result.remaining === 0;
      cashflow.replaceChildren(
        ...row('Thu nhập', formatVnd(draft.cashflow.income)),
        ...row('Chi thiết yếu', formatVnd(draft.cashflow.essentials)),
        ...row('Dự phòng mỗi tháng', formatVnd(draft.cashflow.monthlyReserve)),
        ...draft.cashflow.optional.flatMap(({ name, amount }) => row(name, formatVnd(amount))),
        ...(evaluation
          ? row('Có thể dành với mức chi hiện tại', formatVnd(evaluation.result.currentPerPeriod)) : []),
      );
    },
  };
}

/** Bước 2: các lộ trình cạnh nhau. Chọn một lộ trình để xem trước. */
export function createGoalCompare({ onSelect, onSavings, onClose }) {
  const subtitle = el('p', { class: 'muted' });
  const summary = el('p', { class: 'strong' });
  const basis = el('p', { 'data-part': 'goal-basis' });
  const cards = el('div', { class: 'stack', 'data-part': 'goal-cards' });
  const node = el('dialog', { class: 'panel', 'aria-labelledby': 'goal-compare-title', onclose: onClose },
    el('header', { class: 'panel-head' },
      el('h2', { id: 'goal-compare-title', ...FOCUS_AT_TOP }, 'So sánh lộ trình'), subtitle),
    summary, basis, cards,
    el('p', { class: 'muted' }, 'Thời gian dự kiến theo số tiền thực sự để dành mỗi tháng.'),
    el('div', { class: 'actions' }, el('button', {
      type: 'button', class: 'button', 'data-action': 'goal-back',
      onclick: () => node.close(),
    }, 'Quay lại')));

  function card(option, result) {
    const text = describeOption(option, result);
    const heading = optionTitle(option);
    const available = option.status !== 'unreachable' && option.status !== 'reached';
    return el('section', { class: 'card stack', 'data-option': option.id },
      el('h3', {}, heading),
      el('p', { class: 'strong' }, `Dành ${text.saving}`),
      el('p', {}, text.time),
      ...(text.gap ? [el('p', {}, text.gap)] : []),
      option.adjustments.length === 0
        ? el('p', { class: 'muted' }, 'Không cần giảm khoản nào.')
        : el('ul', {}, ...option.adjustments.map((item) => el('li', {}, describeAdjustment(item)))),
      el('div', { class: 'card-actions' },
        ...(available ? [el('button', {
          type: 'button', class: 'button', 'data-select': option.id,
          'aria-label': `Xem kế hoạch ${option.periods} tháng, ${heading}`,
          onclick: () => onSelect(option.id),
        }, `Xem kế hoạch ${option.periods} tháng`)] : []),
        el('button', {
          type: 'button', class: 'button', 'data-savings': option.id,
          'aria-label': `So sánh khi gửi tiết kiệm, ${heading}`,
          onclick: () => onSavings(option.id, `${heading} · dành ${text.saving}`),
        }, 'So sánh khi gửi tiết kiệm')));
  }

  return {
    node,
    open({ result, basis: route }) {
      setText(subtitle, `Cùng một mục tiêu ${formatVnd(result.target)}`);
      setText(summary, describeGoal(result));
      const text = route ? describeBasis(route) : '';
      basis.hidden = !text;
      setText(basis, text);
      cards.replaceChildren(...result.options.map((option) => card(option, result)));
      node.showModal();
    },
    close() { if (node.open) node.close(); },
  };
}

/** Bước 3: xem chênh lệch trước khi chốt. */
export function createGoalPreview({ onCommit, onClose }) {
  const title = el('h2', { id: 'goal-preview-title', ...FOCUS_AT_TOP });
  const body = el('div', { class: 'stack', 'data-part': 'goal-preview' });
  const node = el('dialog', { class: 'panel', 'aria-labelledby': 'goal-preview-title', onclose: onClose },
    el('header', { class: 'panel-head' }, title, el('p', { class: 'muted' }, 'Xem trước khi chốt')),
    body,
    el('div', { class: 'actions' },
      el('button', {
        type: 'button', class: 'button primary', 'data-action': 'goal-commit', onclick: onCommit,
      }, 'Chốt kế hoạch'),
      el('button', {
        type: 'button', class: 'button', 'data-action': 'goal-preview-back',
        onclick: () => node.close(),
      }, 'Quay lại')));

  return {
    node,
    open({ draft, evaluation: { result, selected, milestones, basis } }) {
      const text = describeOption(selected, result);
      const basisText = basis ? describeBasis(basis) : '';
      setText(title, draft.texts.name.trim());
      body.replaceChildren(
        el('section', { class: 'card stack' },
          el('p', { class: 'strong' }, `Dành ${text.saving}`),
          el('p', {}, text.time),
          ...(text.gap ? [el('p', {}, text.gap)] : []),
          el('p', { 'data-part': 'goal-difference' }, describeDifference(selected, result)),
          ...(basisText ? [el('p', { 'data-part': 'goal-basis' }, basisText)] : [])),
        el('section', { class: 'card stack' },
          el('h3', {}, 'Khoản cần điều chỉnh mỗi tháng'),
          selected.adjustments.length === 0
            ? el('p', {}, 'Không cần giảm khoản nào.')
            : el('ul', {}, ...selected.adjustments.map((item) => el('li', {}, describeAdjustment(item))))),
        el('section', { class: 'card stack' },
          el('h3', {}, 'Mốc dự kiến'),
          el('ul', { 'data-part': 'goal-preview-milestones' }, ...milestones.map((milestone) => el('li', {},
            milestone.kind ? describeProgressMilestone(milestone) : describeMilestone(milestone))))),
        el('p', {}, 'Chốt chỉ lưu lộ trình dự kiến. Số dư và số đã dành thực tế không đổi.'),
        el('p', { class: 'muted' }, CONTRIBUTION_NOTE),
      );
      node.showModal();
    },
    close() { if (node.open) node.close(); },
  };
}
