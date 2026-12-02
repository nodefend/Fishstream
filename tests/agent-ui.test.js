import { equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const result = (values) => ({ text: '', name: null, amount: null, target: null, saved: null,
  deadline: null, balance: null, reserve: null, ...values });
const agentWith = (answer) => () => ({ chatAgent: { ready: Promise.resolve({ enabled: true }), answer } });
async function ask(app, text) {
  await app.click('chat-toggle');
  app.$('[data-part="chat-ai-choice"]').checked = true;
  await app.fill('chat-question', text);
  await app.click('chat-send');
}

uiTest('agent: tự mở bản nháp có tên và giá, chỉ lưu khi bấm Chốt', async (app) => {
  const before = JSON.stringify(app.state().plan);
  await ask(app, 'Thêm tai nghe 500k');
  equal(app.dialog('trial').open, true);
  equal(app.state().trial.draft.item.name, 'Tai nghe');
  equal(app.state().trial.draft.item.amount, 500000);
  equal(JSON.stringify(app.state().plan), before);
  equal(app.storage.writes, 0);
  await app.click('commit');
  equal(app.storage.writes, 1);
}, agentWith(async () => result({ operation: 'create_item', name: 'Tai nghe', amount: 500000 })));

uiTest('agent: điền mục tiêu mới đúng số tiền, số đã dành và thời hạn', async (app) => {
  await ask(app, 'Tạo mục tiêu laptop 20 triệu trong 10 tháng');
  equal(app.dialog('goal').open, true);
  equal(app.$('#goal-name').value, 'Laptop');
  equal(app.$('#goal-target').value, '20000000');
  equal(app.$('#goal-saved').value, '0');
  equal(app.$('#goal-deadline').value, '10');
  equal(app.state().plan.goal, null);
  equal(app.storage.writes, 0);
}, agentWith(async () => result({ operation: 'create_goal', name: 'Laptop', target: 20000000, saved: 0, deadline: 10 })));

uiTest('agent: điền thiết lập có xem trước, chưa lưu đến khi người dùng bấm lưu', async (app) => {
  const balance = app.state().plan.balance;
  await ask(app, 'Đổi số dư thành 5 triệu');
  equal(app.$('#settings-balance').value, '5000000');
  equal(app.state().plan.balance, balance);
  equal(app.storage.writes, 0);
  await app.click('settings-save');
  equal(app.state().plan.balance, 5000000);
}, agentWith(async () => result({ operation: 'update_settings', balance: 5000000 })));

for (const operation of ['pay_item', 'remove_item']) {
  uiTest(`agent: ${operation} dùng hộp xác nhận và không tự ghi dữ liệu`, async (app) => {
    await app.commit('500000');
    const before = JSON.stringify(app.state().plan);
    const writes = app.storage.writes;
    await ask(app, 'Thao tác khoản đã chốt');
    const dialog = operation === 'pay_item' ? 'pay' : 'remove';
    equal(app.dialog(dialog).open, true);
    equal(JSON.stringify(app.state().plan), before);
    equal(app.storage.writes, writes);
    await app.click(`${dialog}-cancel`);
    equal(JSON.stringify(app.state().plan), before);
  }, agentWith(async ({ context }) => result({ operation,
    itemId: context.plan.plannedItems.find(({ id }) => !context.protectedIds.includes(id)).id })));
}

uiTest('agent: lỗi mạng khôi phục nút gửi và không thay đổi dữ liệu', async (app) => {
  await ask(app, 'Tạo khoản chi');
  has(app.$('[data-part="chat-messages"]').lastElementChild.textContent, 'Lỗi mạng');
  equal(app.$('[data-action="chat-send"]').disabled, false);
  equal(app.storage.writes, 0);
}, agentWith(async () => { throw new Error('Lỗi mạng'); }));

let resolvePending;
uiTest('agent: đóng chat hủy yêu cầu và bỏ qua kết quả đến muộn', async (app) => {
  await ask(app, 'Thêm tai nghe 500k');
  equal(app.$('[data-action="chat-send"]').disabled, true);
  await app.click('chat-close');
  resolvePending(result({ operation: 'create_item', name: 'Tai nghe', amount: 500000 }));
  await tick();
  equal(app.state().trial, null);
  equal(app.storage.writes, 0);
}, agentWith(() => new Promise((resolve) => { resolvePending = resolve; })));

uiTest('agent: thay đổi kế hoạch trong lúc chờ thì không thực thi kết quả cũ', async (app) => {
  await ask(app, 'Thêm tai nghe 500k');
  await app.go('settings');
  await app.fill('settings-balance', '6000000');
  await app.click('settings-save');
  resolvePending(result({ operation: 'create_item', name: 'Tai nghe', amount: 500000 }));
  await tick();
  equal(app.state().trial, null);
  has(app.$('[data-part="chat-messages"]').lastElementChild.textContent, 'đã thay đổi');
}, agentWith(() => new Promise((resolve) => { resolvePending = resolve; })));

uiTest('agent: chưa bật tùy chọn AI thì không gửi dữ liệu đi', async (app) => {
  await app.click('chat-toggle');
  equal(app.$('[data-part="chat-ai-choice"]').checked, false);
  await app.fill('chat-question', 'Hôm nay tiêu được bao nhiêu?');
  await app.click('chat-send');
  has(app.$('[data-part="chat-messages"]').lastElementChild.textContent, '70.000 đ/ngày');
}, agentWith(async () => { throw new Error('Không được gọi API'); }));
