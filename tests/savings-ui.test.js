import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

const cells = ($, id) => [...$(`[data-method="${id}"]`).querySelectorAll('td')].map((td) => td.textContent);

async function openCase(app, option = 'keep', { target = '300.000.000', saved = '16.000.000', deadline = '12' } = {}) {
  await app.click(app.state().goal ? 'goal' : 'overview-goal');
  await app.fill('goal-target', target);
  await app.fill('goal-saved', saved);
  await app.fill('goal-deadline', deadline);
  await app.click('simulate');
  app.$(`[data-savings="${option}"]`).click();
  await tick();
}

uiTest('gửi tiết kiệm: mỗi phương án có một nút', async ({ click, $ }) => {
  await click('overview-goal');
  await click('simulate');
  for (const id of ['keep', 'cut-dining', 'cut-all']) {
    equal($(`[data-option="${id}"] [data-savings]`).textContent, 'So sánh khi gửi tiết kiệm');
  }
});

uiTest('gửi tiết kiệm: mở ra tự lấy số liệu, mặc định 0%', async (app) => {
  await openCase(app);
  equal(app.$('#savings-rate').value, '0');
  equal(document.activeElement, app.$('#savings-rate'));
  const inputs = app.$('[data-part="savings-input"]').textContent;
  for (const part of ['Mục tiêu 300.000.000 đ', 'Đã dành 16.000.000 đ', 'Góp 2.000.000 đ', '12 tháng']) has(inputs, part);
  for (const id of ['none', 'simple', 'compound']) {
    deepEqual(cells(app.$, id), ['40.000.000 đ', '0 đ', '40.000.000 đ', '260.000.000 đ', 'Tháng 142']);
  }
  has(app.dialog('savings').textContent, 'mô phỏng theo lãi suất cố định do bạn nhập');
});

uiTest('gửi tiết kiệm: 6% ra đúng ca nghiệm thu, đổi về 0% như cũ', async (app) => {
  await openCase(app);
  await app.fill('savings-rate', '6');
  deepEqual(cells(app.$, 'none'), ['40.000.000 đ', '0 đ', '40.000.000 đ', '260.000.000 đ', 'Tháng 142']);
  deepEqual(cells(app.$, 'simple'), ['40.000.000 đ', '1.620.000 đ', '41.620.000 đ', '258.380.000 đ', 'Tháng 109']);
  deepEqual(cells(app.$, 'compound'), ['40.000.000 đ', '1.657.970 đ', '41.657.970 đ', '258.342.030 đ', 'Tháng 105']);
  equal(app.$('[data-part="savings-advantage"]').textContent, 'Sau 12 tháng, lãi kép hơn lãi đơn 37.970 đ.');
  await app.fill('savings-rate', '0');
  for (const id of ['none', 'simple', 'compound']) {
    deepEqual(cells(app.$, id), ['40.000.000 đ', '0 đ', '40.000.000 đ', '260.000.000 đ', 'Tháng 142']);
  }
});

uiTest('gửi tiết kiệm: lãi suất sai hiện lỗi, ẩn kết quả cũ', async (app) => {
  await openCase(app);
  for (const [text, message] of [
    ['', 'Nhập lãi suất'], ['-1', 'không được âm'], ['abc', 'Chưa đúng'], ['6%', 'Chưa đúng'], ['101', '100%/năm'],
  ]) {
    await app.fill('savings-rate', text);
    has(app.$('#savings-rate-error').textContent, message);
    equal(app.$('#savings-rate').getAttribute('aria-invalid'), 'true');
    equal(app.$('.compare-table').hidden, true);
    equal(app.$('[data-part="savings-rows"]').children.length, 0);
    equal(app.$('[data-part="savings-advantage"]').textContent, '');
    await app.fill('savings-rate', '6,0');
    equal(app.$('#savings-rate-error').textContent, '');
    equal(app.$('.compare-table').hidden, false);
  }
});

uiTest('gửi tiết kiệm: đóng không đổi gì, mở lại về 0% và đúng phương án', async (app) => {
  await app.commitGoal('cut-all');
  await openCase(app);
  const before = app.state();
  const writes = app.storage.writes;
  await app.fill('savings-rate', '6');
  await app.click('savings-close');
  equal(app.dialog('savings').open, false);
  equal(app.dialog('goal-compare').open, true);
  deepEqual(app.state(), before);
  equal(app.storage.writes, writes);
  app.$('[data-savings="cut-all"]').click();
  await tick();
  equal(app.$('#savings-rate').value, '0');
  has(app.$('[data-part="savings-input"]').textContent, 'Góp 3.000.000 đ');
  app.dialog('savings').close();
  await tick();
  app.dialog('goal').close();
  await tick();
  has(app.main('goal-time'), '8 tháng');
  equal(app.main('goal-saved'), '6.000.000 đ');
  equal(app.main('balance'), '4.000.000 đ');
  equal(app.main('reserve'), '300.000 đ');
  equal(app.storage.writes, writes);
});

uiTest('gửi tiết kiệm: sau khi xem vẫn chốt lộ trình như thường', async (app) => {
  await app.click('overview-goal');
  await app.click('simulate');
  app.$('[data-savings="cut-all"]').click();
  await tick();
  await app.fill('savings-rate', '12');
  await app.click('savings-close');
  await app.select('cut-all');
  await app.click('goal-commit');
  has(app.main('goal-time'), '8 tháng');
  equal(app.main('goal-saving'), 'Dành 3.000.000 đ/tháng');
});

uiTest('gửi tiết kiệm: không đặt hạn', async (app) => {
  await openCase(app, 'keep', { deadline: '' });
  has(app.$('[data-part="savings-input"]').textContent, 'Chưa đặt hạn');
  deepEqual(cells(app.$, 'none'), ['Chưa đặt hạn', 'Chưa đặt hạn', 'Chưa đặt hạn', 'Chưa đặt hạn', 'Tháng 142']);
  equal(app.$('[data-part="savings-advantage"]').textContent, '');
});

uiTest('gửi tiết kiệm: số vượt phạm vi hiện chữ, không hiện Infinity', async (app) => {
  await openCase(app, 'keep', { target: '1.000.000.000', saved: '999.999.999', deadline: '600' });
  await app.fill('savings-rate', '100');
  const compound = cells(app.$, 'compound');
  equal(compound[1], 'Vượt phạm vi hiển thị');
  equal(compound[2], 'Vượt phạm vi hiển thị');
  equal(compound[3], '0 đ');
  equal(/Infinity|NaN|null/.test(app.dialog('savings').textContent), false);
});
