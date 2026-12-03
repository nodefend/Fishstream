import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const askPay = async ({ $ }, id = 'item-1') => { $(`[data-pay="${id}"]`).click(); await tick(); };
const pay = async (app, id) => { await askPay(app, id); await app.click('pay-accept'); };
const names = ({ $ }, part) => [...$(`[data-part="${part}"]`).querySelectorAll('.item-name, .entry-name')].map((n) => n.textContent);
const history = ({ $ }) => [...$('[data-part="history"]').children];
const unpaid = (app) => {
  equal(app.main('balance'), '4.000.000 đ');
  equal(app.main('expected'), '3.400.000 đ');
  deepEqual(names(app, 'items').slice(2), ['Khoản muốn mua']);
  equal(history(app).length, 0);
};

uiTest('thanh toán: nút ở khoản đã chốt và ở tiền trọ, tiền ăn; nhãn nêu tên và số tiền', async (app) => {
  await app.commit('400.000');
  equal(app.$('[data-pay="item-1"]').textContent, 'Ghi nhận thanh toán');
  equal(
    app.$('[data-pay="item-1"]').getAttribute('aria-label'),
    'Ghi nhận thanh toán Khoản muốn mua, còn phải trả 400.000 đ',
  );
  // Tiền trọ, tiền ăn của hồ sơ chỉ có nút thanh toán, không có Sửa, Xóa.
  for (const id of ['rent', 'living']) {
    deepEqual([...app.$(`[data-item="${id}"]`).querySelectorAll('button')].map((b) => b.textContent), ['Ghi nhận thanh toán']);
  }
  equal(app.$('[data-part="paid-items"]').parentElement.hidden, true);
});

uiTest('thanh toán: hộp xác nhận có tên và số tiền, mở ra chưa ghi gì', async (app) => {
  await app.commit('400.000');
  const { writes } = app.storage;
  await askPay(app);
  equal(app.dialog('pay').matches(':modal'), true);
  equal(app.$('[data-part="pay-item"]').textContent, 'Khoản muốn mua');
  equal(app.$('[data-part="pay-paid"]').textContent, '0 đ');
  equal(app.$('[data-part="pay-remaining"]').textContent, '400.000 đ');
  equal(app.$('#pay-amount').value, '400.000');
  equal(app.$('[data-action="pay-accept"]').disabled, false);
  has(app.dialog('pay').textContent, 'App không chuyển tiền');
  equal(document.activeElement, app.$('#pay-amount'));
  equal(app.dialog('remove').open, false);
  unpaid(app);
  equal(app.storage.writes, writes);
});

for (const [label, close] of [
  ['Hủy', (app) => app.$('[data-action="pay-cancel"]').click()],
  ['Escape', (app) => app.dialog('pay').close()],
]) {
  uiTest(`thanh toán, ${label}: giữ nguyên dữ liệu, cả sau khi tải lại`, async (app) => {
    await app.commit('400.000');
    const { writes } = app.storage;
    await askPay(app);
    close(app);
    await tick();
    equal(app.dialog('pay').open, false);
    unpaid(app);
    equal(app.storage.writes, writes);
    equal(document.activeElement, app.$('[data-pay="item-1"]'));
    app.reopen();
    unpaid(app);
  });
}

uiTest('thanh toán 400.000: số dư, danh sách, trạng thái, lịch sử và tải lại khớp nhau', async (app) => {
  await app.commit('400.000');
  await pay(app);
  const check = () => {
    equal(app.main('balance'), '3.600.000 đ');
    equal(app.main('expected'), '3.000.000 đ');
    equal(names(app, 'items').length, 2);
    equal(app.$('[data-part="paid-items"]').parentElement.hidden, false);
    const paid = app.$('[data-part="paid-items"] [data-item="item-1"]');
    equal(paid.textContent, 'Khoản muốn mua400.000 đĐã thanh toán');
    equal(paid.querySelector('button'), null);
    equal(history(app).length, 1);
    equal(history(app)[0].dataset.plannedItem, 'item-1');
    // Dòng giao dịch còn hiệu lực có thêm nút Sửa và Đảo (mục 3.1).
    equal(history(app)[0].textContent, 'Khoản muốn mua400.000 đChi · Đã thanh toán · 22/12/2026SửaĐảo');
  };
  check();
  equal(app.main('message'), 'Đã ghi nhận thanh toán Khoản muốn mua: 400.000 đ.');
  equal(document.activeElement, app.$('[data-action="view-history"]'));
  app.reopen();
  check();
});

uiTest('khoản quá hạn trong bản lưu vẫn được tính cho đến khi ghi nhận trả đủ', async (app) => {
  await app.commit('400.000');
  const [key, raw] = app.storage.data.entries().next().value;
  const snapshot = JSON.parse(raw);
  snapshot.plan.plannedItems.find(({ id }) => id === 'item-1').dueDate = '2026-12-21';
  const overdueSave = JSON.stringify(snapshot);
  app.storage.data.set(key, overdueSave);
  app.reopen();

  equal(app.state().source, 'saved');
  equal(app.storage.data.get(key), overdueSave);
  unpaid(app);
  equal(app.$('[data-item="item-1"] .item-note').textContent, 'Quá hạn, chưa trả tiền');
  equal(app.main('per-day'), '30.000 đ/ngày');

  await pay(app);
  app.reopen();
  equal(app.main('balance'), '3.600.000 đ');
  equal(app.main('expected'), '3.000.000 đ');
  equal(app.main('per-day'), '30.000 đ/ngày');
  equal(app.$('[data-part="items"] [data-item="item-1"]'), null);
  equal(app.$('[data-part="paid-items"] [data-item="item-1"] .item-note').textContent, 'Đã thanh toán');
  deepEqual(history(app).map((entry) => entry.dataset.plannedItem), ['item-1']);
});

uiTest('thanh toán: bấm xác nhận liên tiếp chỉ ghi một lần', async (app) => {
  await app.commit('400.000');
  const { writes } = app.storage;
  await askPay(app);
  const accept = app.$('[data-action="pay-accept"]');
  for (let n = 0; n < 4; n += 1) accept.click();
  await tick();
  equal(app.main('balance'), '3.600.000 đ');
  equal(history(app).length, 1);
  equal(app.storage.writes, writes + 1);
  has(app.main('message'), 'Đã ghi nhận thanh toán');
});

uiTest('thanh toán: nút Xem lịch sử mở trang Lịch sử, mới nhất ở trên', async (app) => {
  await app.commit('400.000');
  await app.commit('100.000');
  await pay(app, 'item-1');
  await pay(app, 'item-2');
  deepEqual(names(app, 'history'), ['Khoản muốn mua 2', 'Khoản muốn mua']);
  await app.click('view-history');
  equal(app.$('[data-nav="history"]').getAttribute('aria-current'), 'page');
  equal(document.activeElement.textContent, 'Lịch sử');
  equal(app.main('message'), '');
  equal(app.$('[data-part="history"]').checkVisibility(), true);
});

uiTest('lịch sử trống: có câu báo, không có dòng nào', async (app) => {
  await app.go('history');
  equal(app.$('[data-part="history"]').hidden, true);
  const empty = app.$('[aria-label="Danh sách giao dịch"] p');
  equal(empty.textContent, 'Chưa có giao dịch nào.');
  equal(empty.hidden, false);
  await app.go('overview');
  await app.commit('400.000');
  await pay(app);
  equal(empty.hidden, true);
  equal(app.$('[data-part="history"]').hidden, false);
});

uiTest('thanh toán khi không lưu được: báo rõ chưa lưu', async (app) => {
  await app.commit('400.000');
  app.storage.failWrite = true;
  await pay(app);
  has(app.main('message'), 'trong phiên này. Thay đổi này chưa lưu được');
  has(app.main('notices'), 'chưa được lưu để mở lại');
  app.reopen();
  unpaid(app);
});

uiTest('thanh toán khi tab khác đã ghi nhận: báo xung đột, tải bản mới thấy đúng', async (app) => {
  await app.commit('400.000');
  const other = app.newStore();
  other.recordPayment(other.startPayment('item-1').request, '400.000');
  await pay(app);
  has(app.main('notices'), 'Kế hoạch đã thay đổi');
  unpaid(app);
  equal(app.main('message'), '');
  app.$('main [data-action="reload"]').click();
  await tick();
  equal(app.main('balance'), '3.600.000 đ');
  equal(history(app).length, 1);
});

uiTest('thanh toán khi số dư trong app thấp hơn: từ chối và nêu số', async (app) => {
  await app.commit('400.000');
  await app.go('settings');
  await app.fill('settings-balance', '300.000');
  await app.click('settings-save');
  await app.go('overview');
  await pay(app);
  has(app.$('#pay-error').textContent, 'Số dư trong app chỉ còn 300.000 đ');
  equal(app.$('[data-action="pay-accept"]').disabled, true);
  await app.click('pay-cancel');
  equal(app.main('balance'), '300.000 đ');
  equal(history(app).length, 0);
  equal(document.activeElement, app.$('[data-pay="item-1"]'));
});

uiTest('thanh toán: Thiết lập hiện số dư mới, lưu lại không trừ lần nữa', async (app) => {
  await app.commit('400.000');
  await pay(app);
  await app.go('settings');
  equal(app.$('#settings-balance').value, '3.600.000');
  await app.click('settings-save');
  app.reopen();
  equal(app.main('balance'), '3.600.000 đ');
  equal(history(app).length, 1);
});

uiTest('thanh toán: tên có ký tự HTML hiện như chữ thường', async (app) => {
  const name = '<img src=x onerror=alert(1)>';
  await app.click('try');
  await app.fill('trial-name', name);
  await app.type('100.000');
  await app.click('commit');
  await pay(app);
  deepEqual(names(app, 'history'), [name]);
  deepEqual(names(app, 'paid-items'), [name]);
  equal(app.$('img[src="x"], [onerror]'), null);
});

uiTest('khoản đã trả: tên tự động của khoản mới không trùng', async (app) => {
  await app.commit('400.000');
  await pay(app);
  await app.click('try');
  equal(app.$('#trial-name').value, 'Khoản muốn mua 2');
});
