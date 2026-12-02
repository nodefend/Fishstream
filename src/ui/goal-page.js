import { formatVnd } from '../core/money.js';
import {
  CONTRIBUTION_NOTE, describeAdjustment, describeCurrentPeriod, describeOption, describeProgressMilestone,
  describeReach, optionTitle,
} from '../explain/goal-templates.js';
import { formatDate } from '../explain/templates.js';
import { el, setText } from './dom.js';

/** Trang Mục tiêu: lộ trình đã chốt và tiến độ thực tế, hoặc lời mời tạo mục tiêu. */
export function createGoalPage({ onStart, onContribute, onEditContribution = () => {}, onRemoveContribution = () => {} }) {
  const body = el('div', { class: 'stack', 'data-part': 'goal' });
  const start = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'goal', onclick: onStart,
  });
  const contribute = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'contribute', onclick: () => onContribute(),
  }, 'Ghi nhận tiền đã dành');
  const node = el('section', { class: 'page' }, el('h1', {}, 'Mục tiêu'), body, el('div', {}, start));
  const row = (label, value, part) => [el('dt', {}, label), el('dd', { 'data-part': part }, value)];

  return {
    node,
    focus() { start.focus(); },
    focusContribute() { (contribute.isConnected && !contribute.hidden ? contribute : start).focus(); },
    /** Danh sách được vẽ lại nên tiêu điểm đặt theo mã lần ghi; lần ghi đã xóa thì về nút ghi nhận. */
    focusContribution(contributionId) {
      const target = [...body.querySelectorAll('[data-contribution-edit]')]
        .find((button) => button.dataset.contributionEdit === contributionId);
      if (target) target.focus();
      else (contribute.isConnected && !contribute.hidden ? contribute : start).focus();
    },
    render({ plan, goal }) {
      setText(start, goal ? 'Thử lộ trình khác' : 'Tạo mục tiêu');
      start.classList.toggle('primary', !goal);
      if (!goal) {
        body.replaceChildren(el('p', {}, 'Chưa có lộ trình. Tạo mục tiêu để so sánh các cách dành tiền và thời điểm đủ tiền.'));
        return;
      }
      const { result, selected, progress } = goal;
      const text = describeOption(selected, result);
      contribute.hidden = progress.remaining === 0;
      body.replaceChildren(
        el('section', { class: 'card stack', 'aria-label': 'Tiến độ thực tế' },
          el('h2', { 'data-part': 'goal-name' }, plan.goal.name),
          el('p', { class: 'muted' }, 'Dữ liệu minh họa'),
          el('dl', { class: 'steps' },
            ...row('Số tiền cần', formatVnd(progress.target), 'goal-target'),
            ...row('Đã dành thực tế', formatVnd(progress.saved), 'goal-saved'),
            ...row('Trong đó: đã có khi lập lộ trình', formatVnd(progress.initial), 'goal-initial'),
            ...row('Trong đó: đã ghi nhận thêm', formatVnd(progress.contributed), 'goal-contributed'),
            ...row('Còn thiếu', formatVnd(progress.remaining), 'goal-remaining')),
          el('p', { class: 'strong', 'data-part': 'goal-reach' }, describeReach(progress)),
          el('p', { 'data-part': 'goal-current' }, describeCurrentPeriod(progress)),
          el('div', {}, contribute),
          el('p', { class: 'muted' }, 'Ghi nhận khoản bạn đã để riêng cho mục tiêu. Fishstream không chuyển tiền; '
            + 'tiền đã để riêng nằm ngoài số dư khả dụng nên số dư không đổi.')),
        el('section', { class: 'card stack', 'aria-label': 'Mốc dự kiến' },
          el('h2', {}, 'Mốc dự kiến'),
          el('ul', { 'data-part': 'goal-milestones' },
            ...progress.milestones.map((milestone) => el('li', {}, describeProgressMilestone(milestone)))),
          el('p', { class: 'muted' }, 'Tháng đã ghi nhận dùng số thực góp. Các tháng khác dùng mức dự kiến của '
            + 'phương án, trừ khoản mua thêm đến hạn trong tháng đó.')),
        ...(progress.contributions.length ? [el('section', { class: 'card stack', 'aria-label': 'Các lần ghi nhận' },
          el('h2', {}, 'Các lần ghi nhận'),
          el('ul', { class: 'items', 'data-part': 'goal-contributions' },
            ...progress.contributions.toReversed().map(({ id, amount, date, period }) => el('li', { 'data-contribution': id },
              el('span', { class: 'entry-name' }, `Tháng ${period}`),
              el('span', { class: 'item-amount' }, formatVnd(amount)),
              el('span', { class: 'muted' }, `Đã để riêng · ${formatDate(date)}`),
              el('div', { class: 'item-actions' },
                el('button', {
                  type: 'button', class: 'button small', 'data-contribution-edit': id,
                  'aria-label': `Sửa lần ghi ${formatVnd(amount)} ngày ${formatDate(date)}`,
                  onclick: (event) => { if (event.detail <= 1) onEditContribution(id); },
                }, 'Sửa'),
                el('button', {
                  type: 'button', class: 'button small', 'data-contribution-remove': id,
                  'aria-label': `Xóa lần ghi ${formatVnd(amount)} ngày ${formatDate(date)}`,
                  onclick: (event) => { if (event.detail <= 1) onRemoveContribution(id); },
                }, 'Xóa'))))))] : []),
        el('section', { class: 'card stack', 'aria-label': 'Lộ trình đã chốt' },
          el('h2', {}, 'Lộ trình đã chốt'),
          el('p', { class: 'strong', 'data-part': 'goal-saving' }, `Dành ${text.saving}`),
          el('p', { 'data-part': 'goal-time' }, text.time),
          ...(text.gap ? [el('p', {}, text.gap)] : []),
          el('p', { class: 'muted' }, CONTRIBUTION_NOTE)),
        el('section', { class: 'card stack', 'aria-label': 'Khoản cần điều chỉnh' },
          el('h2', {}, optionTitle(selected)),
          ...(selected.adjustments.length === 0
            ? [el('p', {}, 'Không cần giảm khoản nào.')]
            : [el('ul', { 'data-part': 'goal-cuts' },
              ...selected.adjustments.map((item) => el('li', {}, describeAdjustment(item))))])),
      );
    },
  };
}
