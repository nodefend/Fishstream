import { addDays } from '../core/dates.js';
import { MAX_MENU_DAYS, MAX_PEOPLE, MEAL_SLOTS } from '../core/menu.js';
import { formatVnd } from '../core/money.js';
import { formatDate } from '../explain/templates.js';
import { dialogEl, el, setText } from './dom.js';
import { createMenuPreferences } from './menu-preferences.js';

const MEAL_LABELS = { breakfast: 'Sáng', lunch: 'Trưa', dinner: 'Tối' };
/** Số nguyên có dấu chấm phân nhóm nghìn, như số tiền. */
const formatQuantity = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, '.');

function showResult(result) {
  if (result.status === 'over_budget') return `Thiếu ${formatVnd(result.shortage)} để xếp các bữa trong kỳ.`;
  if (result.status === 'invalid_budget') return 'Nhập ngân sách lớn hơn 0 bằng VND.';
  if (result.status === 'invalid_people') return `Nhập số người nguyên từ 1 đến ${MAX_PEOPLE}.`;
  if (result.status === 'unknown_terms') return 'Bỏ các lựa chọn được đánh dấu ngoài danh mục hiện tại rồi thử lại.';
  if (result.status === 'invalid_menu') return 'Kiểm tra ngày bắt đầu, số ngày và chọn ít nhất một bữa.';
  if (result.status === 'no_dish') return 'Danh mục chưa có món phù hợp cho các bữa đã chọn.';
  if (result.status === 'stale_proposal') return 'Kế hoạch đã thay đổi. Hãy xem đề xuất mới.';
  if (result.status === 'draft_in_progress') return 'Hãy đóng bản nháp đang mở rồi thử lại.';
  if (result.status === 'meal_not_found') return 'Không còn bữa này trong thực đơn. Hãy tải lại.';
  return 'Chưa thể cập nhật thực đơn.';
}

export function createMenuPage({ getCatalog, onCreate, onFoodEntry, onPreview, onSwap = () => {} }) {
  const budget = el('input', { id: 'menu-budget', inputmode: 'numeric', value: '3.000.000', 'aria-describedby': 'menu-budget-hint' });
  const start = el('input', { id: 'menu-start', type: 'date' });
  const days = el('input', { id: 'menu-days', type: 'number', min: 1, max: MAX_MENU_DAYS, value: 30 });
  const people = el('input', {
    id: 'menu-people', type: 'number', min: 1, max: MAX_PEOPLE, value: 1, 'aria-describedby': 'menu-error',
  });
  const preferences = createMenuPreferences();
  const catalogInput = () => ({ budgetText: budget.value, days: days.valueAsNumber, people: people.valueAsNumber });
  const slots = MEAL_SLOTS.map((slot) => el('input', {
    type: 'checkbox', value: slot, checked: slot !== 'breakfast',
  }));
  const message = el('p', { id: 'menu-error', role: 'status', class: 'error', 'data-part': 'menu-error' });
  const form = el('form', {
    class: 'card stack', novalidate: true,
    oninput({ target }) {
      if (target === people && people.hasAttribute('aria-invalid')) {
        people.removeAttribute('aria-invalid');
        setText(message, '');
      }
      if (target === budget || target === days || target === people) preferences.render(getCatalog(catalogInput()));
    },
    onsubmit(event) {
      event.preventDefault();
      const result = onCreate({
        ...catalogInput(), ...preferences.values(), startDate: start.value,
        slots: slots.filter(({ checked }) => checked).map(({ value }) => value),
      });
      if (result.status === 'committed') replan.focus();
      else if (result.status !== 'conflict') setText(message, showResult(result));
      if (result.status === 'invalid_people') {
        people.setAttribute('aria-invalid', 'true');
        people.focus();
      } else people.removeAttribute('aria-invalid');
    },
  },
  el('h2', {}, 'Lập thực đơn cá nhân'),
  el('div', {}, el('label', { for: budget.id }, 'Tổng ngân sách ăn uống (đ)'), budget,
    el('p', { id: 'menu-budget-hint', class: 'muted' }, 'Tổng số tiền cho cả kỳ và tất cả người ăn.')),
  el('div', {}, el('label', { for: start.id }, 'Ngày bắt đầu'), start),
  el('div', {}, el('label', { for: days.id }, 'Số ngày'), days),
  el('div', {}, el('label', { for: people.id }, 'Số người ăn'), people),
  el('fieldset', {}, el('legend', {}, 'Bữa mỗi ngày'), ...slots.map((input) => (
    el('label', { class: 'menu-slot' }, input, MEAL_LABELS[input.value])
  ))),
  preferences.node,
  el('div', {}, el('button', { type: 'submit', class: 'button primary', 'data-action': 'menu-create' }, 'Lưu thực đơn')));
  preferences.render(getCatalog(catalogInput()));

  const period = el('p', { class: 'muted' });
  const savedPreferences = el('dl', { class: 'steps', 'data-part': 'menu-preferences' });
  const metrics = ['budget', 'spent', 'remaining', 'planned'].map((key) => el('dd', { 'data-menu-total': key }));
  const replan = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'menu-replan',
    onclick() {
      const result = onPreview();
      setText(message, result.status === 'proposed' ? '' : showResult(result));
    },
  }, 'Xem đề xuất xếp lại');
  const list = el('ul', { class: 'items menu-meals', 'data-part': 'menu-meals' });
  const ingredientSummary = el('p', { 'data-part': 'ingredient-summary' });
  const ingredientEmpty = el('p', { class: 'muted', 'data-part': 'ingredient-empty' });
  const ingredientList = el('ul', { class: 'items', 'data-part': 'ingredient-list' });
  const missingList = el('ul', { 'data-part': 'ingredient-missing-list' });
  const missingBlock = el('div', { 'data-part': 'ingredient-missing' },
    el('h3', {}, 'Món chưa có định lượng'),
    el('p', { class: 'muted' }, 'Các món này chưa được cộng vào tổng ở trên.'),
    missingList);
  const ingredientCard = el('section', { class: 'card stack', 'data-part': 'ingredients', 'aria-label': 'Nguyên liệu ước tính' },
    el('h2', {}, 'Nguyên liệu ước tính'),
    el('p', { class: 'muted' }, 'Số liệu ước tính cho demo, theo định lượng mẫu một khẩu phần nhân số người. '
      + 'Chỉ tính bữa tự nấu chưa thực hiện, chưa trừ nguyên liệu đã có sẵn và chưa phải danh sách mua.'),
    ingredientSummary, ingredientEmpty, ingredientList, missingBlock);

  function renderIngredients(estimate) {
    const { people, cookedMeals, countedMeals, outsideMeals, items, missing } = estimate;
    setText(ingredientSummary, `${cookedMeals} bữa tự nấu chưa thực hiện · ${people} người · cộng được ${countedMeals} bữa.`
      + (outsideMeals > 0 ? ` ${outsideMeals} bữa mua ngoài không tính nguyên liệu.` : ''));
    ingredientEmpty.hidden = items.length > 0;
    setText(ingredientEmpty, cookedMeals === 0 ? 'Không còn bữa tự nấu nào chưa thực hiện.'
      : 'Chưa có món nào trong các bữa này khai báo định lượng.');
    ingredientList.hidden = items.length === 0;
    ingredientList.replaceChildren(...items.map(({ name, unit, amount, meals }) => el('li', { 'data-ingredient': name },
      el('span', { class: 'entry-name' }, name),
      el('span', { class: 'item-amount' }, `${formatQuantity(amount)} ${unit}`),
      el('span', { class: 'muted' }, `${meals} bữa`))));
    missingBlock.hidden = missing.length === 0;
    missingList.replaceChildren(...missing.map(({ name, meals }) => el('li', {}, `${name} · ${meals} bữa`)));
  }

  const content = el('div', { class: 'stack' },
    el('section', { class: 'card' }, period,
      el('dl', { class: 'steps' },
        el('dt', {}, 'Ngân sách'), metrics[0],
        el('dt', {}, 'Đã chi trong kỳ'), metrics[1],
        el('dt', {}, 'Còn lại cho các bữa chưa thực hiện'), metrics[2],
        el('dt', {}, 'Dự kiến cho các bữa chưa thực hiện'), metrics[3]),
      savedPreferences, replan),
    ingredientCard,
    el('section', { class: 'card' }, el('h2', {}, 'Các bữa trong kỳ'), list));
  const node = el('section', { class: 'tool-page' },
    el('h1', { tabindex: '-1' }, 'Thực đơn'), form, message, content);
  let displayedMenu;

  return {
    node,
    focusReplan() { replan.focus(); },
    showError(result) { setText(message, showResult(result)); },
    render({ menu, plan, ingredients }) {
      if (!start.value) start.value = `${plan.asOf.slice(0, 7)}-01`;
      form.hidden = menu !== null;
      content.hidden = menu === null;
      if (!menu) {
        displayedMenu = undefined;
        return;
      }
      const signature = JSON.stringify([menu, ingredients]);
      if (signature === displayedMenu) return;
      displayedMenu = signature;
      setText(message, '');
      renderIngredients(ingredients);
      setText(period, `${formatDate(menu.startDate)} – ${formatDate(addDays(menu.startDate, menu.days - 1))} · ${menu.people} người`);
      const dishes = getCatalog({ budgetText: String(menu.budget), days: menu.days, people: menu.people });
      const names = new Map(dishes.map(({ id, name }) => [id, name]));
      const dishNames = (ids = []) => ids.map((id) => names.get(id) ?? id);
      const choices = [
        ['Món thích', dishNames(menu.likes?.dishes)],
        ['Món cần tránh', dishNames(menu.avoid?.dishes)],
        ['Nguyên liệu cần tránh', menu.avoid?.ingredients ?? []],
      ];
      savedPreferences.replaceChildren(...choices.flatMap(([label, values]) => (
        values.length ? [el('dt', {}, label), el('dd', {}, values.join(', '))] : []
      )));
      savedPreferences.hidden = savedPreferences.childElementCount === 0;
      for (const value of metrics) setText(value, formatVnd(menu.summary[value.dataset.menuTotal]));
      list.replaceChildren(...menu.meals.map((meal) => el('li', { 'data-meal-id': meal.id },
        el('span', { class: 'entry-name' }, `${formatDate(meal.date)} · ${MEAL_LABELS[meal.slot]} · ${meal.name}`),
        el('span', { class: 'item-amount' }, formatVnd(meal.actualCost ?? meal.cost)),
        // Chỉ bữa chưa thực hiện mới có Đổi món và Ghi bữa đã ăn.
        meal.status === 'planned'
          ? el('div', { class: 'item-actions' },
            el('button', {
              type: 'button', class: 'button small', 'data-action': 'meal-swap', 'data-meal-swap': meal.id,
              'aria-label': `Đổi món: ${meal.name}, ${MEAL_LABELS[meal.slot]}, ${formatDate(meal.date)}`,
              onclick: (event) => { if (event.detail <= 1) onSwap(meal.id); },
            }, 'Đổi món'),
            el('button', {
              type: 'button', class: 'button small', 'data-action': 'meal-eaten',
              'aria-label': `Ghi bữa đã ăn: ${meal.name}, ${MEAL_LABELS[meal.slot]}, ${formatDate(meal.date)}`,
              onclick: () => onFoodEntry(meal.id),
            }, 'Ghi bữa đã ăn'))
          : el('span', { class: 'muted' }, meal.status === 'eaten' ? 'Đã ăn' : 'Đã bỏ'),
      )));
    },
    focusSwap(mealId) {
      const button = [...list.querySelectorAll('[data-meal-swap]')].find((b) => b.dataset.mealSwap === mealId);
      (button ?? replan).focus();
    },
  };
}

export function createMenuPreview({ onApply, onClose }) {
  const summary = el('div', { 'data-part': 'menu-preview-summary' });
  const changes = el('ul', { class: 'items', 'data-part': 'menu-preview-changes' });
  const cancel = el('button', {
    type: 'button', class: 'button', 'data-action': 'menu-cancel', onclick: () => node.close(),
  }, 'Hủy');
  const apply = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'menu-apply',
    onclick(event) {
      if (!node.isConnected || !node.open || apply.hidden || event.detail > 1) return;
      node.close();
      onApply();
    },
  }, 'Áp dụng');
  const title = el('h2', { id: 'menu-preview-title' }, 'Đề xuất xếp lại thực đơn');
  const node = dialogEl({ class: 'panel', 'aria-labelledby': 'menu-preview-title', onclose: onClose },
    el('header', { class: 'panel-head' }, title),
    summary, changes,
    el('div', { class: 'actions' }, cancel, apply));

  /** Lý do không có phương án đổi riêng một bữa. */
  function describeSwap({ status, shortage, others }) {
    if (status === 'needs_other_changes') {
      return `Không có phương án đổi riêng bữa này trong ngân sách còn lại: muốn đổi, Fishstream phải đổi thêm ${others} bữa khác. `
        + 'Giữ món hiện tại, hoặc dùng Xem đề xuất xếp lại để xếp lại các bữa chưa thực hiện.';
    }
    if (status === 'over_budget') {
      return `Không có món thay thế vừa ngân sách: phương án rẻ nhất cho các bữa chưa thực hiện vẫn thiếu ${formatVnd(shortage)}.`;
    }
    if (status === 'no_dish') return 'Danh mục chưa có món khác phù hợp với bữa này và các món cần tránh.';
    if (status === 'unknown_terms') return 'Hãy kiểm tra lại sở thích hoặc món cần tránh trong Thực đơn.';
    if (status === 'meal_locked') return 'Bữa này đã ăn hoặc đã bỏ nên không đổi món được.';
    return 'Chưa thể đổi món cho bữa này.';
  }

  function show(rows, scoped = false) {
    changes.classList.remove('menu-plan-preview');
    changes.removeAttribute('tabindex');
    changes.removeAttribute('aria-label');
    apply.hidden = scoped && rows.length === 0;
    setText(cancel, apply.hidden ? 'Đóng' : 'Hủy');
    changes.replaceChildren(...rows.map(({ date, slot, before, after, difference }) => {
      const when = el('span', { class: 'muted' }, `${formatDate(date)} · ${MEAL_LABELS[slot]}`);
      const names = el('span', { class: 'entry-name' }, `${before.name} → ${after.name}`);
      const prices = scoped ? [el('div', {},
        when, el('div', {}, names), el('div', {}, `${formatVnd(before.cost)} → ${formatVnd(after.cost)}`))]
        : [when, names];
      return el('li', {}, ...prices, el('span', { class: 'item-amount' }, formatVnd(difference)));
    }));
    if (!node.open) node.showModal();
  }

  function budgetCard(label, budget) {
    return el('section', { class: 'card' }, el('h3', {}, label),
      el('dl', { class: 'steps' }, ...[
        ['Hạn mức', budget.limit],
        ['Đã chi', budget.spent],
        ['Dự kiến giữ chỗ', budget.reserved],
        ...(budget.committed ? [['Cam kết chưa trả', budget.committed]] : []),
        ['Tối đa để đổi món', Math.max(0, budget.cap)],
      ].flatMap(([title, value]) => [el('dt', {}, title), el('dd', {}, formatVnd(value))])));
  }

  function averageNote(averages) {
    if (!averages) {
      return el('p', { class: 'muted' }, 'Cần biết số người và các bữa hạn mức bao phủ để tính bình quân. Hãy lập Thực đơn trước.');
    }
    const { trial, menu, slots } = averages;
    const low = trial.low || menu.low;
    return el('section', { class: 'card', 'data-part': 'trial7-average' },
      el('h3', {}, 'Bình quân cả kỳ'),
      el('p', { class: 'muted' }, `Giả định cả hai kỳ dành cho ${menu.people} người và các bữa ${slots.map((slot) => MEAL_LABELS[slot].toLowerCase()).join(', ')} theo Thực đơn.`),
      el('p', {}, `Kỳ thử ${trial.days} ngày · ${formatVnd(trial.perPersonDay)}/người/ngày`),
      el('p', {}, `Kỳ Thực đơn ${menu.days} ngày · ${formatVnd(menu.perPersonDay)}/người/ngày`),
      ...(low ? [
        el('p', { class: 'note', 'data-part': 'trial7-low-budget' },
          `${trial.low && menu.low ? 'Cả hai kỳ' : trial.low ? 'Kỳ thử' : 'Kỳ Thực đơn'} bình quân dưới 10.000 đ mỗi người mỗi ngày. Nếu bạn tự chi cho tất cả các bữa, mức này có thể khó trang trải đủ bữa theo giá ước tính của Fishstream. Bạn có thực phẩm sẵn hoặc bữa ăn được hỗ trợ không?`),
        el('p', { class: 'muted' }, 'Phép tính hiện chưa trừ những bữa được hỗ trợ hoặc thực phẩm có sẵn.'),
      ] : []));
  }

  function describeTrial7({ status, details, shortage }) {
    const { trial, menu } = details;
    if (status === 'trial_over_limit') {
      return `Đã vượt hạn mức 7 ngày ${formatVnd(details.overLimit)}. Đổi món chỉ thay đổi chi phí dự kiến của các bữa sau, không giảm số đã chi.`;
    }
    if (status === 'no_menu') return 'Hãy lập Thực đơn để có bữa có thể điều chỉnh.';
    if (status === 'no_eligible_meals') return 'Không có bữa chưa thực hiện sau hôm nay trong phần giao giữa hai kỳ.';
    if (status === 'already_fits') return 'Các bữa đang dự kiến đã vừa cả hai hạn mức.';
    const binding = trial.cap === menu.cap ? 'cả hai kỳ' : trial.cap < menu.cap ? 'kỳ thử 7 ngày' : 'kỳ Thực đơn';
    if (status === 'reserved_over_limit') {
      return `Thực chi và phần giữ chỗ của ${binding} đã vượt hạn mức ${formatVnd(-details.cap)}.`;
    }
    if (status === 'over_budget') return `Phương án món rẻ nhất vẫn cần thêm ${formatVnd(shortage)} theo trần của ${binding}.`;
    if (status === 'no_dish') return 'Danh mục chưa có món phù hợp cho tất cả các bữa trong phạm vi đổi.';
    if (status === 'unknown_terms') return 'Hãy kiểm tra lại sở thích hoặc món cần tránh trong Thực đơn.';
    return `Đổi các bữa dưới đây để vừa hạn mức của ${binding}.`;
  }

  return {
    node,
    openPlan(result) {
      setText(title, 'Xem trước thực đơn');
      const { menu, summary: totals, replacesMenu } = result;
      apply.hidden = !menu;
      changes.classList.toggle('menu-plan-preview', Boolean(menu));
      if (menu) {
        changes.setAttribute('tabindex', '0');
        changes.setAttribute('aria-label', 'Các bữa trong phương án');
      } else {
        changes.removeAttribute('tabindex');
        changes.removeAttribute('aria-label');
      }
      setText(cancel, menu ? 'Hủy' : 'Đóng');
      if (menu) {
        summary.replaceChildren(el('div', { class: 'stack', 'data-part': 'chat-menu-plan' },
          el('p', {}, `Từ ${formatDate(menu.startDate)} đến ${formatDate(addDays(menu.startDate, menu.days - 1))} · ${menu.days} ngày · ${menu.people} người`),
          el('p', {}, `Các buổi: ${menu.slots.map((slot) => MEAL_LABELS[slot]).join(', ')} · ${menu.meals.length} bữa`),
          el('p', {}, `Tổng dự kiến ${formatVnd(totals.total)} · Ngân sách ${formatVnd(totals.budget)} cho cả kỳ và tất cả người ăn`),
          ...(totals.spent ? [el('p', {}, `Đã chi ${formatVnd(totals.spent)} · Các bữa dự kiến ${formatVnd(totals.planned)}`)] : []),
          ...(replacesMenu ? [el('p', { class: 'note', 'data-part': 'chat-menu-replacement' },
            'Áp dụng sẽ thay toàn bộ thực đơn đang lưu bằng phương án này.')] : [])));
        changes.replaceChildren(...menu.meals.map((meal) => el('li', { 'data-preview-meal': meal.id },
          el('div', {}, el('span', { class: 'muted' }, `${formatDate(meal.date)} · ${MEAL_LABELS[meal.slot]}`),
            el('div', { class: 'entry-name' }, meal.name)),
          el('span', { class: 'item-amount' }, formatVnd(meal.cost)))));
      } else {
        const reason = result.status === 'replacement_locked'
          ? 'Thực đơn đang lưu có bữa đã ăn hoặc đã bỏ. Để giữ thông tin các bữa này, hãy dùng Xem đề xuất xếp lại trong Thực đơn cho phần chưa thực hiện.'
          : showResult(result);
        summary.replaceChildren(el('p', { class: 'strong', 'data-part': 'chat-menu-plan-reason' }, reason));
        changes.replaceChildren();
      }
      if (!node.open) node.showModal();
    },
    /** Đổi món cho một bữa: chỉ đọc số do store trả về. Không có phương án thì ẩn Áp dụng. */
    openSwap(result) {
      setText(title, 'Đổi món cho một bữa');
      const { meal, proposal } = result;
      const when = `${formatDate(meal.date)} · ${MEAL_LABELS[meal.slot]}`;
      const change = proposal?.changes[0];
      summary.replaceChildren(el('div', { class: 'stack' },
        el('p', { 'data-part': 'swap-meal' }, `Bữa: ${when}`),
        ...(change ? [
          el('p', { 'data-part': 'swap-before' }, `Món cũ: ${change.before.name} · ${formatVnd(change.before.cost)}`),
          el('p', { 'data-part': 'swap-after' }, `Món thay thế: ${change.after.name} · ${formatVnd(change.after.cost)}`),
          el('p', { 'data-part': 'swap-difference' }, `Chênh lệch: ${change.difference > 0 ? '+' : ''}${formatVnd(change.difference)}`),
          el('p', { 'data-part': 'swap-total' }, `Tổng dự kiến cả kỳ: ${formatVnd(proposal.totalBefore)} → ${formatVnd(proposal.totalAfter)}`
            + ` · ngân sách ${formatVnd(proposal.spent + proposal.committed + proposal.remaining)}`),
          el('p', { class: 'muted' }, 'Chỉ đổi bữa này. Các bữa khác, Lịch sử và số dư giữ nguyên.'),
        ] : [el('p', { class: 'strong', 'data-part': 'swap-reason' }, describeSwap(result))])));
      show(change ? [change] : [], true);
    },
    open(proposal) {
      setText(title, 'Đề xuất xếp lại thực đơn');
      summary.replaceChildren(
        el('p', {}, `Đã chi ${formatVnd(proposal.spent)} · Còn lại ${formatVnd(proposal.remaining)}`),
        el('p', {}, `Chi phí các bữa chưa thực hiện: ${formatVnd(proposal.plannedBefore)} → ${formatVnd(proposal.plannedAfter)}`),
        el('p', {}, `Tổng ước tính cả kỳ: ${formatVnd(proposal.totalAfter)}`),
        el('p', {}, proposal.changes.length ? 'Giữ nguyên các bữa đã thực hiện.' : 'Các bữa hiện tại đã phù hợp với số tiền còn lại.'),
      );
      show(proposal.changes);
    },
    openTrial7(result) {
      setText(title, 'Đề xuất xếp lại thực đơn');
      const { details, proposal } = result;
      const reason = describeTrial7(result);
      summary.replaceChildren(el('div', { class: 'stack' },
        ...(details.range ? [el('p', {}, `Phạm vi đổi món: ${formatDate(details.range.from)} – ${formatDate(details.range.to)}`)] : []),
        el('div', { class: 'pair' }, budgetCard('Kỳ thử 7 ngày', details.trial),
          ...(details.menu ? [budgetCard('Kỳ Thực đơn', details.menu)] : [])),
        el('p', { class: 'strong', 'data-part': 'trial7-replan-reason' }, reason),
        ...(proposal ? [
          el('p', {}, `Trần áp dụng: ${formatVnd(details.cap)} · Các bữa trong phạm vi: ${formatVnd(details.before)} → ${formatVnd(details.after)}`),
          el('p', {}, `Tổng dự kiến cả kỳ Thực đơn: ${formatVnd(proposal.totalBefore)} → ${formatVnd(proposal.totalAfter)}`),
        ] : []),
        averageNote(details.averages)));
      show(proposal?.changes ?? [], true);
    },
  };
}
