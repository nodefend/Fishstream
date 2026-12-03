import { formatVnd } from '../core/money.js';
import { describeBudget, describeDue, formatDate, formatPerDay } from '../explain/templates.js';
import { el, setText } from './dom.js';
import { recurringEvidence } from './recurring-evidence.js';

export function createOverview({ sampleItemIds, onTry, onPay, onEdit, onRemove, onGoal, onRecurringResponse }) {
  const period = el('p', { class: 'muted' });
  const balance = el('dd', { 'data-part': 'balance' });
  const expected = el('dd', { 'data-part': 'expected' });
  const reserve = el('dd', { 'data-part': 'reserve' });
  const items = el('ul', { class: 'items', 'data-part': 'items' });
  const paidItems = el('ul', { class: 'items', 'data-part': 'paid-items' });
  const paidGroup = el('div', {}, el('h3', {}, 'Đã thanh toán'), paidItems);
  const uncounted = el('ul', { class: 'items', 'data-part': 'recurring-uncounted' });
  const uncountedGroup = el('div', {}, el('h3', {}, 'Khoản lặp ngoài tổng dự kiến'), uncounted);
  const tryButton = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'try', onclick: onTry,
  }, 'Thử khoản chi');
  const goalButton = el('button', {
    type: 'button', class: 'button', 'data-action': 'overview-goal', onclick: onGoal,
  });
  const perDay = el('p', { class: 'per-day', 'data-part': 'per-day' });
  const headline = el('p', { class: 'headline', 'data-part': 'headline' });
  const detail = el('p', { 'data-part': 'detail' });
  const steps = el('dl', { class: 'steps' });
  const result = el('section', { class: 'card result', 'aria-label': 'Mức có thể chi thêm' },
    el('p', { class: 'caption' }, 'Có thể chi thêm khoảng'),
    perDay, headline, detail,
    el('details', {}, el('summary', { class: 'button' }, 'Xem cách tính'), steps));

  const summaryCard = (label, value, icon) => el('div', { class: `card overview-stat overview-stat-${icon}` },
    el('dt', {}, label), value,
    el('img', {
      class: 'stat-icon', src: new URL(`../assets/clay/${icon}.webp`, import.meta.url).href,
      alt: '', width: 96, height: 96,
    }));

  const node = el('section', { class: 'page overview' },
    el('header', { class: 'page-heading' }, el('h1', {}, 'Kế hoạch tháng'), period),
    el('dl', { class: 'summary' },
      summaryCard('Số dư thực tế', balance, 'wallet'),
      summaryCard('Dự kiến trong kỳ', expected, 'calendar-coin'),
      summaryCard('Dự phòng muốn giữ', reserve, 'shield')),
    el('div', { class: 'columns' },
      el('section', { class: 'card overview-expenses', 'aria-label': 'Khoản sắp chi' },
        el('h2', {}, 'Khoản sắp chi'),
        el('div', { class: 'actions' }, tryButton, goalButton), items, uncountedGroup, paidGroup),
      result));

  function paidRow({ id, name, amount }, recurring) {
    return el('li', { 'data-item': id },
      el('span', { class: 'item-name' }, name),
      el('span', { class: 'item-amount' }, formatVnd(amount)),
      el('span', { class: 'muted item-note' }, 'Đã thanh toán'),
      ...(recurring ? [recurringEvidence(recurring)] : []));
  }

  function paymentButtons(item, remaining) {
    const amount = formatVnd(remaining);
    return item.status === 'confirmed' && remaining > 0 ? [el('button', {
      type: 'button', class: 'button small', 'data-pay': item.id,
      'aria-label': `Ghi nhận thanh toán ${item.name}, còn phải trả ${amount}`,
      // Cú bấm nối tiếp sau khi xác nhận không được mở thêm một lần thanh toán.
      onclick: (event) => { if (event.detail <= 1) onPay(item.id); },
    }, 'Ghi nhận thanh toán')] : [];
  }

  function recurringRow(recurring, item, payment) {
    const { id, name, status, dueDate, canDismiss, inPlan } = recurring;
    const amount = status === 'dismissed' ? item.amount : payment?.remaining ?? recurring.amount;
    const date = formatDate(dueDate);
    const labels = { pending: inPlan ? 'Đề xuất lặp' : 'Cần xác nhận', confirmed: 'Đã xác nhận', dismissed: 'Đã bỏ' };
    const action = (key, label) => el('button', {
      type: 'button', class: 'button small', 'data-recurring-action': key,
      'aria-label': `${label} ${name}, ngày ${date}`,
      onclick: () => onRecurringResponse(id, key),
    }, label);
    const actions = status === 'dismissed' ? [action('restore', 'Khôi phục')] : [
      ...(status === 'pending' ? [action('confirm', 'Xác nhận')] : paymentButtons(item, amount)),
      ...(canDismiss ? [action('dismiss', 'Bỏ đề xuất')] : []),
    ];
    return el('li', { 'data-item': id },
      el('span', { class: 'item-name' }, name),
      el('span', { class: 'item-amount' }, formatVnd(amount)),
      el('span', { class: 'muted item-note' }, `${labels[status]} · Đến hạn ${date}`),
      el('div', { class: 'item-actions' }, ...actions), recurringEvidence(recurring));
  }

  /** Số tiền của dòng là phần còn phải trả, để cộng các dòng ra đúng dự kiến. */
  function itemRow(item, { paid, remaining }, asOf, recurring) {
    if (recurring && !recurring.declared) return recurringRow(recurring, item, { remaining });
    const isSample = sampleItemIds.includes(item.id);
    const amount = formatVnd(remaining);
    const note = describeDue({ isSample, overdue: item.dueDate < asOf, paid, amount: item.amount });
    const payButton = paymentButtons(item, remaining);
    return el('li', { 'data-item': item.id },
      el('span', { class: 'item-name' }, item.name),
      el('span', { class: 'item-amount' }, amount),
      el('span', { class: 'muted item-note' }, note),
      // Tiền trọ, tiền ăn của hồ sơ chỉ ghi nhận thanh toán; không sửa, không xóa.
      ...(isSample ? (payButton.length ? [el('div', { class: 'item-actions' }, ...payButton)] : [])
        : [el('div', { class: 'item-actions' },
        ...payButton,
        // Khoản đã có giao dịch thì không sửa, không xóa được.
        ...(paid > 0 ? [] : [el('button', {
          type: 'button', class: 'button small', 'data-edit': item.id,
          'aria-label': `Sửa ${item.name}, hiện là ${amount}`,
          onclick: () => onEdit(item.id),
        }, 'Sửa'),
        el('button', {
          type: 'button', class: 'button small button-delete', 'data-remove': item.id,
          'aria-label': `Xóa ${item.name}, ${amount}`,
          onclick: () => onRemove(item),
        }, 'Xóa')]))]),
      ...(recurring ? [recurringEvidence(recurring)] : []));
  }

  const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

  return {
    node,
    /** Danh sách được vẽ lại nên tiêu điểm phải đặt theo mã khoản. */
    focus(itemId) {
      const edit = [...items.querySelectorAll('[data-edit]')].find((b) => b.dataset.edit === itemId);
      (edit ?? tryButton).focus();
    },
    focusRemove(itemId) {
      [...items.querySelectorAll('[data-remove]')].find((b) => b.dataset.remove === itemId)?.focus();
    },
    focusPay(itemId) {
      [...items.querySelectorAll('[data-pay]')].find((b) => b.dataset.pay === itemId)?.focus();
    },
    focusRecurring(itemId) {
      [...node.querySelectorAll('[data-recurring-evidence]')].find((summary) => summary.dataset.recurringEvidence === itemId)?.focus();
    },
    render(state) {
      const { plan, budget, recurring } = state;
      const recurringById = new Map(recurring.map((proposal) => [proposal.id, proposal]));
      setText(period, `Dữ liệu minh họa · Còn ${budget.days} ngày trong kỳ`);
      setText(goalButton, state.goal ? 'Xem mục tiêu' : 'Tạo mục tiêu');
      setText(balance, formatVnd(budget.balance));
      setText(expected, formatVnd(budget.expected));
      setText(reserve, formatVnd(budget.reserve));
      items.replaceChildren(...plan.plannedItems
        .filter(({ status }) => status !== 'dismissed' && status !== 'paid')
        .map((item) => itemRow(item, state.payments[item.id], plan.asOf, recurringById.get(item.id))));
      const uncountedProposals = recurring.filter(({ inPlan, status, declared }) => !declared && (!inPlan || status === 'dismissed'));
      uncountedGroup.hidden = uncountedProposals.length === 0;
      uncounted.replaceChildren(...uncountedProposals.map((proposal) => recurringRow(proposal,
        plan.plannedItems.find(({ id }) => id === proposal.id))));
      const paid = plan.plannedItems.filter(({ status }) => status === 'paid');
      paidGroup.hidden = paid.length === 0;
      paidItems.replaceChildren(...paid.map((item) => paidRow(item, recurringById.get(item.id))));

      const text = describeBudget(budget);
      result.dataset.status = budget.status;
      setText(perDay, formatPerDay(budget.perDay));
      setText(headline, text.headline);
      setText(detail, text.detail);
      steps.replaceChildren(
        ...row('Số dư thực tế', formatVnd(budget.balance)),
        ...row('Trừ dự kiến trong kỳ', formatVnd(budget.expected)),
        ...row('Còn trước dự phòng', formatVnd(budget.beforeReserve)),
        ...row('Trừ dự phòng muốn giữ', formatVnd(budget.reserve)),
        ...row('Có thể chia cho chi thêm', formatVnd(budget.available)),
        ...row('Số ngày, tính cả hôm nay', String(budget.days)),
        ...row('Mức mỗi ngày, làm tròn xuống, thấp nhất 0 đ', formatPerDay(budget.perDay)),
      );
    },
  };
}
