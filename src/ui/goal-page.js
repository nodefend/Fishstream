import { formatVnd } from '../core/money.js';
import {
  CONTRIBUTION_NOTE, describeAdjustment, describeMilestone, describeOption, optionTitle,
} from '../explain/goal-templates.js';
import { el, setText } from './dom.js';

/** Trang Mục tiêu: lộ trình đã chốt, hoặc lời mời tạo mục tiêu. */
export function createGoalPage({ onStart }) {
  const body = el('div', { class: 'stack', 'data-part': 'goal' });
  const start = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'goal', onclick: onStart,
  });
  const node = el('section', { class: 'page' }, el('h1', {}, 'Mục tiêu'), body, el('div', {}, start));
  const row = (label, value, part) => [el('dt', {}, label), el('dd', { 'data-part': part }, value)];

  return {
    node,
    focus() { start.focus(); },
    render({ plan, goal }) {
      setText(start, goal ? 'Thử lộ trình khác' : 'Tạo mục tiêu');
      if (!goal) {
        body.replaceChildren(el('p', {}, 'Chưa có lộ trình. Tạo mục tiêu để so sánh các cách dành tiền và thời điểm đủ tiền.'));
        return;
      }
      const { result, selected, milestones } = goal;
      const text = describeOption(selected, result);
      body.replaceChildren(
        el('section', { class: 'card stack', 'aria-label': 'Lộ trình đã chốt' },
          el('h2', { 'data-part': 'goal-name' }, plan.goal.name),
          el('p', { class: 'muted' }, 'Dữ liệu minh họa'),
          el('p', { class: 'strong', 'data-part': 'goal-saving' }, `Dành ${text.saving}`),
          el('p', { 'data-part': 'goal-time' }, text.time),
          ...(text.gap ? [el('p', {}, text.gap)] : []),
          el('dl', { class: 'steps' },
            ...row('Số tiền cần', formatVnd(result.target), 'goal-target'),
            ...row('Đã dành thực tế', formatVnd(result.saved), 'goal-saved'),
            ...row('Còn cần tích lũy', formatVnd(result.remaining), 'goal-remaining')),
          el('p', { class: 'muted' }, CONTRIBUTION_NOTE)),
        el('section', { class: 'card stack', 'aria-label': 'Khoản cần điều chỉnh' },
          el('h2', {}, optionTitle(selected)),
          ...(selected.adjustments.length === 0
            ? [el('p', {}, 'Không cần giảm khoản nào.')]
            : [el('ul', { 'data-part': 'goal-cuts' },
              ...selected.adjustments.map((item) => el('li', {}, describeAdjustment(item))))])),
        el('section', { class: 'card stack', 'aria-label': 'Mốc dự kiến' },
          el('h2', {}, 'Mốc dự kiến'),
          el('ul', { 'data-part': 'goal-milestones' },
            ...milestones.map((milestone) => el('li', {}, describeMilestone(milestone))))),
      );
    },
  };
}
