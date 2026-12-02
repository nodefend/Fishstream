import { calculateTrial7 } from '../src/core/trial7.js';
import { deepEqual, equal } from './harness.js';
import { has, tick, uiTest } from './ui-helper.js';

// Giao diện Chặng 3: Lịch sử ghi thu chi, sửa và đảo qua bước xem lại, thanh toán tiền trọ và tiền ăn,
// sửa và xóa lần ghi tiền đã dành.

const rows = ({ $ }) => [...$('[data-part="history"]').children];
const rowOf = ({ $ }, id) => $(`[data-part="history"] [data-transaction="${id}"]`);
const lastId = (app) => app.state().plan.transactions.at(-1).id;
const click = async ({ $ }, selector) => { $(selector).click(); await tick(); };

async function addEntry(app, { type = 'expense', name, amount, category }) {
  await app.click('entry-add');
  if (type === 'income') app.$('#entry-type-income').click();
  await app.fill('entry-name', name);
  await app.fill('entry-amount', amount);
  if (category) app.$('#entry-category').value = category;
  await app.click('entry-confirm');
}

uiTest('Lịch sử: thu 500.000, chi 200.000, sửa 250.000 qua xem lại, đảo; số dư 4.300.000 → 4.250.000 → 4.500.000', async (app) => {
  await app.go('history');
  await addEntry(app, { type: 'income', name: 'Làm thêm', amount: '500.000' });
  equal(app.main('message'), 'Đã ghi khoản thu Làm thêm: +500.000 đ.');
  await addEntry(app, { name: 'Sửa xe', amount: '200.000', category: 'transport' });
  equal(app.state().plan.balance, 4_300_000);
  const spentId = lastId(app);
  has(rowOf(app, spentId).textContent, 'Chi · Đi lại · 22/12/2026');
  equal(rows(app)[1].querySelector('.item-amount').textContent, '+500.000 đ');

  // Sửa: nhập, xem lại, quay lại, xem lại, xác nhận. Xem lại chưa ghi gì.
  await click(app, `[data-correct-edit="${spentId}"]`);
  equal(app.dialog('correction').open, true);
  equal(app.$('#correction-amount').value, '200.000');
  equal(app.$('#correction-category').value, 'transport');
  await app.fill('correction-amount', '250.000');
  const writes = app.storage.writes;
  await app.click('correction-review');
  const review = app.$('[data-part="correction-review"]').textContent;
  has(review, 'Số tiền200.000 đ → 250.000 đ');
  has(review, 'Số dư4.300.000 đ → 4.250.000 đ');
  equal(app.$('[data-part="correction-form"]').hidden, true);
  await app.click('correction-back');
  equal(app.$('[data-part="correction-form"]').hidden, false);
  await app.click('correction-review');
  equal(app.storage.writes, writes);
  const accept = app.$('[data-action="correction-confirm"]');
  for (const detail of [1, 2]) accept.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  await tick();
  equal(app.storage.writes, writes + 1);
  equal(app.state().plan.balance, 4_250_000);
  has(app.main('message'), 'Đã sửa giao dịch Sửa xe. Số dư 4.250.000 đ.');
  const replacementId = lastId(app);
  has(rowOf(app, spentId).textContent, 'Đã sửa');
  equal(rowOf(app, spentId).dataset.effective, 'false');
  equal(rowOf(app, spentId).querySelector('button'), null);
  has(rowOf(app, replacementId).textContent, 'Bản sửa');

  // Đảo: Hủy và Escape không ghi; xác nhận thì số dư 4.500.000.
  await click(app, `[data-correct-reverse="${replacementId}"]`);
  has(app.$('[data-part="correction-review"]').textContent, 'Số dư4.250.000 đ → 4.500.000 đ');
  await app.click('correction-cancel');
  await click(app, `[data-correct-reverse="${replacementId}"]`);
  app.dialog('correction').close();
  await tick();
  equal(app.storage.writes, writes + 1);
  await click(app, `[data-correct-reverse="${replacementId}"]`);
  await app.click('correction-confirm');
  equal(app.state().plan.balance, 4_500_000);
  has(rowOf(app, replacementId).textContent, 'Đã đảo');
  equal(rows(app)[0].dataset.kind, 'reversal');
  equal(rows(app)[0].querySelector('.item-amount').textContent, '+250.000 đ');
  equal(rows(app).length, 5);

  app.reopen();
  await app.go('overview');
  equal(app.main('balance'), '4.500.000 đ');
  await app.go('history');
  equal(rows(app).length, 5);
  equal(rows(app).filter((row) => row.querySelector('[data-correct-edit]')).length, 1);
});

uiTest('Lịch sử: ghi khoản thu chi báo lỗi đầu vào, Hủy không ghi', async (app) => {
  await app.go('history');
  const writes = app.storage.writes;
  await app.click('entry-add');
  equal(app.$('#entry-category').closest('div').hidden, false);
  app.$('#entry-type-income').click();
  equal(app.$('#entry-category').closest('div').hidden, true);
  await app.click('entry-confirm');
  equal(app.$('[data-part="entry-error"]').textContent, 'Nhập tên khoản, tối đa 60 ký tự.');
  await app.fill('entry-name', 'Quà');
  await app.fill('entry-amount', '0');
  await app.click('entry-confirm');
  has(app.$('[data-part="entry-error"]').textContent, 'lớn hơn 0 đ');
  app.$('#entry-type-expense').click();
  await app.fill('entry-amount', '4.000.001');
  await app.click('entry-confirm');
  has(app.$('[data-part="entry-error"]').textContent, 'Số dư sau khi ghi sẽ âm');
  await app.click('entry-cancel');
  equal(app.dialog('entry').open, false);
  equal(app.storage.writes, writes);
  equal(rows(app).length, 0);
});

uiTest('Lịch sử: giao dịch của bữa không đổi được danh mục; đảo thì bữa về chưa thực hiện', async (app) => {
  await app.go('menu');
  await app.fill('menu-start', '2026-12-18');
  await app.fill('menu-days', '7');
  await app.click('menu-create');
  await app.click('meal-eaten');
  await app.fill('food-amount', '200.000');
  await app.click('food-confirm');
  const mealTx = lastId(app);
  await app.go('history');
  await click(app, `[data-correct-edit="${mealTx}"]`);
  has(app.$('[data-part="correction-link"]').textContent, 'Gắn với bữa đã ăn');
  app.$('#correction-category').value = 'other';
  await app.click('correction-review');
  has(app.$('[data-part="correction-error"]').textContent, 'phải giữ danh mục Ăn uống');
  await app.click('correction-cancel');
  await click(app, `[data-correct-reverse="${mealTx}"]`);
  has(app.$('[data-part="correction-review"]').textContent, 'Quay về chưa thực hiện');
  await app.click('correction-confirm');
  equal(app.state().plan.menu.meals[0].status, 'planned');
  equal(app.state().plan.balance, 4_000_000);
  equal(app.state().menu.summary.spent, 0);
});

uiTest('Tổng quan: trả tiền trọ và tiền ăn; tiền ăn vào Thực đơn và Thử ngân sách 7 ngày đúng một lần', async (app) => {
  await app.go('menu');
  await app.fill('menu-start', '2026-12-18');
  await app.fill('menu-days', '7');
  await app.click('menu-create');
  await app.go('overview');
  await click(app, '[data-pay="rent"]');
  equal(app.$('#pay-amount').value, '2.000.000');
  await app.click('pay-accept');
  equal(app.main('balance'), '2.000.000 đ');
  equal(app.main('expected'), '1.000.000 đ');
  equal(app.$('[data-part="paid-items"] [data-item="rent"]').textContent, 'Tiền trọ2.000.000 đĐã thanh toán');
  await click(app, '[data-pay="living"]');
  await app.fill('pay-amount', '300.000');
  await app.click('pay-accept');
  has(app.$('[data-item="living"]').textContent, 'đã trả 300.000 đ trên 1.000.000 đ');
  const livingTx = lastId(app);
  await app.go('history');
  has(rowOf(app, livingTx).textContent, 'Chi · Ăn uống · Trả một phần · 22/12/2026');
  has(rowOf(app, rows(app)[1].dataset.transaction).textContent, 'Chi · Nhà ở · Đã thanh toán');
  equal(app.state().menu.summary.spent, 300_000);
  const { plan } = app.state();
  const trial = calculateTrial7({ limit: 630_000, startDate: '2026-12-18', transactions: plan.transactions, asOf: plan.asOf });
  deepEqual([trial.spent, trial.transactions.map(({ id }) => id)], [300_000, [livingTx]]);

  // Đảo lần trả tiền ăn: khoản dự kiến, Thực đơn và số dư cùng quay lại.
  await click(app, `[data-correct-reverse="${livingTx}"]`);
  has(app.$('[data-part="correction-review"]').textContent, 'Còn phải trả: Tiền ăn và sinh hoạt700.000 đ → 1.000.000 đ');
  await app.click('correction-confirm');
  equal(app.state().menu.summary.spent, 0);
  equal(app.state().payments.living.remaining, 1_000_000);
  await app.go('overview');
  equal(app.main('balance'), '2.000.000 đ');
  equal(app.main('expected'), '1.000.000 đ');
});

uiTest('Mục tiêu: sửa lần ghi 2.200.000 thành 3.000.000 rồi xóa có xác nhận; Hủy không đổi; số dư giữ nguyên', async (app) => {
  await app.commitGoal('cut-all');
  await app.go('overview');
  await app.commit('800.000');
  await app.go('goal');
  await app.click('contribute');
  await app.fill('contribution-amount', '2.200.000');
  await app.click('contribution-accept');
  equal(app.main('goal-saved'), '8.200.000 đ');
  const id = app.$('[data-contribution]').dataset.contribution;

  await click(app, `[data-contribution-edit="${id}"]`);
  equal(app.dialog('contribution').open, true);
  equal(app.$('#contribution-title').textContent, 'Sửa lần ghi tiền đã dành');
  equal(app.$('#contribution-amount').value, '2.200.000');
  equal(app.$('[data-action="contribution-accept"]').disabled, true);
  await app.fill('contribution-amount', '3.000.000');
  has(app.$('[data-part="contribution-preview"]').textContent, 'Sau khi sửa: đã dành 9.000.000 đ, còn thiếu 21.000.000 đ');
  await app.click('contribution-accept');
  equal(app.main('goal-saved'), '9.000.000 đ');
  equal(app.main('goal-remaining'), '21.000.000 đ');
  has(app.main('goal-reach'), 'tháng 8');
  has(app.main('message'), 'Đã sửa lần ghi thành 3.000.000 đ.');

  const writes = app.storage.writes;
  await click(app, `[data-contribution-remove="${id}"]`);
  equal(app.dialog('contribution-remove').open, true);
  has(app.$('[data-part="contribution-remove-after"]').textContent, 'Sau khi xóa: đã dành 6.000.000 đ, còn thiếu 24.000.000 đ');
  await app.click('contribution-remove-cancel');
  equal(app.storage.writes, writes);
  equal(app.main('goal-saved'), '9.000.000 đ');
  await click(app, `[data-contribution-remove="${id}"]`);
  await app.click('contribution-remove-accept');
  equal(app.main('goal-saved'), '6.000.000 đ');
  equal(app.main('goal-remaining'), '24.000.000 đ');
  has(app.main('goal-reach'), 'tháng 9');
  equal(app.$('main [data-part="goal-contributions"]'), null);
  equal(app.state().plan.balance, 4_000_000);
  equal(app.state().plan.transactions.length, 0);
  app.reopen();
  await app.go('goal');
  equal(app.main('goal-saved'), '6.000.000 đ');
});
