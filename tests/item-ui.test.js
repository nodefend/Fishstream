import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const itemNames = ({ $ }) => [...$('[data-part="items"]').querySelectorAll('.item-name')].map((n) => n.textContent);
const askRemove = async ({ $ }, id) => { $(`[data-remove="${id}"]`).click(); await tick(); };
const remove = async (app, id) => { await askRemove(app, id); await app.click('remove-accept'); };
const undoButton = ({ $ }) => $('[data-action="undo"]');

async function addThree(app) {
  for (const price of ['600.000', '400.000', '2.000']) await app.commit(price);
}

uiTest('khoản thêm có Sửa và Xóa, khoản của hồ sơ chỉ có Ghi nhận thanh toán', async (app) => {
  await app.commit('100.000');
  const row = app.$('[data-item="item-1"]');
  deepEqual([...row.querySelectorAll('button')].map((b) => b.textContent), ['Ghi nhận thanh toán', 'Sửa', 'Xóa']);
  equal(row.querySelector('[data-remove]').getAttribute('aria-label'), 'Xóa Khoản muốn mua, 100.000 đ');
  for (const id of ['rent', 'living']) {
    equal(app.$(`[data-item="${id}"] [data-edit]`), null);
    equal(app.$(`[data-item="${id}"] [data-remove]`), null);
    equal(app.$(`[data-item="${id}"] [data-pay]`).textContent, 'Ghi nhận thanh toán');
  }
});

uiTest('xóa khoản như ảnh: 4.002.000 còn 3.602.000, hoàn tác về 4.002.000', async (app) => {
  await addThree(app);
  equal(app.main('expected'), '4.002.000 đ');
  await remove(app, 'item-2');
  equal(app.main('expected'), '3.602.000 đ');
  equal(app.main('balance'), '4.000.000 đ');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 3']);
  equal(app.main('message'), 'Đã xóa Khoản muốn mua 2. Số dư thực tế không đổi.');
  equal(document.activeElement, undoButton(app));
  await app.click('undo');
  equal(app.main('expected'), '4.002.000 đ');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2', 'Khoản muốn mua 3']);
  equal(app.main('message'), 'Đã khôi phục Khoản muốn mua 2.');
  equal(undoButton(app), null);
  equal(document.activeElement, app.$('[data-edit="item-2"]'));
});

uiTest('bấm Xóa: hộp xác nhận có tên và số tiền, chưa xóa và chưa lưu', async (app) => {
  await addThree(app);
  const { writes } = app.storage;
  await askRemove(app, 'item-2');
  const box = app.dialog('remove');
  equal(box.open, true);
  equal(box.matches(':modal'), true);
  has(box.textContent, 'Khoản muốn mua 2: 400.000 đ');
  equal(document.activeElement, app.$('[data-action="remove-cancel"]'));
  equal(app.main('expected'), '4.002.000 đ');
  equal(itemNames(app).length, 5);
  equal(undoButton(app), null);
  equal(app.storage.writes, writes);
});

for (const [label, close] of [
  ['nút Hủy', (app) => app.$('[data-action="remove-cancel"]').click()],
  ['đóng hộp (Escape)', (app) => app.dialog('remove').close()],
]) {
  uiTest(`xác nhận xóa, ${label}: khoản còn nguyên, không lưu`, async (app) => {
    await addThree(app);
    const { writes } = app.storage;
    await askRemove(app, 'item-2');
    close(app);
    await tick();
    equal(app.dialog('remove').open, false);
    equal(app.main('expected'), '4.002.000 đ');
    deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2', 'Khoản muốn mua 3']);
    equal(undoButton(app), null);
    equal(app.storage.writes, writes);
    equal(document.activeElement, app.$('[data-remove="item-2"]'));
    app.reopen();
    equal(itemNames(app).length, 5);
  });
}

uiTest('xác nhận xóa: lưu đúng một lần, bấm đúp không xóa thêm', async (app) => {
  await addThree(app);
  const { writes } = app.storage;
  await askRemove(app, 'item-2');
  const accept = app.$('[data-action="remove-accept"]');
  accept.click();
  accept.click();
  await tick();
  equal(app.dialog('remove').open, false);
  equal(app.storage.writes, writes + 1);
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 3']);
  equal(app.main('message'), 'Đã xóa Khoản muốn mua 2. Số dư thực tế không đổi.');
  equal(document.activeElement, undoButton(app));
});

uiTest('hủy xóa khoản này rồi xóa khoản khác: hộp và kết quả theo khoản sau', async (app) => {
  await addThree(app);
  await askRemove(app, 'item-1');
  await app.click('remove-cancel');
  await askRemove(app, 'item-3');
  has(app.dialog('remove').textContent, 'Khoản muốn mua 3: 2.000 đ');
  equal(app.dialog('remove').textContent.includes('600.000'), false);
  await app.click('remove-accept');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2']);
});

uiTest('hủy lần xóa sau không làm mất Hoàn tác của lần xóa trước', async (app) => {
  await addThree(app);
  await remove(app, 'item-1');
  await askRemove(app, 'item-2');
  await app.click('remove-cancel');
  await app.click('undo');
  equal(app.main('expected'), '4.002.000 đ');
});

uiTest('hộp xác nhận xóa hiện tên và giá mới nhất sau khi sửa', async (app) => {
  await app.commit('100.000');
  await app.edit('item-1');
  await app.fill('trial-name', 'Giày');
  await app.type('250.000');
  await app.click('commit');
  await askRemove(app, 'item-1');
  has(app.dialog('remove').textContent, 'Giày: 250.000 đ');
});

uiTest('tải lại sau khi xóa: khoản vẫn mất, không còn nút Hoàn tác', async (app) => {
  await addThree(app);
  await remove(app, 'item-2');
  app.reopen();
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 3']);
  equal(undoButton(app), null);
});

for (const [label, act] of [
  ['thử khoản mới', async (app) => { await app.click('try'); await app.click('cancel'); }],
  ['sửa khoản khác', async (app) => { await app.edit('item-1'); await app.click('cancel'); }],
  ['chuyển trang', (app) => app.go('settings')],
  ['mở mục tiêu', async (app) => { await app.click('overview-goal'); await app.click('goal-cancel'); }],
]) {
  uiTest(`${label}: nút Hoàn tác biến mất`, async (app) => {
    await addThree(app);
    await remove(app, 'item-2');
    await act(app);
    equal(undoButton(app), null);
    equal(app.main('message').includes('Đã xóa'), false);
  });
}

uiTest('xóa khi tab khác đã lưu: không xóa, báo và tải được bản mới', async (app) => {
  await addThree(app);
  const other = app.newStore();
  other.startNewTrial({ name: 'Khoản tab khác', priceText: '1.000' });
  other.confirmCommit(other.requestCommit().confirmation);
  await remove(app, 'item-1');
  has(app.main('notices'), 'Kế hoạch đã thay đổi');
  equal(itemNames(app).length, 5);
  equal(undoButton(app), null);
  app.$('main [data-action="reload"]').click();
  await tick();
  has(itemNames(app).join('|'), 'Khoản tab khác');
});

uiTest('hoàn tác khi tab khác đã lưu: báo xung đột, bỏ nút Hoàn tác', async (app) => {
  await addThree(app);
  await remove(app, 'item-1');
  app.newStore().removeItem('item-2');
  await app.click('undo');
  has(app.main('notices'), 'Kế hoạch đã thay đổi');
  equal(undoButton(app), null);
});

uiTest('xóa khi không lưu được: báo rõ', async (app) => {
  await app.commit('100.000');
  app.storage.failWrite = true;
  await remove(app, 'item-1');
  has(app.main('message'), 'chưa lưu được để mở lại');
  has(app.main('notices'), 'chưa được lưu để mở lại');
  await app.click('undo');
  has(app.main('message'), 'Đã khôi phục Khoản muốn mua. Thay đổi này chưa lưu được');
});

uiTest('đặt tên khi thêm khoản', async (app) => {
  await app.click('try');
  equal(app.$('#trial-name').value, 'Khoản muốn mua');
  equal(document.activeElement, app.$('#trial-price'));
  await app.fill('trial-name', '  Tai nghe ');
  await app.type('100.000');
  await app.click('commit');
  deepEqual(itemNames(app).slice(2), ['Tai nghe']);
  app.reopen();
  deepEqual(itemNames(app).slice(2), ['Tai nghe']);
});

for (const blank of ['', '   ']) {
  uiTest(`khoản mới, tên trống ${JSON.stringify(blank)}: không lỗi, chốt bằng tên tự động`, async (app) => {
    await app.commit('600.000');
    await app.click('try');
    await app.type('50.000');
    await app.fill('trial-name', blank);
    equal(app.$('#trial-name-error').textContent, '');
    equal(app.$('#trial-name').getAttribute('aria-invalid'), 'false');
    equal(app.$('#trial-name').value, blank);
    equal(app.$('#trial-name-hint').textContent, 'Để trống thì dùng tên "Khoản muốn mua 2".');
    equal(app.$('#trial-name-hint').hidden, false);
    equal(app.$('[data-action="commit"]').disabled, false);
    await app.click('commit');
    deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2']);
    app.reopen();
    deepEqual(itemNames(app).slice(2), ['Khoản muốn mua', 'Khoản muốn mua 2']);
  });
}

uiTest('khoản mới tên trống mà thiếu tiền: cảnh báo hiện tên tự động', async (app) => {
  await app.click('try');
  await app.fill('trial-name', ' ');
  await app.type('800.000');
  await app.click('commit');
  equal(app.dialog('confirm').open, true);
  has(app.dialog('confirm').textContent, 'Khoản muốn mua: 800.000 đ');
  await app.click('accept');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua']);
});

uiTest('khoản mới tên trống rồi hủy: không lưu gì', async (app) => {
  await app.click('try');
  await app.fill('trial-name', '');
  await app.type('100.000');
  await app.click('cancel');
  equal(app.storage.writes, 0);
  equal(itemNames(app).length, 2);
});

uiTest('sửa khoản đã chốt, tên trống: báo lỗi, khóa Chốt, không có gợi ý tên tự động', async (app) => {
  await app.commit('100.000');
  await app.edit('item-1');
  for (const blank of ['', '   ']) {
    await app.fill('trial-name', blank);
    has(app.$('#trial-name-error').textContent, 'Nhập tên');
    equal(app.$('#trial-name').getAttribute('aria-invalid'), 'true');
    equal(app.$('[data-action="commit"]').disabled, true);
    equal(app.$('#trial-name-hint').hidden, true);
  }
  await app.click('cancel');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua']);
});

uiTest('tên sai: hiện lỗi, khóa Chốt, kết quả và So sánh vẫn dùng được', async (app) => {
  await app.click('try');
  await app.type('800.000');
  for (const [text, message] of [['x'.repeat(61), '60 ký tự']]) {
    await app.fill('trial-name', text);
    has(app.$('#trial-name-error').textContent, message);
    equal(app.$('#trial-name').getAttribute('aria-invalid'), 'true');
    equal(app.$('[data-action="commit"]').disabled, true);
    equal(app.$('[data-action="compare"]').disabled, false);
    has(app.trialText(), 'Thiếu 100.000 đ dự phòng');
    equal(app.$('#trial-name').value, text);
  }
  await app.fill('trial-name', 'Tai nghe');
  equal(app.$('#trial-name-error').textContent, '');
  equal(app.$('[data-action="commit"]').disabled, false);
});

uiTest('giá sai và tên sai cùng lúc: sửa một ô vẫn khóa Chốt', async (app) => {
  await app.click('try');
  await app.fill('trial-name', 'x'.repeat(61));
  await app.type('100.000');
  equal(app.$('[data-action="commit"]').disabled, true);
  await app.fill('trial-name', 'Sách');
  await app.type('');
  equal(app.$('[data-action="commit"]').disabled, true);
  await app.type('100.000');
  equal(app.$('[data-action="commit"]').disabled, false);
});

uiTest('đổi tên khoản đang thiếu tiền: không có hộp cảnh báo', async (app) => {
  await app.commit('1.200.000');
  await app.edit('item-1');
  equal(app.$('#trial-name').value, 'Khoản muốn mua');
  await app.fill('trial-name', 'Laptop');
  await app.click('commit');
  equal(app.dialog('confirm').open, false);
  equal(app.dialog('trial').open, false);
  deepEqual(itemNames(app).slice(2), ['Laptop']);
  equal(app.main('expected'), '4.200.000 đ');
});

uiTest('đổi cả tên và giá: vẫn cảnh báo, tên mới hiện trong cảnh báo', async (app) => {
  await app.commit('800.000');
  await app.edit('item-1');
  await app.fill('trial-name', 'Laptop');
  await app.type('1.200.000');
  await app.click('commit');
  equal(app.dialog('confirm').open, true);
  has(app.dialog('confirm').textContent, 'Laptop: 1.200.000 đ');
  await app.click('reject');
  equal(app.$('#trial-name').value, 'Laptop');
  await app.click('cancel');
  deepEqual(itemNames(app).slice(2), ['Khoản muốn mua']);
});

uiTest('tên có ký tự HTML hiện như chữ thường', async (app) => {
  const name = '<img src=x onerror=alert(1)>';
  await app.click('try');
  await app.fill('trial-name', name);
  await app.type('100.000');
  await app.click('commit');
  deepEqual(itemNames(app).slice(2), [name]);
  await remove(app, 'item-1');
  has(app.main('message'), name);
  has(app.dialog('remove').textContent, name);
  equal(app.$('img[src="x"], [onerror]'), null);
});

uiTest('tên tự đặt không trùng khoản đang có sau khi xóa', async (app) => {
  await addThree(app);
  await remove(app, 'item-1');
  await app.click('try');
  equal(app.$('#trial-name').value, 'Khoản muốn mua');
  await app.click('cancel');
  await remove(app, 'item-3');
  await app.commit('1.000');
  await app.click('try');
  equal(app.$('#trial-name').value, 'Khoản muốn mua 3');
});

uiTest('So sánh hiện theo giá, không phụ thuộc tên', async (app) => {
  await app.click('try');
  await app.fill('trial-name', 'Tai nghe');
  await app.type('800.000');
  await app.click('compare');
  has(app.$('[data-part="cards"]').textContent, 'Mua với giá 800.000 đ');
});
