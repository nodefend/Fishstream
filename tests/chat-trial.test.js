import { calculateBudget } from '../src/core/budget.js';
import { summarizePayments } from '../src/core/ledger.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { answerUserQuery, extractAmountFromQuery, extractItemName } from '../src/explain/chat-assistant.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, holdCloses, tick, uiTest } from './ui-helper.js';

// Ca đọc tên và giá khi ghép trợ lý vào bản có thanh toán một phần và xử lý hộp thoại (02/12/2026).

const stateOf = (plan = createStudentPlan()) => deepFreeze({
  plan, budget: calculateBudget(plan), payments: summarizePayments(plan), goal: null, trial: null, goalDraft: null,
});

// Đọc giá và tên

for (const [question, value, name] of [
  ['Nếu mua tai nghe 1,2 triệu thì sao?', 1_200_000, 'tai nghe'],
  ['Nếu mua iPhone 15 giá 12 triệu thì sao?', 12_000_000, 'iPhone 15'],
  ['mua iPhone 15 Pro 128GB giá 25tr', 25_000_000, 'iPhone 15 Pro 128GB'],
  ['Mua một cái áo khoác 350k được không?', 350_000, 'áo khoác'],
  ['Tôi muốn mua "Bàn phím cơ" 1.200.000 đ', 1_200_000, 'Bàn phím cơ'],
  ['NẾU MUA ĐỒNG HỒ 2 TRIỆU THÌ SAO', 2_000_000, 'ĐỒNG HỒ'],
  ['Mua sách giá 95 nghìn', 95_000, 'sách'],
  ['Mua quà ngày 25/12 giá 300k', 300_000, 'quà ngày 25/12'],
  ['Tai nghe giá 800k thì sao?', 800_000, 'Tai nghe'],
  ['Thử chi 800.000 đ', 800_000, null],
  ['Thử chi 1200000', 1_200_000, null],
  ['Thử chi 500', 500, null],
  ['Mua kẹo giá 900', 900, 'kẹo'],
  ['Mua sạc dự phòng 20000mAh giá 500k', 500_000, 'sạc dự phòng 20000mAh'],
  ['Mua sạc dự phòng 10.000mAh giá 450k', 450_000, 'sạc dự phòng 10.000mAh'],
]) {
  test(`chat đọc "${question}"`, () => {
    deepEqual(extractAmountFromQuery(question), { ok: true, value });
    equal(extractItemName(question), name);
  });
}

for (const question of ['Tai nghe giá 1,2 triệu hay 800k?', 'Mua tai nghe 1.200.000 đ hoặc 800.000 đ']) {
  test(`chat có hai mức giá thì hỏi lại: "${question}"`, () => {
    const amount = extractAmountFromQuery(question);
    deepEqual([amount.ok, amount.error, amount.values], [false, 'multiple', [1_200_000, 800_000]]);
    const answer = answerUserQuery(question, stateOf());
    equal(answer.intent, 'trial');
    has(answer.text, 'Bạn muốn thử mức nào');
    has(answer.text, '1.200.000 đ hay 800.000 đ');
    equal(Object.hasOwn(answer, 'metrics'), false);
    equal(Object.hasOwn(answer, 'action'), false);
    deepEqual(answer.actions.map(({ type, priceText, name }) => [type, priceText, name]),
      [['OPEN_TRIAL', '1200000', 'tai nghe'], ['OPEN_TRIAL', '800000', 'tai nghe']].map(([t, p, n]) => (
        [t, p, question.startsWith('Tai') ? 'Tai nghe' : n])));
  });
}

test('chat có một giá sai trong câu thì báo sai, không chọn giá còn lại', () => {
  deepEqual([extractAmountFromQuery('Mua tai nghe -500').ok, extractAmountFromQuery('Mua tai nghe -500').error],
    [false, 'format']);
  for (const question of ['Mua tai nghe 800k hay -500k?', 'Mua tai nghe 800k hay 1001 tr?']) {
    const amount = extractAmountFromQuery(question);
    equal(amount.ok, false, question);
    equal(['format', 'too_large'].includes(amount.error), true, amount.error);
    equal(Object.hasOwn(answerUserQuery(question, stateOf()), 'action'), false);
  }
});

test('chat tên quá 60 ký tự thì không dùng, để giao diện tự đặt', () => {
  equal(extractItemName(`Mua ${'a'.repeat(61)} 300k`), null);
  equal(extractItemName(`Mua ${'a'.repeat(60)} 300k`), 'a'.repeat(60));
  equal(extractItemName('Mua 300k'), null);
});

test('chat cùng một giá viết hai cách không bị coi là hai mức', () => {
  deepEqual(extractAmountFromQuery('Mua tai nghe 1,2 triệu (1.200.000 đ)'), { ok: true, value: 1_200_000 });
});

test('chat thiếu giá thì hỏi giá, gắn đúng tên', () => {
  const answer = answerUserQuery('Nếu mua tai nghe thì sao?', stateOf());
  equal(answer.error, 'empty');
  has(answer.text, 'Bạn muốn thử tai nghe với giá bao nhiêu?');
  deepEqual(answer.action, { type: 'OPEN_TRIAL', label: 'Mở bảng Thử khoản chi', priceText: '', name: 'tai nghe' });
  for (const question of ['Mua iPhone 15 thì sao?', 'Mua iPhone 15 được không?']) {
    const reply = answerUserQuery(question, stateOf());
    equal(reply.error, 'empty', question);
    equal(reply.action.name, 'iPhone 15');
  }
});

test('chat trả đúng số và tên từ bộ tính, không đổi kế hoạch', () => {
  const state = stateOf();
  const before = structuredClone(state);
  const answer = answerUserQuery('Nếu mua tai nghe 1,2 triệu thì sao?', state);
  has(answer.text, 'Nếu mua tai nghe 1.200.000 đ');
  has(answer.text, 'Thiếu 200.000 đ chi phí');
  deepEqual([answer.metrics.expected, answer.metrics.shortCost, answer.metrics.shortTotal], [4_200_000, 200_000, 500_000]);
  deepEqual(answer.action, {
    type: 'OPEN_TRIAL', label: 'Mở bảng thử 1.200.000 đ', priceText: '1200000', name: 'tai nghe',
  });
  const phone = answerUserQuery('Nếu mua iPhone 15 giá 12 triệu thì sao?', state);
  has(phone.text, 'Nếu mua iPhone 15 12.000.000 đ');
  equal(phone.metrics.shortCost, 11_000_000);
  deepEqual(state, before);
});

test('chat hỏi mức chi mỗi ngày lấy số từ kế hoạch hiện tại, kể cả khi đã trả một phần', () => {
  const plan = structuredClone(createStudentPlan());
  plan.balance = 3_850_000;
  plan.plannedItems.push({ id: 'x', name: 'Tai nghe', amount: 400_000, dueDate: '2026-12-21', status: 'confirmed' });
  plan.transactions.push({ id: 't', type: 'expense', name: 'Tai nghe', amount: 150_000, date: '2026-12-22', plannedItemId: 'x' });
  const state = stateOf(plan);
  const answer = answerUserQuery('Hôm nay tiêu được bao nhiêu?', state);
  equal(answer.metrics.perDay, state.budget.perDay);
  has(answer.text, 'Trừ dự kiến trong kỳ: 3.250.000 đ');
  has(answer.text, '30.000 đ/ngày');
  const payments = answerUserQuery('Còn khoản nào chưa trả?', state);
  has(payments.text, 'Tai nghe: 250.000 đ (đã trả 150.000 đ)');
  has(payments.text, '"Ghi nhận thanh toán"');
});

test('chat không liệt kê khoản 0 đ là khoản chưa trả', () => {
  const plan = structuredClone(createStudentPlan());
  plan.plannedItems.push({ id: 'free', name: 'Quà tặng', amount: 0, dueDate: '2026-12-22', status: 'confirmed' });
  equal(answerUserQuery('Còn khoản nào chưa trả?', stateOf(plan)).text.includes('Quà tặng'), false);
});

test('chat: "lại" trong câu mua không bị hiểu thành hỏi lãi; hỏi lãi vẫn đúng', () => {
  for (const question of ['Mua lại tai nghe 300k', 'mua lai tai nghe 300k']) {
    equal(answerUserQuery(question, stateOf()).intent, 'trial', question);
  }
  for (const question of ['Lãi kép là gì?', 'lai suat tiet kiem the nao', 'Mục tiêu có tính lãi không?',
    'Mua trái phiếu có lãi không?']) {
    equal(answerUserQuery(question, stateOf()).intent, 'savings', question);
  }
});

// Giao diện

const latest = (app) => app.$('[data-part="chat-messages"]').lastElementChild;
async function ask(app, question) {
  if (app.$('[data-part="chat-panel"]').hidden) await app.click('chat-toggle');
  await app.fill('chat-question', question);
  await app.click('chat-send');
}
const actions = (app) => [...latest(app).querySelectorAll('[data-action="chat-action"]')];

for (const [question, name, price, shown] of [
  ['Nếu mua tai nghe 1,2 triệu thì sao?', 'tai nghe', 1_200_000, '1.200.000'],
  ['Nếu mua iPhone 15 giá 12 triệu thì sao?', 'iPhone 15', 12_000_000, '12.000.000'],
]) {
  uiTest(`chat: "${question}" mở bảng thử với đúng tên và giá, không tự chốt`, async (app) => {
    await ask(app, question);
    has(latest(app).textContent, `${shown} đ`);
    equal(app.state().trial, null);
    actions(app)[0].click();
    await tick();
    equal(app.dialog('trial').open, true);
    equal(app.$('#trial-name').value, name);
    equal(app.$('#trial-price').value, shown);
    deepEqual([app.state().trial.draft.item.name, app.state().trial.draft.item.amount], [name, price]);
    equal(app.storage.writes, 0);
    equal(app.state().plan.plannedItems.length, 2);
    // Chốt vẫn qua cảnh báo thiếu tiền như luồng hiện có.
    await app.click('commit');
    equal(app.dialog('confirm').open, true);
    equal(app.storage.writes, 0);
    await app.click('reject');
    await app.click('cancel');
    equal(app.state().plan.plannedItems.length, 2);
  });
}

uiTest('chat: hai mức giá hiện hai nút, chọn một thì mở đúng mức', async (app) => {
  await ask(app, 'Tai nghe giá 1,2 triệu hay 800k?');
  has(latest(app).textContent, 'Bạn muốn thử mức nào');
  equal(latest(app).querySelector('[data-part="chat-metrics"]'), null);
  deepEqual(actions(app).map(({ textContent }) => textContent),
    ['Thử Tai nghe 1.200.000 đ', 'Thử Tai nghe 800.000 đ']);
  actions(app)[1].click();
  await tick();
  deepEqual([app.$('#trial-name').value, app.$('#trial-price').value], ['Tai nghe', '800.000']);
  equal(app.storage.writes, 0);
});

uiTest('chat: thiếu giá thì hỏi giá; mở bảng với tên, giá trống, chưa chốt được', async (app) => {
  await ask(app, 'Nếu mua tai nghe thì sao?');
  has(latest(app).textContent, 'với giá bao nhiêu');
  actions(app)[0].click();
  await tick();
  deepEqual([app.$('#trial-name').value, app.$('#trial-price').value], ['tai nghe', '']);
  equal(app.$('[data-action="commit"]').disabled, true);
});

uiTest('chat: câu không nêu món thì dùng tên tự đặt', async (app) => {
  await app.commit('100.000');
  await ask(app, 'Thử chi 800.000 đ');
  actions(app)[0].click();
  await tick();
  equal(app.$('#trial-name').value, 'Khoản muốn mua 2');
});

uiTest('chat: hỏi mức chi mỗi ngày theo kế hoạch hiện tại sau khi chốt và trả một phần', async (app) => {
  await app.commit('400.000');
  app.$('[data-pay="item-1"]').click();
  await app.fill('pay-amount', '150.000');
  await app.click('pay-accept');
  await ask(app, 'Hôm nay tiêu được bao nhiêu?');
  has(latest(app).textContent, app.main('per-day'));
  has(latest(app).textContent, `Trừ dự kiến trong kỳ: ${app.main('expected')}`);
  has(latest(app).textContent, `Số dư thực tế: ${app.main('balance')}`);
});

uiTest('chat: hỏi và mở mô phỏng không ghi giao dịch, không đổi số dư', async (app) => {
  await app.commit('400.000');
  const { writes } = app.storage;
  const before = JSON.stringify(app.state().plan);
  for (const question of ['Còn khoản nào chưa trả?', 'Ghi nhận thanh toán thế nào?', 'Nếu mua tai nghe 1,2 triệu thì sao?']) {
    await ask(app, question);
  }
  actions(app)[0].click();
  await tick();
  await app.click('cancel');
  equal(JSON.stringify(app.state().plan), before);
  equal(app.storage.writes, writes);
  equal(app.state().plan.transactions.length, 0);
});

uiTest('chat: mở mô phỏng ngay sau khi chốt lượt trước, close đến muộn không phá bảng', async (app) => {
  const held = holdCloses();
  try {
    await app.commit('100.000');
    await ask(app, 'Nếu mua tai nghe 1,2 triệu thì sao?');
    actions(app)[0].click();
  } finally {
    held.release();
  }
  await tick();
  equal(app.dialog('trial').open, true);
  deepEqual([app.$('#trial-name').value, app.$('#trial-price').value], ['tai nghe', '1.200.000']);
});

uiTest('chat: hủy lượt sửa khoản rồi mở mô phỏng từ chat ngay, khoản đã chốt không bị đổi', async (app) => {
  await app.commit('100.000');
  await app.edit('item-1');
  const held = holdCloses();
  try {
    await app.click('cancel');
    await ask(app, 'Nếu mua tai nghe 1,2 triệu thì sao?');
    actions(app)[0].click();
  } finally {
    held.release();
  }
  await tick();
  equal(app.state().trial.draft.mode, 'add');
  equal(app.$('#trial-name').value, 'tai nghe');
  await app.click('cancel');
  deepEqual(app.state().plan.plannedItems.slice(2).map(({ name, amount }) => [name, amount]),
    [['Khoản muốn mua', 100_000]]);
});

uiTest('chat: khi bảng thử đang mở, hành động thử cập nhật cả tên và giá của nháp đó', async (app) => {
  await app.click('try');
  await app.type('500000');
  const itemId = app.state().trial.draft.item.id;
  await app.click('chat-toggle');
  await ask(app, 'Nếu mua iPhone 15 giá 12 triệu thì sao?');
  actions(app)[0].click();
  await tick();
  deepEqual([app.state().trial.draft.item.id, app.state().trial.draft.item.name, app.state().trial.draft.item.amount],
    [itemId, 'iPhone 15', 12_000_000]);
  equal(app.storage.writes, 0);
});

uiTest('chat: hủy lượt thử rồi mở mô phỏng từ chat ngay, nháp cũ không chặn', async (app) => {
  await app.click('try');
  const held = holdCloses();
  try {
    await app.click('cancel');
    await ask(app, 'Nếu mua tai nghe 1,2 triệu thì sao?');
    actions(app)[0].click();
  } finally {
    held.release();
  }
  await tick();
  equal(app.dialog('trial').open, true);
  equal(app.$('#trial-name').value, 'tai nghe');
});
