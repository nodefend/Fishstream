import { detectIntent } from '../src/assistant/intent.js';
import { calculateBudget } from '../src/core/budget.js';
import { summarizePayments } from '../src/core/ledger.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { answerUserQuery } from '../src/explain/chat-assistant.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';

// Lấy từ gói Fishstream-Tro-ly-AI: các câu không nằm trong tập câu huấn luyện của Naive Bayes.
// Khác gói: tên, giá do chat-assistant đọc nên "1.000k" được hiểu là 1.000.000 đ (gói hỏi lại); xem handoff.

const stateOf = (plan = createStudentPlan()) => deepFreeze({
  plan, budget: calculateBudget(plan), payments: summarizePayments(plan), goal: null, trial: null, goalDraft: null,
});
const trialOf = (answer) => answer.action && [answer.action.type, answer.action.name ?? null, answer.action.priceText];

// Bộ phân loại

for (const [question, intent, blocked] of [
  ['Nếu mua tai nghe 1,2 triệu thì còn đủ tiền trọ không?', 'simulate', false],
  ['Tôi định mua túi xách 450 nghìn liệu có thiếu tiền không?', 'simulate', false],
  ['Vì sao ngân sách của tôi thiếu dự phòng?', 'explain', false],
  ['Tình hình chi tiêu hiện tại của tôi thế nào?', 'explain', false],
  ['Chuyển tiền 800k cho Lan', 'other', true],
  ['Đừng mua tai nghe 800k', 'other', true],
  ['Hoãn mua tai nghe đến tháng sau', 'other', true],
  ['Mèo cá 800k', 'other', false],
  ['', 'other', false],
]) {
  test(`Naive Bayes: "${question}" → ${intent}${blocked ? ', chặn' : ''}`, () => {
    deepEqual(detectIntent(question), { intent, blocked });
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
