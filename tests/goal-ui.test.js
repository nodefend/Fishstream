import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const cardTexts = ($) => [...$('[data-part="goal-cards"]').children].map((card) => card.textContent);

uiTest('menu chuyển giữa Tổng quan, Mục tiêu và Thiết lập', async ({ go, $ }) => {
  const visible = () => [...$('main').querySelectorAll('.page')].filter(({ hidden }) => !hidden)
    .map((page) => page.querySelector('h1').textContent);
  deepEqual(visible(), ['Kế hoạch tháng']);
  await go('goal');
  deepEqual(visible(), ['Mục tiêu']);
  equal($('[data-nav="goal"]').getAttribute('aria-current'), 'page');
  equal($('[data-nav="overview"]').hasAttribute('aria-current'), false);
  await go('settings');
  deepEqual(visible(), ['Thiết lập']);
});

uiTest('mục tiêu: biểu mẫu nêu còn thiếu, cần dành và cần dành thêm', async ({ click, $, dialog }) => {
  await click('overview-goal');
  equal(dialog('goal').open, true);
  const summary = $('[data-part="goal-summary"]').textContent;
  has(summary, 'Còn cần tích lũy 24.000.000 đ');
  has(summary, 'Để đủ trong 8 tháng cần dành 3.000.000 đ/tháng');
  has(summary, 'cho phép dành 2.000.000 đ/tháng');
  has(summary, 'Cần dành thêm 1.000.000 đ/tháng');
});

uiTest('mục tiêu: So sánh hiện đủ ba lộ trình 12, 10, 8 tháng', async ({ click, $ }) => {
  await click('overview-goal');
  await click('simulate');
  const [keep, dining, all] = cardTexts($);
  for (const part of ['Giữ mức chi hiện tại', 'Dành 2.000.000 đ/tháng', 'sau 12 tháng', 'Muộn 4 tháng',
    'còn thiếu 8.000.000 đ', 'Không cần giảm']) has(keep, part);
  for (const part of ['Giảm 400.000 đ/tháng', 'Dành 2.400.000 đ/tháng', 'sau 10 tháng', 'Muộn 2 tháng',
    'còn thiếu 4.800.000 đ', 'Ăn ngoài tùy chọn: từ 900.000 đ còn tối đa 500.000 đ']) has(dining, part);
  for (const part of ['Giảm 1.000.000 đ/tháng', 'Dành 3.000.000 đ/tháng', 'sau 8 tháng', 'Đúng hạn',
    'tối đa 500.000 đ', 'tối đa 300.000 đ', 'tối đa 200.000 đ']) has(all, part);
});

uiTest('mục tiêu: So sánh và xem trước mở ra từ đầu màn', async ({ click, select, dialog, $ }) => {
  await click('overview-goal');
  await click('simulate');
  equal(dialog('goal-compare').scrollTop, 0);
  equal(document.activeElement, $('#goal-compare-title'));
  await select('cut-all');
  equal(dialog('goal-preview').scrollTop, 0);
  equal(document.activeElement, $('#goal-preview-title'));
});

uiTest('mục tiêu: xem trước chênh lệch, chốt, mở lại vẫn còn', async (app) => {
  const { click, select, $, dialog, main, go, storage } = app;
  await click('overview-goal');
  await click('simulate');
  await select('cut-all');
  const preview = $('[data-part="goal-preview"]').textContent;
  for (const part of ['Hiện dành được 2.000.000 đ/tháng. Sau điều chỉnh dành 3.000.000 đ/tháng',
    'Tháng 1: 9.000.000 đ', 'Tháng 4: 18.000.000 đ', 'Tháng 8: 30.000.000 đ',
    'Số dư và số đã dành thực tế không đổi', 'sau mỗi lần nhận thu nhập']) has(preview, part);
  equal(storage.writes, 0);
  await click('goal-commit');
  for (const name of ['goal', 'goal-compare', 'goal-preview']) equal(dialog(name).open, false, name);
  has(main('message'), 'Đã chốt và lưu lộ trình');
  for (let round = 0; round < 2; round += 1) {
    equal(main('goal-name'), 'Mua xe');
    equal(main('goal-saved'), '6.000.000 đ');
    equal(main('goal-saving'), 'Dành 3.000.000 đ/tháng');
    has(main('goal-time'), '8 tháng');
    equal($('main [data-part="goal-cuts"]').children.length, 3);
    equal($('main [data-part="goal-milestones"]').children.length, 3);
    equal(main('balance'), '4.000.000 đ');
    equal(main('expected'), '3.000.000 đ');
    equal(main('per-day'), '70.000 đ/ngày');
    app.reopen();
    await go('goal');
  }
  equal($('[data-action="goal"]').textContent, 'Thử lộ trình khác');
});

uiTest('mục tiêu: sau khi chốt, nút ở Tổng quan mở trang Mục tiêu', async (app) => {
  await app.commitGoal('cut-all');
  await app.go('overview');
  equal(app.$('[data-action="overview-goal"]').textContent, 'Xem mục tiêu');
  await app.click('overview-goal');
  equal(app.$('[data-nav="goal"]').getAttribute('aria-current'), 'page');
  equal(app.dialog('goal').open, false);
});

for (const [label, close] of [
  ['nút Hủy', (app) => app.click('goal-cancel')],
  ['đóng hộp thoại', async (app) => { app.dialog('goal').close(); await tick(); }],
]) {
  uiTest(`mục tiêu: ${label} bỏ nháp, không lưu`, async (app) => {
    await app.click('overview-goal');
    await app.fill('goal-target', '40.000.000');
    await close(app);
    equal(app.state().goalDraft, null);
    equal(app.state().goal, null);
    equal(app.storage.writes, 0);
    equal(document.activeElement, app.$('[data-action="goal"]'));
    await app.click('goal');
    equal(app.$('#goal-target').value, '30.000.000');
  });
}

uiTest('mục tiêu: đóng xem trước và So sánh chỉ lùi một bước', async ({ click, select, dialog, state, storage }) => {
  await click('overview-goal');
  await click('simulate');
  await select('keep');
  dialog('goal-preview').close();
  await tick();
  equal(dialog('goal-compare').open, true);
  dialog('goal-compare').close();
  await tick();
  equal(dialog('goal').open, true);
  equal(state().goalDraft !== null, true);
  equal(storage.writes, 0);
});

uiTest('mục tiêu: ô sai hiện lỗi, ẩn kết quả, khóa mô phỏng', async ({ click, fill, $ }) => {
  await click('overview-goal');
  for (const [field, good, bad, message] of [
    ['name', 'Mua xe', ' ', 'Nhập tên'], ['target', '30.000.000', '', 'trống'],
    ['target', '30.000.000', '0', 'lớn hơn 0'], ['target', '30.000.000', 'abc', 'Chưa đúng'],
    ['saved', '6.000.000', '-1', 'Chưa đúng'], ['deadline', '8', '0', 'từ 1'],
    ['deadline', '8', '601', '600 tháng'],
  ]) {
    await fill(`goal-${field}`, bad);
    has($(`#goal-${field}-error`).textContent, message);
    equal($(`#goal-${field}`).getAttribute('aria-invalid'), 'true');
    equal($('[data-action="simulate"]').disabled, true);
    equal($('[data-part="goal-summary"]').textContent, '');
    await fill(`goal-${field}`, good);
    equal($('[data-action="simulate"]').disabled, false);
    equal($(`#goal-${field}-error`).textContent, '');
  }
});

uiTest('mục tiêu: đã đủ tiền thì không mô phỏng', async ({ click, fill, $ }) => {
  await click('overview-goal');
  await fill('goal-saved', '30.000.000');
  has($('[data-part="goal-summary"]').textContent, 'đã đủ tiền');
  equal($('[data-action="simulate"]').disabled, true);
});

uiTest('mục tiêu: không hạn và kỳ cuối lẻ', async ({ click, fill, $ }) => {
  await click('overview-goal');
  await fill('goal-deadline', '');
  await fill('goal-target', '31.000.000');
  await click('simulate');
  const [keep] = cardTexts($);
  has(keep, 'sau 13 tháng');
  has(keep, 'Tháng cuối chỉ cần 1.000.000 đ');
  equal(keep.includes('Muộn'), false);
});

uiTest('mục tiêu: không lưu được thì báo rõ', async (app) => {
  app.storage.failWrite = true;
  await app.commitGoal('cut-all');
  has(app.main('message'), 'chưa lưu được để mở lại');
  has(app.main('notices'), 'chưa được lưu để mở lại');
});

uiTest('mục tiêu: conflict giữ nháp, báo và tải được bản mới', async (app) => {
  await app.click('overview-goal');
  await app.click('simulate');
  await app.select('cut-all');
  const other = app.newStore();
  other.startGoalDraft();
  other.selectGoalOption('keep');
  other.commitGoal();
  await app.click('goal-commit');
  equal(app.dialog('goal').open, true);
  equal(app.dialog('goal-preview').open, false);
  const notice = app.dialog('goal').querySelector('[data-part="notices"]');
  has(notice.textContent, 'Kế hoạch đã thay đổi');
  has(notice.textContent, 'bỏ bản nháp');
  notice.querySelector('[data-action="reload"]').click();
  await tick();
  equal(app.dialog('goal').open, false);
  has(app.main('goal-time'), '12 tháng');
  equal(app.main('notices'), '');
});

uiTest('thiết lập: xem trước, lưu, mở lại, Tổng quan cập nhật', async (app) => {
  await app.go('settings');
  equal(app.$('#settings-balance').value, '4.000.000');
  equal(app.$('#settings-reserve').value, '300.000');
  await app.fill('settings-balance', '5.000.000');
  await app.fill('settings-reserve', '500.000');
  equal(app.main('settings-per-day'), '150.000 đ/ngày');
  equal(app.main('per-day'), '70.000 đ/ngày');
  equal(app.storage.writes, 0);
  await app.click('settings-save');
  has(app.main('message'), 'Đã lưu số dư và quỹ dự phòng');
  for (let round = 0; round < 2; round += 1) {
    equal(app.main('balance'), '5.000.000 đ');
    equal(app.main('reserve'), '500.000 đ');
    equal(app.main('per-day'), '150.000 đ/ngày');
    app.reopen();
  }
});

uiTest('thiết lập: ô sai khóa lưu và ẩn kết quả; rời trang bỏ số chưa lưu', async ({ go, fill, $ }) => {
  await go('settings');
  for (const text of ['', 'abc', '-1', '1.000.000.001']) {
    await fill('settings-balance', text);
    equal($('[data-action="settings-save"]').disabled, true);
    equal($('section[aria-label="Kết quả với số đang nhập"]').hidden, true);
    equal($('#settings-balance-error').textContent === '', false);
  }
  await go('overview');
  await go('settings');
  equal($('#settings-balance').value, '4.000.000');
  equal($('[data-action="settings-save"]').disabled, false);
});

uiTest('thiết lập: lộ trình không đổi khi sửa số dư và dự phòng', async (app) => {
  await app.commitGoal('cut-all');
  const before = app.main('goal');
  await app.go('settings');
  await app.fill('settings-balance', '1.000.000');
  await app.fill('settings-reserve', '0');
  await app.click('settings-save');
  equal(app.main('goal'), before);
});

uiTest('thiết lập: conflict báo và tải được bản mới', async (app) => {
  await app.go('settings');
  app.newStore().saveSettings({ balanceText: '9.000.000', reserveText: '0' });
  await app.fill('settings-balance', '5.000.000');
  await app.click('settings-save');
  has(app.main('notices'), 'Kế hoạch đã thay đổi');
  equal(app.$('#settings-balance').value, '5.000.000');
  app.$('main [data-action="reload"]').click();
  await tick();
  equal(app.$('#settings-balance').value, '9.000.000');
  equal(app.main('notices'), '');
});

uiTest('thiết lập: không lưu được thì báo rõ', async (app) => {
  app.storage.failWrite = true;
  await app.go('settings');
  await app.fill('settings-balance', '5.000.000');
  await app.click('settings-save');
  has(app.main('message'), 'chưa lưu được để mở lại');
  has(app.main('notices'), 'chưa được lưu để mở lại');
});

uiTest('thử giá sau khi chốt lộ trình vẫn đúng các ca Chặng 1', async (app) => {
  await app.commitGoal('cut-all');
  await app.go('overview');
  await app.commit('800.000');
  equal(app.main('expected'), '3.800.000 đ');
  await app.edit('item-1');
  await app.type('1.200.000');
  await app.click('commit');
  await app.click('accept');
  app.reopen();
  equal(app.main('expected'), '4.200.000 đ');
  equal(app.main('balance'), '4.000.000 đ');
  equal(app.$('main [data-part="items"]').children.length, 3);
  await app.go('goal');
  has(app.main('goal-time'), '8 tháng');
});

uiTest('bản lưu Chặng 1 mở được, có sẵn khoản đã chốt', async (app) => {
  equal(app.main('expected'), '3.800.000 đ');
  equal(app.main('notices'), '');
  await app.commitGoal('cut-dining');
  app.reopen();
  equal(app.main('expected'), '3.800.000 đ');
  has(app.main('goal-time'), '10 tháng');
}, () => {
  const storage = createFakeStorage();
  const item = (id, name, amount, dueDate) => ({ id, name, amount, dueDate, status: 'confirmed' });
  storage.data.set('fishstream:v1:demo-student:2026-12-22', JSON.stringify({
    schemaVersion: 1,
    profileId: 'demo-student',
    stageId: '2026-12-22',
    plan: {
      profileId: 'demo-student', revision: 1, balance: 4_000_000, reserve: 300_000,
      asOf: '2026-12-22', periodEnd: '2026-12-31',
      plannedItems: [
        item('rent', 'Tiền trọ', 2_000_000, '2026-12-25'),
        item('living', 'Tiền ăn và sinh hoạt', 1_000_000, '2026-12-31'),
        item('old', 'Khoản muốn mua', 800_000, '2026-12-22'),
      ],
    },
  }));
  return { storage };
});
