import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const ask = async ({ $ }, id = 'item-1') => { $(`[data-pay="${id}"]`).click(); await tick(); };
const part = async (app, text) => { await ask(app); await app.fill('pay-amount', text); await app.click('pay-accept'); };
const row = ({ $ }) => $('[data-part="items"] [data-item="item-1"]');
const history = ({ $ }) => [...$('[data-part="history"]').children].map((li) => li.querySelector('.item-amount').textContent);
const shown = ({ $ }) => ['pay-item', 'pay-paid', 'pay-remaining'].map((p) => $(`[data-part="${p}"]`).textContent);

/** Khoản 400.000 đã chốt, quá hạn một ngày, mở lại từ bản lưu. */
async function overdue(app) {
  await app.commit('400.000');
  const [key, raw] = app.storage.data.entries().next().value;
  const data = JSON.parse(raw);
  data.plan.plannedItems[2].dueDate = '2026-12-21';
  app.storage.data.set(key, JSON.stringify(data));
  app.reopen();
}
function figures(app, balance, expected, amounts) {
  equal(app.main('balance'), balance);
  equal(app.main('expected'), expected);
  deepEqual(history(app), amounts);
}

uiTest('trả một phần: ca nghiệm thu khoản quá hạn, bấm đúp, tải lại, trả nốt', async (app) => {
  await overdue(app);
  figures(app, '4.000.000 đ', '3.400.000 đ', []);
  await ask(app);
  deepEqual(shown(app), ['Khoản muốn mua', '0 đ', '400.000 đ']);
  equal(app.$('#pay-amount').value, '400.000');
  await app.fill('pay-amount', '150.000');
  const { writes } = app.storage;
  const accept = app.$('[data-action="pay-accept"]');
  accept.click();
  accept.click();
  await tick();
  equal(app.storage.writes, writes + 1);
  equal(app.main('message'), 'Đã ghi nhận thanh toán Khoản muốn mua: 150.000 đ. Còn phải trả 250.000 đ.');
  const check = () => {
    figures(app, '3.850.000 đ', '3.250.000 đ', ['150.000 đ']);
    equal(row(app).querySelector('.item-amount').textContent, '250.000 đ');
    equal(row(app).querySelector('.item-note').textContent, 'Quá hạn, đã trả 150.000 đ trên 400.000 đ');
    equal(app.$('[data-part="paid-items"]').parentElement.hidden, true);
    has(app.$('[data-part="history"]').textContent, 'Chi · Trả một phần · 22/12/2026');
  };
  check();
  app.reopen();
  check();

  await ask(app);
  deepEqual(shown(app), ['Khoản muốn mua', '150.000 đ', '250.000 đ']);
  equal(app.$('#pay-amount').value, '250.000');
  await app.click('pay-accept');
  equal(app.main('message'), 'Đã ghi nhận thanh toán Khoản muốn mua: 250.000 đ.');
  for (let n = 0; n < 2; n += 1) {
    figures(app, '3.600.000 đ', '3.000.000 đ', ['250.000 đ', '150.000 đ']);
    equal(row(app), null);
    equal(app.$('[data-part="paid-items"] [data-item="item-1"]').textContent, 'Khoản muốn mua400.000 đĐã thanh toán');
    app.reopen();
  }
});

uiTest('trả một phần: khoản chưa quá hạn có ghi chú tiến độ, chỉ còn nút thanh toán', async (app) => {
  await app.commit('400.000');
  await part(app, '150.000');
  equal(row(app).querySelector('.item-note').textContent, 'Đã chốt, đã trả 150.000 đ trên 400.000 đ');
  deepEqual([...row(app).querySelectorAll('button')].map((b) => b.textContent), ['Ghi nhận thanh toán']);
  equal(
    row(app).querySelector('button').getAttribute('aria-label'),
    'Ghi nhận thanh toán Khoản muốn mua, còn phải trả 250.000 đ',
  );
});

uiTest('trả một phần: số tiền sai báo lý do, khóa nút, sửa lại thì ghi được', async (app) => {
  await app.commit('400.000');
  const { writes } = app.storage;
  await ask(app);
  for (const [text, reason] of [
    ['', 'Nhập số tiền'], ['0', 'lớn hơn 0 đ'], ['-1', 'số nguyên dương'], ['1,5', 'số nguyên dương'],
    ['400.001', 'chỉ còn phải trả 400.000 đ'], ['1.000.000.001', 'quá lớn'],
  ]) {
    await app.fill('pay-amount', text);
    has(app.$('#pay-error').textContent, reason);
    equal(app.$('#pay-amount').getAttribute('aria-invalid'), 'true');
    equal(app.$('[data-action="pay-accept"]').disabled, true);
    await app.click('pay-accept');
    equal(app.dialog('pay').open, true);
  }
  equal(app.storage.writes, writes);
  await app.fill('pay-amount', '150.000');
  equal(app.$('#pay-error').textContent, '');
  equal(app.$('#pay-amount').getAttribute('aria-invalid'), 'false');
  await app.click('pay-accept');
  figures(app, '3.850.000 đ', '3.250.000 đ', ['150.000 đ']);
});

for (const [label, close] of [
  ['Hủy', (app) => app.$('[data-action="pay-cancel"]').click()],
  ['Escape', (app) => app.dialog('pay').close()],
]) {
  uiTest(`trả một phần, ${label} sau khi nhập: không ghi, lần mở sau điền lại từ đầu`, async (app) => {
    await app.commit('400.000');
    const { writes } = app.storage;
    await ask(app);
    await app.fill('pay-amount', '150.000');
    close(app);
    await tick();
    figures(app, '4.000.000 đ', '3.400.000 đ', []);
    equal(app.storage.writes, writes);
    equal(document.activeElement, app.$('[data-pay="item-1"]'));
    await ask(app);
    equal(app.$('#pay-amount').value, '400.000');
    equal(app.$('[data-action="pay-accept"]').disabled, false);
  });
}

uiTest('trả một phần: hai lần riêng cùng số tiền, mỗi lần một giao dịch', async (app) => {
  await app.commit('400.000');
  await part(app, '150.000');
  await part(app, '150.000');
  figures(app, '3.700.000 đ', '3.100.000 đ', ['150.000 đ', '150.000 đ']);
});

uiTest('trả một phần: thiếu số dư báo lý do, nhập đúng số dư thì ghi được', async (app) => {
  await app.commit('400.000');
  await app.go('settings');
  await app.fill('settings-balance', '100.000');
  await app.click('settings-save');
  await app.go('overview');
  await ask(app);
  has(app.$('#pay-error').textContent, 'Số dư trong app chỉ còn 100.000 đ');
  equal(app.$('[data-action="pay-accept"]').disabled, true);
  await app.fill('pay-amount', '100.000');
  await app.click('pay-accept');
  equal(app.main('balance'), '0 đ');
  deepEqual(history(app), ['100.000 đ']);
});

uiTest('trả một phần: tab khác vừa ghi thì báo xung đột, không ghi thêm', async (app) => {
  await app.commit('400.000');
  await ask(app);
  await app.fill('pay-amount', '250.000');
  const other = app.newStore();
  other.recordPayment(other.startPayment('item-1').request, '150.000');
  const { writes } = app.storage;
  await app.click('pay-accept');
  equal(app.dialog('pay').open, false);
  has(app.main('notices'), 'Kế hoạch đã thay đổi');
  figures(app, '4.000.000 đ', '3.400.000 đ', []);
  equal(app.storage.writes, writes);
  app.$('main [data-action="reload"]').click();
  await tick();
  figures(app, '3.850.000 đ', '3.250.000 đ', ['150.000 đ']);
});

uiTest('trả một phần: không lưu được thì báo rõ và nêu phần còn lại', async (app) => {
  await app.commit('400.000');
  app.storage.failWrite = true;
  await part(app, '150.000');
  has(app.main('message'), '150.000 đ trong phiên này. Thay đổi này chưa lưu được để mở lại. Còn phải trả 250.000 đ.');
  has(app.main('notices'), 'chưa được lưu để mở lại');
  app.reopen();
  figures(app, '4.000.000 đ', '3.400.000 đ', []);
});

uiTest('trả một phần: sự kiện close đến muộn của lần trước không hủy lần mở mới', async (app) => {
  await app.commit('400.000');
  await ask(app);
  app.dialog('pay').close();
  app.$('[data-pay="item-1"]').click();
  await tick();
  // Lần đóng trước đã phát close sau khi hộp mở lại.
  app.dialog('pay').dispatchEvent(new Event('close'));
  await app.fill('pay-amount', '150.000');
  await app.click('pay-accept');
  figures(app, '3.850.000 đ', '3.250.000 đ', ['150.000 đ']);
});

uiTest('trả một phần: cú bấm nối tiếp không xác nhận và không mở thêm lần mới', async (app) => {
  await app.commit('400.000');
  const follow = () => new MouseEvent('click', { bubbles: true, detail: 2 });
  app.$('[data-pay="item-1"]').dispatchEvent(follow());
  equal(app.dialog('pay').open, false);
  await ask(app);
  app.$('[data-action="pay-accept"]').dispatchEvent(follow());
  equal(app.dialog('pay').open, true);
  figures(app, '4.000.000 đ', '3.400.000 đ', []);
  app.$('[data-action="pay-accept"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await tick();
  figures(app, '3.600.000 đ', '3.000.000 đ', ['400.000 đ']);
});

uiTest('khoản giá 0 đ không có nút thanh toán, vẫn sửa và xóa được', async (app) => {
  await app.commit('0');
  deepEqual([...row(app).querySelectorAll('button')].map((b) => b.textContent), ['Sửa', 'Xóa']);
});
