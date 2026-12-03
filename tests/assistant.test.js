import { detectIntent } from '../src/assistant/intent.js';
import { calculateBudget } from '../src/core/budget.js';
import { summarizePayments } from '../src/core/ledger.js';
import { formatVnd } from '../src/core/money.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { answerUserQuery, extractAmountFromQuery, extractItemName } from '../src/explain/chat-assistant.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

// Lấy từ gói Fishstream-Tro-ly-AI: các câu không nằm trong tập câu huấn luyện của Naive Bayes.
// Khác gói: tên, giá do chat-assistant đọc nên "1.000k" được hiểu là 1.000.000 đ (gói hỏi lại); xem handoff.

const stateOf = (plan = createStudentPlan()) => deepFreeze({
  plan, budget: calculateBudget(plan), payments: summarizePayments(plan), goal: null, trial: null, goalDraft: null,
});
const trialOf = (answer) => answer.action && [answer.action.type, answer.action.name ?? null, answer.action.priceText];

// Bộ phân loại

for (const [question, intent, reason] of [
  ['Nếu mua tai nghe 1,2 triệu thì còn đủ tiền trọ không?', 'simulate'],
  ['Tôi định mua túi xách 450 nghìn liệu có thiếu tiền không?', 'simulate'],
  ['Vì sao ngân sách của tôi thiếu dự phòng?', 'explain'],
  ['Tình hình chi tiêu hiện tại của tôi thế nào?', 'explain'],
  ['Chuyển tiền 800k cho Lan', 'other', 'action'],
  ['Đừng mua tai nghe 800k', 'other', 'negated'],
  ['Hoãn mua tai nghe đến tháng sau', 'other', 'defer'],
  ['Mèo cá 800k', 'other'],
  ['', 'other'],
]) {
  test(`Naive Bayes: "${question}" → ${intent}${reason ? `, chặn (${reason})` : ''}`, () => {
    deepEqual(detectIntent(question), reason ? { intent, blocked: true, reason } : { intent, blocked: false });
  });
}

// Các câu nằm sát ranh giới của từng phần trong bộ phân loại, tìm bằng cách dò trên trình duyệt.
for (const [question, intent, part] of [
  ['giải', 'other', 'dưới 3 từ đã biết thì không đoán'],
  ['tôi có thiếu tiền không', 'other', 'hai nhãn sát nhau thì không đoán'],
  ['tôi muốn biết ngân sách', 'other', 'hai nhãn sát nhau thì không đoán'],
  ['thiếu tiền', 'explain', 'làm trơn Laplace theo tổng từ của từng nhãn'],
  ['mỗi ngày tiêu bao nhiêu', 'explain', 'làm trơn Laplace theo tổng từ của từng nhãn'],
  ['mua quà', 'simulate', 'cụm hai từ'],
  ['tổng quan', 'explain', 'cụm hai từ'],
  ['mình định sắm một bộ đồ mới mặc tết năm nay cho đẹp nhưng sợ tốn', 'simulate', 'bỏ qua từ chưa học'],
  ['tình hình học tập của em gái tôi dạo này thế nào nhỉ thầy cô nói gì', 'other', 'bỏ qua từ chưa học'],
]) {
  test(`Naive Bayes, ${part}: "${question}" → ${intent}`, () => {
    deepEqual(detectIntent(question), { intent, blocked: false });
  });
}

test('Naive Bayes và chat chạy khi không có mạng hay khóa API, cùng câu cho cùng kết quả', () => {
  const { fetch } = globalThis;
  globalThis.fetch = () => { throw new Error('Không được gọi mạng'); };
  try {
    const question = 'Tôi định mua túi xách 450 nghìn liệu có thiếu tiền không?';
    deepEqual(detectIntent(question), detectIntent(question));
    equal(answerUserQuery(question, stateOf()).intent, 'trial');
  } finally {
    globalThis.fetch = fetch;
  }
});

// Câu trả lời của chat

for (const [question, name, price] of [
  ['Nếu mua tai nghe 1,2 triệu thì còn đủ tiền trọ không?', 'tai nghe', '1200000'],
  ['Tôi định mua túi xách 450 nghìn liệu có thiếu tiền không?', 'túi xách', '450000'],
  ['Tôi muốn mua tai nghe giá khoảng 600k', 'tai nghe', '600000'],
  // Không có "mua", "thử", "giá": chỉ Naive Bayes nhận ra đây là câu thử chi.
  ['Tôi định chi cho một chiếc bàn 2 triệu xem ảnh hưởng thế nào', 'bàn', '2000000'],
]) {
  test(`chat + Naive Bayes: "${question}" mở bảng thử ${name} ${price}`, () => {
    const answer = answerUserQuery(question, stateOf());
    equal(answer.intent, 'trial');
    deepEqual(trialOf(answer), ['OPEN_TRIAL', name, price]);
  });
}

test('chat + Naive Bayes: câu hỏi ngân sách không có từ khóa vẫn trả số của kế hoạch', () => {
  const answer = answerUserQuery('Tình hình chi tiêu hiện tại của tôi thế nào?', stateOf());
  equal(answer.intent, 'budget');
  equal(answer.metrics.perDay, 70_000);
});

for (const question of ['Thử mua tai nghe 800k hay 1 triệu', 'Nếu mua tai nghe -800k thì còn đủ tiền không?',
  'Thử mua giày 0 đ']) {
  test(`chat + Naive Bayes: "${question}" hỏi lại, không có kết quả tính`, () => {
    const answer = answerUserQuery(question, stateOf());
    equal(answer.intent, 'trial');
    equal(typeof answer.error, 'string');
    equal(Object.hasOwn(answer, 'metrics'), false);
    equal(Object.hasOwn(answer, 'action'), false);
  });
}

for (const question of ['Chuyển tiền 800k cho Lan', 'Đừng mua tai nghe 800k', 'Hoãn mua tai nghe đến tháng sau',
  'Mèo cá 800k', 'Không muốn mua giày 500k nữa']) {
  test(`chat + Naive Bayes: "${question}" chỉ hướng dẫn, không có thao tác`, () => {
    const answer = answerUserQuery(question, stateOf());
    equal(answer.intent, 'help');
    equal(Object.hasOwn(answer, 'action'), false);
    equal(Object.hasOwn(answer, 'actions'), false);
    equal(Object.hasOwn(answer, 'metrics'), false);
  });
}

test('chat: câu bị chặn nói rõ không làm thay và gợi ý câu thử chi', () => {
  const answer = answerUserQuery('Chuyển tiền 800k cho Lan', stateOf());
  equal(answer.text.includes('không chuyển tiền'), true);
  equal(answer.text.includes('800.000 đ'), true);
});

// Hồi quy từ 8 ca thử trên web (02/12/2026). Mục đích của cả câu được xét trước Naive Bayes và từ khóa.

const noAction = (answer) => {
  equal(Object.hasOwn(answer, 'action'), false);
  equal(Object.hasOwn(answer, 'actions'), false);
  equal(Object.hasOwn(answer, 'metrics'), false);
};

// Dời sang kỳ sau. "Lùi..." Naive Bayes vốn đoán là thử chi; "Dời...", "Để mua..." chỉ có từ khóa "mua" và giá.
for (const question of ['Dời khoản mua máy xay 720k sang tháng sau giúp mình.',
  'Lùi khoản mua tai nghe 800k sang kỳ sau nhé', 'Để mua giày 500k vào tháng sau',
  'hoan mua ao 300k den thang sau', 'Dời khoản mua máy xay 720k giúp mình']) {
  test(`chat: "${question}" báo chưa hỗ trợ dời kỳ, không mô phỏng mua ngay`, () => {
    deepEqual(detectIntent(question), { intent: 'other', blocked: true, reason: 'defer' });
    const state = stateOf();
    const answer = answerUserQuery(question, state);
    equal(answer.intent, 'help');
    has(answer.text, 'chưa hỗ trợ dời khoản mua sang kỳ sau');
    noAction(answer);
  });
}

test('chat: "tháng sau" chỉ nói về hậu quả, hoặc nằm trong câu hỏi mục tiêu, thì không bị coi là dời kỳ', () => {
  equal(answerUserQuery('Nếu mua tai nghe 1,2 triệu thì còn đủ tiền trọ tháng sau không?', stateOf()).intent, 'trial');
  equal(answerUserQuery('Lập lộ trình mục tiêu để tháng sau mua xe', stateOf()).intent, 'goal');
});

// Đề bài, lời trích: số tiền và chữ "mua" trong đó không phải khoản của người dùng.
for (const question of ['Giải thích giúp mình đề bài có câu ‘mua 3 quyển vở hết 45k’.',
  'Bài toán: "An mua 2 cây bút hết 10k", giải giúp mình', 'Cô giáo ví dụ “Lan mua áo 200k”, câu đó nghĩa là gì?',
  // Không có ngoặc: nhận ra nhờ "bài toán"; lời trích chỉ có giá, không có "mua".
  'Bài toán: An mua 2 cây bút hết 10k, giải giúp mình', 'Cô giáo ví dụ “Lan có 200k”, câu đó nghĩa là gì?']) {
  test(`chat: "${question}" chỉ hướng dẫn phạm vi, không mô phỏng`, () => {
    const answer = answerUserQuery(question, stateOf());
    equal(answer.intent, 'help');
    has(answer.text, 'không phải khoản bạn định mua');
    noAction(answer);
  });
}

// Đối chứng: ngoặc quanh tên khoản vẫn được nhận; lời trích không có giá thì phần còn lại của câu vẫn dùng.
for (const [question, name, price] of [
  ['Thử khoản ‘bàn học’ giá 850k', 'bàn học', '850000'],
  ['Thử khoản "bàn học" giá 850k', 'bàn học', '850000'],
  ["Thử khoản 'iPhone 15' giá 12 triệu", 'iPhone 15', '12000000'],
  ['Thử khoản bàn học giá 850k', 'bàn học', '850000'],
  ['Mình thấy quảng cáo ‘mua 1 tặng 1’, thử mua áo 300k', 'áo', '300000'],
]) {
  test(`chat: "${question}" mở bảng thử ${name} ${price}`, () => {
    deepEqual(trialOf(answerUserQuery(question, stateOf())), ['OPEN_TRIAL', name, price]);
  });
}

// Giá nói nhiều phần: đọc trọn cả cụm, không lấy phần đầu rồi bỏ phần sau.
for (const [text, value] of [
  ['Mình định mua Galaxy A55 giá 6 triệu rưỡi, thử giúp mình.', 6_500_000],
  ['Mua xe máy 30 triệu rưỡi', 30_500_000],
  ['Mua áo 2 triệu 3', 2_300_000],
  ['Mua tai nghe 1tr5 nhé', 1_500_000],
  ['Mua laptop 15 triệu 500 nghìn', 15_500_000],
  ['Mua tai nghe 1 triệu 2 trăm', 1_200_000],
  ['Mua máy giặt 2 trăm nghìn', 200_000],
  ['Mua sách 45k5', 45_500],
  ['Mua tai nghe 1,5 triệu 200 nghìn', 1_700_000],
  ['Mua áo 300k 2 cái', 300_000],
  ['Mua 2 đồng hồ 500k', 500_000],
]) {
  test(`chat đọc trọn cụm giá "${text}"`, () => deepEqual(extractAmountFromQuery(text), { ok: true, value }));
}

// Cách nói giá chưa đọc chắc được: hỏi lại, không trả số ngân sách, không tạo nút thử.
for (const [text, phrase] of [
  ['Mua tai nghe 1 triệu hai trăm', '1 triệu hai trăm'],
  ['Mua áo 2 triệu 3 rưỡi', '2 triệu 3 rưỡi'],
  ['Mua bút 5 trăm', '5 trăm'],
  ['Mua tai nghe 1,5 triệu 3', '1,5 triệu 3'],
  ['Mua áo 1,5 triệu rưỡi', '1,5 triệu rưỡi'],
  ['Mua tai nghe 1 triệu 2 trăm 5', '1 triệu 2 trăm 5'],
  ['Mua tai nghe 1 triệu 1,5 nghìn', '1 triệu 1,5 nghìn'],
  ['Mua 3 áo 100k 2 quần 200k', '100k 2 quần'],
  ['Mỗi ngày tiêu 6 triệu hai trăm được không', '6 triệu hai trăm'],
]) {
  test(`chat: giá "${phrase}" chưa rõ thì hỏi lại`, () => {
    const amount = extractAmountFromQuery(text);
    deepEqual([amount.ok, amount.error], [false, 'unclear']);
    const answer = answerUserQuery(text, stateOf());
    has(answer.text, `"${phrase}"`);
    equal(answer.error, 'unclear');
    noAction(answer);
  });
}

test('chat: hai giá viết liền nhau mà bậc không giảm là hai mức, không cộng lại', () => {
  deepEqual(extractAmountFromQuery('Tai nghe giá 850k 1,1 triệu').values, [850_000, 1_100_000]);
});

for (const [question, name] of [
  ['Mua thử áo 300k', 'áo'],
  ['Tính thử ‘Bàn phím cơ’ 1,2 triệu', 'Bàn phím cơ'],
  ['Mình thấy quảng cáo ‘mua 1 tặng 1’, thử mua áo 300k', 'áo'],
  ['Khoản này giá 800k', null],
]) {
  test(`chat đọc tên "${question}" → ${name}`, () => equal(extractItemName(question), name));
}

test('chat: Galaxy A55 giữ tên, đọc 6.500.000 đ', () => {
  const answer = answerUserQuery('Mình định mua Galaxy A55 giá 6 triệu rưỡi, thử giúp mình.', stateOf());
  has(answer.text, 'Nếu mua Galaxy A55 6.500.000 đ');
  deepEqual(trialOf(answer), ['OPEN_TRIAL', 'Galaxy A55', '6500000']);
});

// Hai mức giá: tên gọn, nhãn nút ghi tên và đúng giá.
const PRICE_CHOICES = [
  ['Mình đang phân vân giữa bàn học giá 850k với 1,1 triệu, thử giúp mình với.', 'bàn học', [850_000, 1_100_000]],
  ['Máy xay có nơi bán 590.000 đ, chỗ khác bán 720.000 đ. Thử xem mua thì sao?', 'Máy xay', [590_000, 720_000]],
  ['Tai nghe ở Shopee 800k, ở tiệm 950k, thử giúp', 'Tai nghe', [800_000, 950_000]],
];
// Số trong ô Giá của bảng thử: như formatVnd nhưng không có " đ".
const shown = (value) => formatVnd(value).replace(/ đ$/, '');
for (const [question, name, values] of PRICE_CHOICES) {
  test(`chat: "${question}" hỏi chọn giá, nút ghi "${name}" và từng giá`, () => {
    const answer = answerUserQuery(question, stateOf());
    equal(answer.error, 'multiple');
    equal(Object.hasOwn(answer, 'action'), false);
    equal(Object.hasOwn(answer, 'metrics'), false);
    deepEqual(answer.actions.map(({ label, name: item, priceText }) => [label, item, priceText]),
      values.map((value) => [`Thử ${name} ${formatVnd(value)}`, name, String(value)]));
  });
}

async function ask(app, question) {
  if (app.$('[data-part="chat-panel"]').hidden) await app.click('chat-toggle');
  await app.fill('chat-question', question);
  await app.click('chat-send');
}
const chatActions = (app) => [...app.$('[data-part="chat-messages"]').lastElementChild
  .querySelectorAll('[data-action="chat-action"]')];

// Mỗi lựa chọn giá là một lượt độc lập: mở đúng tên, giá trong bảng thử; hủy thì kế hoạch đã lưu không đổi.
for (const [question, name, values] of PRICE_CHOICES.slice(0, 2)) {
  values.forEach((value, index) => {
    uiTest(`chat: "${question}" bấm mức ${shown(value)} đ mở bảng thử đúng tên và giá`, async (app) => {
      const plan = JSON.stringify(app.state().plan);
      await ask(app, question);
      equal(chatActions(app).length, 2);
      chatActions(app)[index].click();
      await tick();
      equal(app.dialog('trial').open, true);
      deepEqual([app.$('#trial-name').value, app.$('#trial-price').value], [name, shown(value)]);
      deepEqual([app.state().trial.draft.item.name, app.state().trial.draft.item.amount], [name, value]);
      await app.click('cancel');
      equal(app.state().trial, null);
      equal(JSON.stringify(app.state().plan), plan);
      equal(app.storage.writes, 0);
    });
  });
}

uiTest('chat: Galaxy A55 mở bảng thử 6.500.000 đ', async (app) => {
  await ask(app, 'Mình định mua Galaxy A55 giá 6 triệu rưỡi, thử giúp mình.');
  chatActions(app)[0].click();
  await tick();
  deepEqual([app.$('#trial-name').value, app.$('#trial-price').value], ['Galaxy A55', '6.500.000']);
  await app.click('cancel');
  equal(app.storage.writes, 0);
});

uiTest('chat: câu dời kỳ và đề bài không có nút, không mở hộp nào', async (app) => {
  for (const question of ['Dời khoản mua máy xay 720k sang tháng sau giúp mình.',
    'Giải thích giúp mình đề bài có câu ‘mua 3 quyển vở hết 45k’.']) {
    await ask(app, question);
    equal(chatActions(app).length, 0);
  }
  equal(app.$('dialog[open]'), null);
  equal(app.state().trial, null);
  equal(app.storage.writes, 0);
});
