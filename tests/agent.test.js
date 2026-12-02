import { agentContext, agentStateSignature, prepareAgentReply } from '../src/agent/actions.js';
import { createAgentClient } from '../src/agent/client.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { deepEqual, equal, test, throws } from './harness.js';

const stateOf = () => ({ plan: createStudentPlan(), trial: null, goalDraft: null });
const result = (values) => ({ text: '', name: null, amount: null, target: null, saved: null,
  deadline: null, balance: null, reserve: null, ...values });

test('agent: tên và giá hợp lệ thành bản nháp, không sửa snapshot', () => {
  const state = stateOf();
  const before = JSON.stringify(state);
  const reply = prepareAgentReply(result({ operation: 'create_item', name: 'Tai nghe', amount: 800000 }), state);
  deepEqual(reply.action, { type: 'OPEN_TRIAL', name: 'Tai nghe', priceText: '800000' });
  equal(reply.autoExecute, true);
  equal(JSON.stringify(state), before);
});

test('agent: chặn thao tác lạ, URL, số âm, thập phân và tên sai', () => {
  for (const values of [{ operation: 'run_code' }, { operation: 'navigate', page: 'https://example.com' },
    ...[-1, 0.5, 1000000001, '800000'].map((amount) => ({ operation: 'create_item', name: 'A', amount })),
    { operation: 'create_item', name: ' ', amount: 1 }]) {
    throws(() => prepareAgentReply(result(values), stateOf()), /không hợp lệ/);
  }
});

test('agent: mục tiêu mới không kế thừa số đã dành của mẫu và thời hạn tùy chọn', () => {
  const reply = prepareAgentReply(result({ operation: 'create_goal', name: 'Laptop', target: 20000000, saved: 0 }), stateOf());
  deepEqual(reply.action.fields, { name: 'Laptop', target: '20000000', saved: '0', deadline: '' });
  for (const deadline of [0, 601, 1.2]) {
    throws(() => prepareAgentReply(result({ operation: 'create_goal', name: 'A', target: 1, saved: 0, deadline }), stateOf()), /không hợp lệ/);
  }
});

test('agent: chặn khoản không có, đã trả, được bảo vệ và nháp đang mở', () => {
  const state = stateOf();
  throws(() => prepareAgentReply(result({ operation: 'pay_item', itemId: 'missing' }), state), /không còn/);
  throws(() => prepareAgentReply(result({ operation: 'remove_item', itemId: 'rent' }), state, ['rent']), /hồ sơ mẫu/);
  state.plan.plannedItems.push({ id: 'paid', name: 'A', amount: 1, status: 'paid' });
  throws(() => prepareAgentReply(result({ operation: 'remove_item', itemId: 'paid' }), state), /đã thanh toán/);
  state.trial = {};
  throws(() => prepareAgentReply(result({ operation: 'create_item', name: 'A', amount: 1 }), state), /bản nháp/);
});

test('agent: chỉ cập nhật thiết lập được yêu cầu và chữ AI không xác nhận thay đổi', () => {
  const reply = prepareAgentReply(result({ operation: 'update_settings', balance: 5000000, text: 'Đã lưu' }), stateOf());
  deepEqual(reply.action.fields, { balanceText: '5000000' });
  equal(reply.text.includes('Đã lưu'), false);
});

test('agent: chữ ký phát hiện thay đổi nháp, ngữ cảnh bỏ thông tin định danh hồ sơ', () => {
  const state = stateOf();
  const before = agentStateSignature(state);
  state.trial = { draft: { version: 1 } };
  equal(agentStateSignature(state) === before, false);
  const context = agentContext(state, ['rent']);
  equal(Object.hasOwn(context.plan, 'profileId'), false);
  equal(Object.hasOwn(context.plan, 'transactions'), false);
  equal(context.draftInProgress, true);
});

test('agent client: gửi đúng endpoint, ngữ cảnh và signal; báo lỗi API', async () => {
  const calls = [];
  const client = createAgentClient({ request: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/status') ? { ok: true, json: async () => ({ enabled: true }) }
      : { ok: false, json: async () => ({ error: 'Hết hạn mức' }) };
  } });
  equal((await client.ready).enabled, true);
  const signal = new AbortController().signal;
  let error;
  try { await client.answer({ question: 'A', history: [], context: {}, signal }); }
  catch (caught) { error = caught; }
  equal(error.message, 'Hết hạn mức');
  equal(calls[1].url, '/api/chat');
  equal(calls[1].options.signal, signal);
  equal(calls[1].options.headers['X-Fishstream-Client'], '1');
});
