import { calculateBudget } from '../src/core/budget.js';
import { suggestBudgetBalance } from '../src/core/budget-balance.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const sample = createStudentPlan();
const key = `fishstream:v1:${sample.profileId}:${sample.asOf}`;
const item = (id, name, amount, dueDate = sample.asOf, status = 'confirmed') => ({ id, name, amount, dueDate, status });
const fixed = [item('rent', 'Tiền trọ', 200_000), item('living', 'Tiền ăn cơ bản', 100_000)];
const optional = [item('coffee', 'Cà phê', 100_000), item('books', 'Sách', 60_000, '2026-12-23', 'pending')];
const profile = { ...sample, balance: 600_000, reserve: 50_000, periodEnd: '2026-12-23' };
const balance = (plan, trialItemId) => suggestBudgetBalance(plan, calculateBudget(plan), {
  trialItemId, protectedIds: new Set(['rent', 'living', 'invoice']),
});

test('cân đối: chỉ tính các lượt tùy chọn có thật trong kỳ, loại khoản đang thử và khoản đã trả một phần', () => {
  const plan = deepFreeze({ ...profile, plannedItems: [
    ...fixed, ...optional, optional[0],
    item('invoice', 'Hóa đơn', 120_000), item('edit', 'Khoản đang sửa', 100_000),
    item('past', 'Khoản quá hạn', 100_000, '2026-12-21'), item('future', 'Khoản ngoài kỳ', 100_000, '2026-12-24'),
    item('dismissed', 'Khoản đã bỏ', 100_000, sample.asOf, 'dismissed'),
    item('paid', 'Khoản đã trả', 100_000, sample.asOf, 'paid'), item('partial', 'Khoản trả một phần', 50_000),
  ], transactions: [{ plannedItemId: 'partial', amount: 10_000 }] });
  const tips = balance(plan, 'edit');
  deepEqual(tips.reductions.map(({ id, amount }) => [id, amount]), [['coffee', 100_000], ['books', 60_000]]);
  equal(tips.total, 160_000);
  equal(tips.remainingCost, 60_000);
  equal(tips.remainingTotal, 110_000);
  deepEqual(balance(plan, 'edit'), tips);
});

test('cân đối: phân biệt đủ, thiếu dự phòng, không có khoản và kỳ đã kết thúc', () => {
  const plan = { ...profile, plannedItems: [...fixed, ...optional, item('trial', 'Món thử', 220_000)] };
  const enough = balance(plan, 'trial');
  deepEqual([enough.total, enough.remainingCost, enough.remainingTotal], [160_000, 0, 0]);
  const reserveGap = balance({ ...plan, balance: 540_000 }, 'trial');
  deepEqual([reserveGap.remainingCost, reserveGap.remainingTotal], [0, 30_000]);
  deepEqual(balance({ ...plan, plannedItems: [...fixed, item('trial', 'Món thử', 360_000)] }, 'trial'), {
    reductions: [], total: 0, remainingCost: 60_000, remainingTotal: 110_000,
  });
  equal(balance({ ...plan, balance: 800_000 }, 'trial'), null);
  equal(balance({ ...plan, periodEnd: '2026-12-21' }, 'trial'), null);
});

function seeded(items = [...fixed, ...optional]) {
  const storage = createFakeStorage();
  const plan = { ...profile, revision: 1, plannedItems: items };
  storage.setItem(key, JSON.stringify({ schemaVersion: 5, profileId: plan.profileId, stageId: plan.asOf, plan }));
  return { storage };
}

uiTest('thanh kéo và ô giá cho cùng kết quả, giữ số VND lẻ và Hủy giữ nguyên bản lưu', async (app) => {
  const raw = app.storage.getItem(key);
  await app.click('try');
  const slider = app.$('#trial-price-slider');
  await app.fill('trial-price-slider', '42001');
  equal(app.$('#trial-price').value, '42.001');
  has(app.trialText(), '23.999 đ/ngày');
  const evaluation = app.state().trial.evaluation;
  await app.type('42001');
  equal(slider.value, '42001');
  deepEqual(app.state().trial.evaluation.trial, evaluation.trial);
  await app.type('2.500.001');
  equal(slider.value, '2500001');
  equal(slider.getAttribute('aria-valuetext'), '2.500.001 đ');
  await app.type('-1');
  equal(app.$('[data-part=balance-suggestions]').hidden, true);
  equal(app.$('[data-plan=trial]').hidden, true);
  equal(app.$('#trial-price').value, '-1');
  await app.fill('trial-price-slider', '320000');
  has(app.trialText(), 'Thiếu 180.000 đ chi phí');
  await app.click('cancel');
  equal(app.storage.getItem(key), raw);
  equal(app.main('balance'), '600.000 đ');
  equal(app.storage.writes, 1);
}, () => seeded());

uiTest('cân đối: hiển thị từng lượt, tổng và phần còn thiếu trong nháp thêm hoặc sửa khoản', async (app) => {
  await app.click('try');
  await app.type('220.000');
  const total = () => app.$('[data-part=balance-cut-total]').textContent;
  const remaining = () => app.$('[data-part=balance-remaining-total]').textContent;
  equal(total(), '160.000 đ');
  equal(remaining(), '0 đ');
  has(app.$('[data-balance-cut=coffee]').textContent, '100.000 đ');
  has(app.$('[data-balance-cut=books]').textContent, '60.000 đ');
  await app.type('320.000');
  equal(remaining(), '70.000 đ');
  equal(app.$('[data-part=balance-remaining-cost]').textContent, '20.000 đ');
  await app.click('cancel');

  await app.edit('coffee');
  await app.type('320.000');
  equal(app.$('[data-balance-cut=coffee]'), null);
  equal(total(), '60.000 đ');
  await app.click('cancel');
}, () => seeded());

uiTest('cân đối: báo rõ và giữ phần thiếu nếu không có khoản phù hợp', async (app) => {
  await app.click('try');
  await app.type('360.000');
  has(app.$('[data-part=balance-suggestions]').textContent, 'Không có khoản tùy chọn phù hợp');
  equal(app.$('[data-part=balance-cut-total]').textContent, '0 đ');
  equal(app.$('[data-part=balance-remaining-total]').textContent, '110.000 đ');
}, () => seeded(fixed));
