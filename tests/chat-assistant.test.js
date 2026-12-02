import { calculateBudget } from '../src/core/budget.js';
import { formatVnd } from '../src/core/money.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { answerUserQuery, extractAmountFromQuery } from '../src/explain/chat-assistant.js';
import { evaluateGoal } from '../src/simulation/goal-draft.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';

const stateOf = (plan = createStudentPlan()) => ({ plan, budget: calculateBudget(plan),
  goal: plan.goal ? evaluateGoal(plan.goal) : null, trial: null, goalDraft: null });
const has = (text, expected) => equal(text.includes(expected), true, expected);

for (const [text, value] of [
  ['800k', 800_000], ['800 nghìn', 800_000], ['800 ngàn', 800_000],
  ['1,2 tr', 1_200_000], ['1.5 triệu', 1_500_000], ['800.000 đ', 800_000],
  ['1.200.000 đ', 1_200_000], ['1200000', 1_200_000],
  ['Mua tai nghe 800K được không?', 800_000], ['0 đ', 0],
  ['1 tỷ', 1_000_000_000], ['1.000.000.000 đ', 1_000_000_000],
  ['0,000001 triệu', 1], ['0.000249 tr', 249],
]) test(`chat trích xuất ${text}`, () => deepEqual(extractAmountFromQuery(text), { ok: true, value }));

for (const [text, error] of [
  ['-500k', 'format'], ['−500 nghìn', 'format'], ['- 500k', 'format'],
  ['1.000.000.001 đ', 'too_large'], ['1000001k', 'too_large'], ['1,1 tỷ', 'too_large'],
  ['999999999999999999999 tr', 'too_large'], ['1.2 đ', 'format'],
  ['800..000 đ', 'format'], ['0,0001k', 'format'], ['thử khoản chi', 'empty'],
]) test(`chat chặn giá ${text}`, () => {
  const result = extractAmountFromQuery(text);
  equal(result.ok, false);
  equal(result.error, error);
  equal(typeof result.message, 'string');
  equal(Object.hasOwn(result, 'value'), false);
});

for (const [amount, status, shortCost, shortTotal] of [
  [800_000, 'short_reserve', 0, 100_000],
  [1_200_000, 'short_cost', 200_000, 500_000],
  [500_000, 'ok', 0, 0],
]) test(`chat thử ${amount}: kết quả thật và không đổi snapshot`, () => {
  const state = stateOf();
  const before = structuredClone(state);
  const answer = answerUserQuery(`Mua tai nghe ${formatVnd(amount)} được không?`, deepFreeze(state));
  equal(answer.intent, 'trial');
  equal(answer.metrics.status, status);
  equal(answer.metrics.shortCost, shortCost);
  equal(answer.metrics.shortTotal, shortTotal);
  equal(answer.metrics.perDay, amount === 500_000 ? 20_000 : 0);
  has(answer.text, amount === 800_000 ? 'Thiếu 100.000 đ dự phòng'
    : amount === 1_200_000 ? 'Thiếu 200.000 đ chi phí' : 'Đủ giữ dự phòng');
  if (shortCost) has(answer.text, 'tổng cộng 500.000 đ');
  deepEqual(answer.action, {
    type: 'OPEN_TRIAL', label: 'Mở bảng thử ' + formatVnd(amount), priceText: String(amount), name: 'tai nghe',
  });
  deepEqual(state, before);
});

test('chat thử không giá có hành động mở bảng, giá sai không mở bảng', () => {
  const state = stateOf();
  deepEqual(answerUserQuery('Thử khoản chi', state).action,
    { type: 'OPEN_TRIAL', label: 'Mở bảng Thử khoản chi', priceText: '' });
  for (const query of ['Mua tai nghe -500k', 'Thử chi 1001 tr']) {
    const answer = answerUserQuery(query, state);
    equal(Object.hasOwn(answer, 'metrics'), false);
    equal(Object.hasOwn(answer, 'action'), false);
    equal(typeof answer.error, 'string');
  }
});

test('chat hôm nay đúng 70.000 đ/ngày và từng bước như Tổng quan', () => {
  const state = deepFreeze(stateOf());
  const answer = answerUserQuery('Hôm nay tiêu được bao nhiêu?', state);
  equal(answer.intent, 'budget');
  has(answer.text, '70.000 đ/ngày');
  has(answer.text, 'Đủ giữ dự phòng');
  for (const [key, value] of Object.entries(state.budget)) equal(answer.metrics[key], value);
  for (const line of ['Số dư thực tế: 4.000.000 đ', 'Trừ dự kiến trong kỳ: 3.000.000 đ',
    'Còn trước dự phòng: 1.000.000 đ', 'Trừ dự phòng muốn giữ: 300.000 đ',
    'Có thể chia cho chi thêm: 700.000 đ', 'Số ngày, tính cả hôm nay: 10',
    'Mức mỗi ngày, làm tròn xuống, thấp nhất 0 đ: 70.000 đ/ngày']) has(answer.text, line);
  deepEqual(answer.action, { type: 'NAVIGATE', page: 'overview', label: 'Về trang Tổng quan' });
});

test('chat ngân sách dùng snapshot hiện tại, không mặc định số demo', () => {
  const state = stateOf({ ...createStudentPlan(), balance: 100_000 });
  const answer = answerUserQuery('Tại sao còn 0 đ/ngày?', state);
  has(answer.text, 'Thiếu 2.900.000 đ chi phí');
  has(answer.text, 'tổng cộng 3.200.000 đ');
  has(answer.text, 'Có thể chia cho chi thêm: -3.200.000 đ');
  const ended = stateOf({ ...createStudentPlan(), plannedItems: [], asOf: '2027-01-01' });
  has(answerUserQuery('Xem cách tính', ended).text, 'Kỳ đã kết thúc');
});

test('chat chỉ đọc state.budget khi giải thích ngân sách', () => {
  const state = stateOf();
  state.budget.perDay = 123;
  has(answerUserQuery('Xem cách tính', state).text, '123 đ/ngày');
});

test('chat liệt kê đúng khoản pending/confirmed và giải thích thanh toán một lần', () => {
  const plan = createStudentPlan();
  plan.plannedItems.push(...['pending', 'paid', 'dismissed'].map((status) => ({
    id: status, name: `Khoản ${status}`, amount: 100_000, status, dueDate: plan.asOf,
  })));
  const state = deepFreeze(stateOf(plan));
  const answer = answerUserQuery('Còn khoản nào chưa trả?', state);
  equal(answer.intent, 'payments');
  has(answer.text, 'Tiền trọ: 2.000.000 đ');
  has(answer.text, 'Khoản pending: 100.000 đ');
  equal(answer.text.includes('Khoản paid'), false);
  equal(answer.text.includes('Khoản dismissed'), false);
  has(answer.text, 'Chốt kế hoạch chưa trừ số dư');
  has(answer.text, 'giảm đúng một lần');
  equal(answerUserQuery('Ghi nhận đã thanh toán thế nào?', state).intent, 'payments');
});

test('chat danh sách trống giải thích không còn khoản chưa trả', () => {
  const state = stateOf({ ...createStudentPlan(), plannedItems: [] });
  has(answerUserQuery('Khoản sắp chi', state).text, 'Không còn khoản');
});

test('chat mục tiêu chưa chốt không hiểu nhầm thành thử mua', () => {
  for (const question of ['Mục tiêu mua xe thế nào?', 'Muốn tiết kiệm 30 triệu']) {
    const answer = answerUserQuery(question, deepFreeze(stateOf()));
    equal(answer.intent, 'goal');
    has(answer.text, 'tính ngược từ thu nhập');
    deepEqual(answer.action, { type: 'START_GOAL', label: 'Lập lộ trình mục tiêu' });
  }
});

test('chat mục tiêu đã chốt lấy phương án và mốc từ kết quả thật', () => {
  const plan = createStudentPlan();
  plan.goal = { ...createCarGoalTemplate(), optionId: 'cut-all', startDate: plan.asOf };
  const state = stateOf(plan);
  const before = structuredClone(state);
  const answer = answerUserQuery('Mục tiêu mua xe thế nào?', deepFreeze(state));
  for (const text of ['Mua xe', '30.000.000 đ', '6.000.000 đ', '24.000.000 đ',
    '3.000.000 đ/tháng', 'sau 8 tháng', 'Tháng 8: 30.000.000 đ']) has(answer.text, text);
  deepEqual(answer.action, { type: 'NAVIGATE', page: 'goal', label: 'Xem trang Mục tiêu' });
  deepEqual(state, before);
});

test('chat giải thích lãi cuối tháng và mở mục tiêu để so sánh', () => {
  const answer = answerUserQuery('So sánh lãi đơn, lãi kép', deepFreeze(stateOf()));
  equal(answer.intent, 'savings');
  for (const text of ['chỉ để xem, không lưu', 'tiền đầu tháng', 'rồi mới cộng khoản góp cuối tháng',
    'từ tháng sau', 'tính trên gốc', 'lãi tích lũy']) has(answer.text, text);
  equal(answer.action.type, 'START_GOAL');
});

test('chat thiết lập số dư có đường dẫn đúng', () => {
  for (const query of ['Thiết lập số dư', 'Cập nhật số dư thế nào?', 'ĐỔI SỐ DƯ']) {
    const answer = answerUserQuery(query, stateOf());
    equal(answer.intent, 'settings');
    deepEqual(answer.action, { type: 'NAVIGATE', page: 'settings', label: 'Mở Thiết lập' });
  }
});

test('chat hướng dẫn có bốn gợi ý theo ngân sách, khoản chưa trả, mục tiêu', () => {
  const base = answerUserQuery('Hướng dẫn sử dụng', stateOf());
  equal(base.intent, 'help');
  equal(base.suggestions.length, 4);
  equal(base.suggestions[0], 'Hôm nay tiêu được bao nhiêu?');
  equal(base.suggestions[2], 'Còn khoản nào chưa trả?');
  const plan = { ...createStudentPlan(), balance: 0, plannedItems: [],
    goal: { ...createCarGoalTemplate(), optionId: 'keep' } };
  const answer = answerUserQuery('', stateOf(plan));
  equal(answer.suggestions[0], 'Tại sao còn 0 đ/ngày?');
  equal(answer.suggestions[2], 'Thử khoản chi thế nào?');
  equal(answer.suggestions[3], 'Mục tiêu hiện tại thế nào?');
});

test('chat không xuất ký hiệu tiền viết tắt từ đầu vào', () => {
  for (const query of ['Thử chi 800k', 'Thử chi 1,2 tr', 'Thử chi -500k']) {
    const answer = answerUserQuery(query, stateOf());
    const output = [answer.text, answer.action?.label ?? '', ...answer.suggestions].join(' ');
    equal(/\d\s*(?:k|tr)\b/i.test(output), false);
  }
});
