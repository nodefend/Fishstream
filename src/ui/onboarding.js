import { formatVnd, parseVnd } from '../core/money.js';
import { SETTINGS_ERRORS } from '../explain/goal-templates.js';
import { formatDate } from '../explain/templates.js';
import { el, setText } from './dom.js';

const questions = [
  { title: 'Bạn muốn xem gì trước khi chi tiêu?', options: [
    ['daily', 'Mức có thể chi hôm nay'], ['plan', 'Các khoản sắp đến hạn'],
  ] },
  { title: 'Khi cân nhắc một khoản mua, bạn muốn bắt đầu thế nào?', options: [
    ['compare', 'So sánh các phương án'], ['estimate', 'Thử một mức giá'],
  ] },
  { title: 'Bạn muốn theo dõi điều gì thường xuyên hơn?', options: [
    ['spending', 'Chi tiêu thực tế'], ['saving', 'Tiến độ tiết kiệm'],
  ] },
  { title: 'Bạn muốn Fishstream giải thích theo cách nào?', options: [
    ['brief', 'Ngắn gọn, nêu kết quả chính'], ['detailed', 'Từng bước, có cách tính'],
  ] },
];

export function validOnboardingAnswers(answers) {
  return Array.isArray(answers) && (answers.length === 0 || (answers.length === questions.length
    && questions.every(({ options }, index) => options.some(([id]) => id === answers[index]))));
}

const profileStep = questions.length;
const balanceStep = profileStep + 1;

export function mountOnboarding(root, { profiles, initialAnswers, onChoose, onStudentDemo, onCancel }) {
  const answers = initialAnswers.slice();
  let step = answers.length;
  let selected = null;
  let selection = null;
  const progress = el('p', { class: 'muted', 'data-part': 'onboarding-progress' });
  const heading = el('h1', { tabindex: '-1', id: 'onboarding-title' });
  const content = el('div', { class: 'stack' });
  const back = el('button', {
    type: 'button', class: 'button', 'data-action': 'onboarding-back', onclick() { step -= 1; render(); },
  }, 'Quay lại');
  const cancel = onCancel && el('button', {
    type: 'button', class: 'button', 'data-action': 'onboarding-cancel', onclick: onCancel,
  }, 'Hủy');
  const student = el('button', {
    type: 'button', class: 'button', 'data-action': 'onboarding-student',
    onclick: () => onStudentDemo(answers.length === questions.length ? answers : []),
  }, 'Mở demo 4.000.000 đ');

  function renderQuestion() {
    const { title, options } = questions[step];
    setText(progress, `Làm quen · Câu ${step + 1}/${questions.length}`);
    setText(heading, title);
    content.replaceChildren(el('div', { class: 'onboarding-choices' }, ...options.map(([id, label]) => el('button', {
      type: 'button', class: 'button', 'data-answer': id, 'aria-pressed': String(answers[step] === id),
      onclick() { answers[step] = id; step += 1; render(); },
    }, label))));
  }

  function renderProfiles() {
    setText(progress, 'Làm quen · Chọn hồ sơ');
    setText(heading, 'Bạn muốn thử với hồ sơ nào?');
    content.replaceChildren(el('div', { class: 'onboarding-choices' }, ...profiles.map((profile) => el('button', {
      type: 'button', class: 'button', 'data-profile': profile.plan.profileId,
      onclick() { selected = profile; selection = onChoose(profile); step = balanceStep; render(); },
    }, el('strong', {}, profile.name), el('span', { class: 'muted' }, `Số dư mẫu ${formatVnd(profile.plan.balance)}`)))));
  }

  function renderBalance() {
    const { name, plan, referenceIncome } = selected;
    const { saved, balance, finish } = selection;
    setText(progress, `Hồ sơ ${name} · Dữ liệu mẫu`);
    setText(heading, saved ? 'Mở kế hoạch đang dùng' : 'Chọn số dư ban đầu');
    const error = el('p', { id: 'onboarding-balance-error', class: 'error', role: 'status' });
    function complete(nextBalance) { setText(error, finish(answers, nextBalance) ?? ''); }
    const info = el('p', { class: 'muted' }, `Kỳ mẫu ${formatDate(plan.asOf)} – ${formatDate(plan.periodEnd)}`
      + (referenceIncome ? ` · Thu nhập tham khảo ${formatVnd(referenceIncome)}/tháng` : ''));
    content.replaceChildren(info);
    if (saved) {
      content.append(el('p', {}, `Số dư trong kế hoạch của ${name}: ${formatVnd(balance)}.`), el('button', {
        type: 'button', class: 'button primary', 'data-action': 'onboarding-resume', onclick: () => complete(),
      }, 'Mở kế hoạch'), error);
      return;
    }
    const input = el('input', {
      id: 'onboarding-balance', type: 'text', inputmode: 'numeric', autocomplete: 'off',
      'aria-describedby': 'onboarding-balance-hint onboarding-balance-error',
      oninput() { input.removeAttribute('aria-invalid'); setText(error, ''); },
    });
    content.append(el('form', { class: 'stack', onsubmit: (event) => {
      event.preventDefault();
      const parsed = parseVnd(input.value);
      if (parsed.ok) complete(parsed.value);
      else {
        setText(error, SETTINGS_ERRORS[parsed.error]);
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    } }, el('div', {}, el('label', { for: input.id }, 'Số dư hiện có (đ)'), input,
      el('p', { id: 'onboarding-balance-hint', class: 'muted' }, 'Số dư tự nhập sẽ dùng cùng các khoản chi mẫu của hồ sơ.'), error),
    el('div', { class: 'card-actions' },
      el('button', { type: 'submit', class: 'button primary', 'data-action': 'onboarding-use-input' }, 'Dùng số dư đã nhập'),
      el('button', {
        type: 'button', class: 'button', 'data-action': 'onboarding-use-sample', onclick: () => complete(plan.balance),
      }, `Dùng số dư mẫu ${formatVnd(plan.balance)}`))));
  }

  function render() {
    back.hidden = step === 0;
    student.hidden = step !== 0 && step !== profileStep;
    if (step < profileStep) renderQuestion();
    else if (step === profileStep) renderProfiles();
    else renderBalance();
    heading.focus();
  }

  root.replaceChildren(el('header', { class: 'brand' }, 'Fishstream · Dữ liệu mẫu'),
    el('main', { class: 'onboarding' }, el('section', { class: 'card page', 'aria-labelledby': heading.id },
      progress, heading, content, el('div', { class: 'card-actions' }, back, ...(cancel ? [cancel] : []), student))));
  render();
}
