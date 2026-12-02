import { equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const messages = (app) => app.$('[data-part="chat-messages"]');
const latest = (app) => messages(app).lastElementChild;

async function ask(app, question) {
  await app.fill('chat-question', question);
  await app.click('chat-send');
}

uiTest('chat: mở, đóng và Escape trả focus về nút mở', async (app) => {
  const launcher = app.$('[data-action="chat-toggle"]');
  const panel = app.$('[data-part="chat-panel"]');
  const input = app.$('#chat-question');
  equal(panel.hidden, true);
  equal(launcher.getAttribute('aria-expanded'), 'false');
  equal(launcher.getAttribute('aria-controls'), panel.id);
  equal(input.maxLength, 240);
  equal(app.$('label[for="chat-question"]').className, 'sr-only');
  await app.click('chat-toggle');
  equal(panel.hidden, false);
  equal(launcher.getAttribute('aria-expanded'), 'true');
  equal(document.activeElement, input);
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  await tick();
  equal(panel.hidden, true);
  equal(launcher.getAttribute('aria-expanded'), 'false');
  equal(document.activeElement, launcher);
  await app.click('chat-toggle');
  await app.click('chat-close');
  equal(panel.hidden, true);
  equal(document.activeElement, launcher);
});

uiTest('chat: hỏi ngân sách hiện tại hiển thị 70.000 đ/ngày và đủ dự phòng', async (app) => {
  const before = JSON.stringify(app.state());
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  await ask(app, 'Hôm nay tiêu được bao nhiêu?');
  has(latest(app).textContent, '70.000 đ/ngày');
  has(latest(app).textContent, 'Đủ giữ dự phòng');
  equal(latest(app).querySelector('[data-part="chat-metrics"]').dataset.status, 'ok');
  equal(messages(app).getAttribute('role'), 'log');
  equal(messages(app).getAttribute('aria-live'), 'polite');
  equal(JSON.stringify(app.state()), before);
  equal(app.storage.writes, writes);
});

uiTest('chat: thử mua 800.000 đ mở bảng thử điền sẵn, kế hoạch gốc không đổi', async (app) => {
  const before = JSON.stringify(app.state().plan);
  const writes = app.storage.writes;
  await app.click('chat-toggle');
  await ask(app, 'Mua tai nghe 800.000 đ được không?');
  has(latest(app).textContent, 'Thiếu 100.000 đ dự phòng');
  equal(latest(app).querySelector('[data-part="chat-metrics"]').dataset.status, 'short_reserve');
  equal(app.state().trial, null);
  latest(app).querySelector('[data-action="chat-action"]').click();
  await tick();
  equal(app.dialog('trial').open, true);
  equal(app.$('#trial-price').value, '800.000');
  equal(document.activeElement, app.$('#trial-price'));
  equal(app.$('[data-part="chat-panel"]').hidden, true);
  equal(JSON.stringify(app.state().plan), before);
  equal(app.storage.writes, writes);
});

uiTest('chat: chuỗi XSS hiển thị nguyên văn, không tạo thẻ ảnh', async (app) => {
  await app.click('chat-toggle');
  const payload = '<img src=x onerror=alert(1)>';
  await ask(app, payload);
  const userMessage = messages(app).querySelector('[data-role="user"]');
  equal(userMessage.textContent, payload);
  has(messages(app).textContent, payload);
  equal(messages(app).querySelector('img'), null);
  equal(messages(app).querySelector('[onerror]'), null);
});

uiTest('chat: xóa hội thoại khôi phục lời chào ban đầu', async (app) => {
  await app.click('chat-toggle');
  const greeting = messages(app).textContent;
  await ask(app, 'Xem cách tính');
  equal(messages(app).children.length, 3);
  await app.fill('chat-question', 'Câu chưa gửi');
  await app.click('chat-clear');
  equal(messages(app).children.length, 1);
  equal(messages(app).textContent, greeting);
  equal(messages(app).querySelector('[data-action="chat-action"]'), null);
  equal(app.$('#chat-question').value, '');
  equal(document.activeElement, app.$('#chat-question'));
});

uiTest('chat: gợi ý và câu trả lời cập nhật sau khi đổi số dư', async (app) => {
  await app.click('chat-toggle');
  const chips = app.$('[data-part="chat-suggestions"]');
  equal(chips.children.length, 4);
  chips.firstElementChild.click();
  await tick();
  has(latest(app).textContent, '70.000 đ/ngày');
  await app.click('chat-close');
  await app.go('settings');
  await app.fill('settings-balance', '100000');
  await app.click('settings-save');
  await app.click('chat-toggle');
  has(chips.textContent, 'Tại sao còn 0 đ/ngày?');
  await ask(app, 'Xem cách tính');
  has(latest(app).textContent, 'Thiếu 2.900.000 đ chi phí');
  has(latest(app).textContent, '3.200.000 đ');
  equal(latest(app).querySelector('[data-part="chat-metrics"]').dataset.status, 'short_cost');
});

uiTest('chat: bỏ qua câu trống và chặn giá âm hoặc vượt giới hạn', async (app) => {
  const before = JSON.stringify(app.state());
  await app.click('chat-toggle');
  await ask(app, '   ');
  equal(messages(app).children.length, 1);
  for (const question of ['Thử chi -500k', 'Thử chi 1001 tr']) {
    await ask(app, question);
    equal(latest(app).querySelector('[data-action="chat-action"]'), null);
    equal(latest(app).querySelector('[data-part="chat-metrics"]'), null);
    equal(/\d\s*(?:k|tr)\b/i.test(latest(app).textContent), false);
  }
  has(latest(app).textContent, '1.000.000.000 đ');
  equal(JSON.stringify(app.state()), before);
  equal(app.storage.writes, 0);
});

uiTest('chat: thẻ hành động chuyển trang và mở lập mục tiêu', async (app) => {
  await app.click('chat-toggle');
  await ask(app, 'Mở Thiết lập');
  await app.click('chat-action');
  equal(app.$('[data-nav="settings"]').hasAttribute('aria-current'), true);
  equal(app.$('[data-part="chat-panel"]').hidden, true);
  await app.click('chat-toggle');
  await app.click('chat-clear');
  await ask(app, 'Lập lộ trình mục tiêu');
  await app.click('chat-action');
  equal(app.dialog('goal').open, true);
  equal(app.$('[data-nav="goal"]').hasAttribute('aria-current'), true);
  equal(app.state().plan.goal, null);
});

uiTest('chat: hành động thử cập nhật bản nháp đang có, không thêm khoản khác', async (app) => {
  await app.click('try');
  await app.type('500000');
  const itemId = app.state().trial.draft.item.id;
  const before = JSON.stringify(app.state().plan);
  // Phát sự kiện trực tiếp để kiểm tra nhánh bảo vệ khi đã có hộp thoại modal.
  await app.click('chat-toggle');
  await ask(app, 'Thử chi 800.000 đ');
  await app.click('chat-action');
  equal(app.state().trial.draft.item.id, itemId);
  equal(app.state().trial.draft.item.amount, 800_000);
  equal(app.dialog('trial').open, true);
  equal(app.$('#trial-price').value, '800.000');
  equal(JSON.stringify(app.state().plan), before);
  equal(app.storage.writes, 0);
});

uiTest('chat: unmount gỡ hội thoại cũ và listener Escape', async (app) => {
  await app.click('chat-toggle');
  const oldPanel = app.$('[data-part="chat-panel"]');
  const oldLauncher = app.$('[data-action="chat-toggle"]');
  await ask(app, 'Xem cách tính');
  app.reopen();
  equal(oldPanel.isConnected, false);
  equal(oldLauncher.isConnected, false);
  equal(document.querySelectorAll('#fishstream-chat-panel').length, 1);
  equal(messages(app).children.length, 1);
  await app.click('chat-toggle');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  await tick();
  equal(app.$('[data-part="chat-panel"]').hidden, true);
  equal(document.activeElement, app.$('[data-action="chat-toggle"]'));
});
