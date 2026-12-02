import { deepEqual, equal } from './harness.js';
import { has, uiTest } from './ui-helper.js';

async function openTrial(app) {
  await app.go('menu');
  app.$('[data-tool="trial7"]').click();
}

async function tryBudget(app, limit, startDate) {
  await app.fill('trial7-limit', limit);
  await app.fill('trial7-start', startDate);
  await app.click('trial7-try');
}

async function logFood(app, { name, amount, date }) {
  await app.click('food-entry');
  await app.fill('food-name', name);
  await app.fill('food-amount', amount);
  await app.fill('food-date', date);
  await app.click('food-confirm');
}

function transactionIds(app, attribute) {
  return [...app.$(`ul:has([data-${attribute}])`).querySelectorAll(`[data-${attribute}]`)]
    .map((node) => node.getAttribute(`data-${attribute}`));
}

uiTest('ngân sách 7 ngày: dùng chung sổ với Thực đơn, đối chiếu hai đầu kỳ và thử lại hạn mức', async (app) => {
  await app.go('menu');
  equal(app.$('[data-nav="menu"]').textContent, 'Công cụ');
  equal(app.$('[data-tool="menu"]').getAttribute('aria-current'), 'page');
  await app.fill('menu-start', '2026-12-18');
  await app.fill('menu-days', '7');
  await app.click('menu-create');
  await app.click('meal-eaten');
  await app.fill('food-amount', '200.000');
  await app.click('food-confirm');
  await app.go('history');
  await logFood(app, { name: 'Thực phẩm ngày 7', amount: '250.000', date: '2026-12-24' });
  await logFood(app, { name: 'Chi trước kỳ', amount: '10.000', date: '2026-12-17' });
  await logFood(app, { name: 'Chi sau kỳ', amount: '15.000', date: '2026-12-25' });
  await app.go('overview');
  await app.commit('100.000');
  app.$('[data-pay]:not([data-pay="rent"]):not([data-pay="living"])').click();
  await app.click('pay-accept');
  await app.go('history');
  const historyIds = transactionIds(app, 'transaction');
  const before = app.state().plan;
  const writes = app.storage.writes;
  const saved = [...app.storage.data];
  equal(historyIds.length, 5);
  const [meal, last] = before.transactions;
  equal(meal.mealId, app.state().menu.meals[0].id);

  await openTrial(app);
  equal(app.$('[data-tool="trial7"]').getAttribute('aria-current'), 'page');
  equal(document.activeElement.textContent, 'Thử ngân sách 7 ngày');
  await tryBudget(app, '630.000', '2026-12-18');
  equal(app.main('trial7-period'), 'Từ 18/12/2026 đến 24/12/2026');
  equal(app.main('trial7-limit'), '630.000 đ');
  equal(app.main('trial7-spent'), '450.000 đ');
  equal(app.main('trial7-result'), 'Còn 180.000 đ');
  equal(app.main('trial7-status'), 'Còn trong hạn mức');
  equal(app.main('trial7-progress'), 'Ngày 5 trên 7');
  equal(app.main('trial7-days-left'), 'Còn 2 ngày sau hôm nay.');
  has(app.main('trial7-per-day'), '90.000 đ/ngày');
  await app.click('trial7-view-transactions');
  equal(app.$('[data-action="trial7-view-transactions"]').parentElement.open, true);
  deepEqual(transactionIds(app, 'trial7-transaction'), [last.id, meal.id]);
  has(app.main('trial7-transactions'), '200.000 đ');
  has(app.main('trial7-transactions'), '250.000 đ');

  await app.fill('trial7-limit', '400.000');
  equal(app.$('[data-part="trial7-results"]').hidden, true);
  await app.click('trial7-try');
  equal(app.main('trial7-spent'), '450.000 đ');
  equal(app.main('trial7-result'), 'Vượt 50.000 đ');
  equal(app.main('trial7-status'), 'Vượt hạn mức');
  deepEqual(transactionIds(app, 'trial7-transaction'), [last.id, meal.id]);

  await app.go('history');
  deepEqual(transactionIds(app, 'transaction'), historyIds);
  deepEqual(app.state().plan, before);
  equal(app.storage.writes, writes);
  deepEqual([...app.storage.data], saved);
  await openTrial(app);
  equal(app.$('#trial7-limit').value, '');
  equal(app.$('[data-part="trial7-results"]').hidden, true);
  await tryBudget(app, '630.000', '2026-12-18');
  app.reopen();
  equal(app.main('balance'), '3.425.000 đ');
  deepEqual(app.state().plan, before);
  deepEqual([...app.storage.data], saved);
  equal(app.storage.writes, writes);
  await openTrial(app);
  equal(app.$('#trial7-start').value, '');
  equal(app.$('[data-part="trial7-results"]').hidden, true);
});

uiTest('ngân sách 7 ngày: kỳ chưa bắt đầu, kỳ trống, kỳ kết thúc và hạn mức 0 hoặc vừa đủ', async (app) => {
  await app.go('history');
  await logFood(app, { name: 'Mua thực phẩm', amount: '100.000', date: '2026-12-14' });
  await openTrial(app);
  await tryBudget(app, '0', '2026-12-23');
  equal(app.main('trial7-progress'), 'Kỳ chưa bắt đầu');
  equal(app.main('trial7-days-left'), 'Còn 7 ngày trong kỳ.');
  equal(app.main('trial7-spent'), '0 đ');
  equal(app.main('trial7-result'), 'Còn 0 đ');
  await app.click('trial7-view-transactions');
  has(app.$('[data-action="trial7-view-transactions"]').parentElement.textContent, 'Chưa có giao dịch');
  await tryBudget(app, '100.000', '2026-12-14');
  equal(app.main('trial7-progress'), 'Kỳ đã kết thúc');
  equal(app.main('trial7-days-left'), 'Kết quả tính cho cả kỳ.');
  equal(app.main('trial7-spent'), '100.000 đ');
  equal(app.main('trial7-result'), 'Còn 0 đ');
  equal(app.main('trial7-status'), 'Còn trong hạn mức');
  equal(app.$('[data-part="trial7-per-day"]').hidden, true);
  await tryBudget(app, '0', '2026-12-14');
  equal(app.main('trial7-result'), 'Vượt 100.000 đ');
});

uiTest('ngân sách 7 ngày: báo lỗi số tiền âm, ngày trống và ngày không lập đủ kỳ', async (app) => {
  await openTrial(app);
  await tryBudget(app, '-1', '');
  equal(app.$('#trial7-limit-error').textContent, 'Hạn mức không được âm.');
  equal(app.$('#trial7-start-error').textContent, 'Nhập ngày bắt đầu.');
  equal(app.$('#trial7-limit').getAttribute('aria-invalid'), 'true');
  equal(app.$('#trial7-start').getAttribute('aria-invalid'), 'true');
  equal(document.activeElement, app.$('#trial7-limit'));
  await tryBudget(app, '630.000', '9999-12-31');
  has(app.$('#trial7-start-error').textContent, 'ngày bắt đầu hợp lệ');
  equal(document.activeElement, app.$('#trial7-start'));
  equal(app.$('[data-part="trial7-results"]').hidden, true);
  await tryBudget(app, '630.000', '2026-12-18');
  equal(app.$('#trial7-start').getAttribute('aria-invalid'), 'false');
  equal(document.activeElement, app.$('[data-part="trial7-result"]'));
  equal(app.storage.writes, 0);
});
