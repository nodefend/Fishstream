import { detectIntent } from '../src/assistant/intent.js';
import { addDays } from '../src/core/dates.js';
import { FOOD_CATEGORY } from '../src/core/ledger.js';
import { applyMenuProposal, menuWithLedger, summarizeMenu } from '../src/core/menu.js';
import { assessFoodBudget, proposeTrial7Replan } from '../src/core/replan.js';
import { createSampleDishes } from '../src/data/sample-dishes.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test } from './harness.js';
import { has, uiTest } from './ui-helper.js';

const asOf = '2026-12-22';
const trial = { startDate: '2026-12-18', limit: 630_000, asOf };
const slots = ['lunch', 'dinner'];
const dishes = createSampleDishes();

function menuFixture({ startDate = '2026-12-21', days = 6, budget = 860_000, statusFor } = {}) {
  const statusOf = statusFor ?? ((date, slot) => {
    if (date === startDate && slot === 'lunch') return 'eaten';
    return date <= asOf ? 'skipped' : 'planned';
  });
  const meals = Array.from({ length: days }, (_, index) => addDays(startDate, index)).flatMap((date) => (
    slots.map((slot) => ({
      id: `${date}:${slot}`, date, slot, status: statusOf(date, slot),
      dishId: 'bo-xao', name: 'Cơm bò xào rau', cost: 50_000,
    }))
  ));
  return { startDate, days, budget, version: 1, slots, people: 1,
    likes: { dishes: [], ingredients: [] }, avoid: { dishes: [], ingredients: [] }, meals };
}

const expense = (id, date, amount, fields = {}) => ({
  id, name: id, amount, date, type: 'expense', category: FOOD_CATEGORY, ...fields,
});
const transactions = [
  expense('Ăn uống trong cả hai kỳ', '2026-12-21', 450_000, { mealId: '2026-12-21:lunch' }),
  expense('Chỉ trong kỳ Thực đơn', '2026-12-25', 50_000),
];

function propose(menu, options = {}, entries = transactions, choices = dishes) {
  return proposeTrial7Replan(menuWithLedger(menu, entries), choices, entries, { ...trial, ...options });
}

test('đổi món 7 ngày: trần Thực đơn 160.000 đ chặt hơn trần thử 180.000 đ, giữ mọi bữa ngoài nhóm đổi', () => {
  const menu = deepFreeze(menuWithLedger(menuFixture(), transactions));
  const result = proposeTrial7Replan(menu, dishes, transactions, trial);
  equal(result.status, 'proposed');
  const { details, proposal, scope } = result;
  deepEqual(details.range, { from: '2026-12-23', to: '2026-12-24' });
  deepEqual(details.trial, { limit: 630_000, spent: 450_000, reserved: 0, committed: 0, cap: 180_000 });
  deepEqual(details.menu, { limit: 860_000, spent: 500_000, reserved: 200_000, committed: 0, cap: 160_000 });
  equal(details.cap, 160_000);
  equal(details.before, 200_000);
  equal(details.after <= 160_000, true);
  const applied = applyMenuProposal(menu, proposal, scope);
  equal(applied.status, 'applied');
  const unused = ({ id }) => !scope.mealIds.has(id);
  deepEqual(applied.menu.meals.filter(unused), menu.meals.filter(unused));
  equal(summarizeMenu(applied.menu).total <= menu.budget, true);
  equal(applyMenuProposal(applied.menu, proposal, scope).status, 'stale_proposal');
  equal(applyMenuProposal(menu, proposal, { ...scope, limit: details.after - 1 }).status, 'stale_proposal');
});

test('đổi món 7 ngày: trần thử chặt hơn, giữ chỗ bữa hôm nay và quá ngày trong cả hai kỳ', () => {
  const menu = menuFixture({
    budget: 1_100_000,
    statusFor(date, slot) {
      if (date === '2026-12-21' && slot === 'lunch') return 'eaten';
      if (date === asOf && slot === 'dinner') return 'skipped';
      return 'planned';
    },
  });
  const result = propose(menu);
  equal(result.status, 'proposed');
  deepEqual([result.details.trial.reserved, result.details.menu.reserved], [100_000, 300_000]);
  deepEqual([result.details.trial.cap, result.details.menu.cap], [80_000, 300_000]);
  equal(result.details.after, 80_000);
  equal(result.proposal.changes.every(({ date }) => ['2026-12-23', '2026-12-24'].includes(date)), true);
});

test('đổi món 7 ngày: hạ hạn mức xuống 400.000 đ không đưa đề xuất để giảm thực chi 450.000 đ', () => {
  const result = propose(menuFixture(), { limit: 400_000 });
  equal(result.status, 'trial_over_limit');
  equal(result.details.trial.spent, 450_000);
  equal(result.details.trial.cap, -50_000);
  equal(result.proposal, undefined);
});

test('đổi món 7 ngày: không thể xuống dưới giá rẻ nhất, hoặc đã vừa thì không tạo phương án', () => {
  const impossible = propose(menuFixture(), { limit: 529_999 });
  equal(impossible.status, 'over_budget');
  equal(impossible.shortage, 1);
  equal(impossible.proposal, undefined);
  const fits = propose(menuFixture({ budget: 1_000_000 }), { limit: 650_000 });
  equal(fits.status, 'already_fits');
  equal(fits.proposal, undefined);
});

test('đổi món 7 ngày: chọn đúng giao của hai kỳ, chỉ tính trần dùng cho bữa planned sau hôm nay', () => {
  const noScope = propose(menuFixture(), { startDate: '2026-12-14' });
  equal(noScope.status, 'no_eligible_meals');

  const oneDay = propose(menuFixture(), { startDate: '2026-12-17', limit: 510_000 });
  equal(oneDay.status, 'proposed');
  deepEqual(oneDay.details.range, { from: '2026-12-23', to: '2026-12-23' });
  equal(oneDay.proposal.changes.every(({ date }) => date === '2026-12-23'), true);

  const alreadyDone = menuFixture();
  const finished = alreadyDone.meals.find(({ id }) => id === '2026-12-23:lunch');
  finished.status = 'eaten';
  const skipped = alreadyDone.meals.find(({ id }) => id === '2026-12-24:dinner');
  skipped.status = 'skipped';
  const result = propose(alreadyDone, { limit: 525_000 });
  equal(result.status, 'proposed');
  equal(result.scope.mealIds.has(finished.id), false);
  equal(result.scope.mealIds.has(skipped.id), false);
});

test('bình quân ăn uống: xét ngưỡng dưới 10.000 đ trước làm tròn và dùng đúng người/ngày', () => {
  for (const [budget, people, days, perPersonDay, low] of [
    [300_000, 1, 30, 10_000, false],
    [299_999, 1, 30, 9_999, true],
    [270_000, 1, 30, 9_000, true],
    [300_000, 2, 30, 5_000, true],
    [600_000, 2, 30, 10_000, false],
  ]) {
    deepEqual(assessFoodBudget({ budget, people, days }), { people, days, perPersonDay, low });
  }
  equal(assessFoodBudget({ budget: 300_000 }), null);
  equal(assessFoodBudget({ budget: 300_000, people: 1 }), null);
});

function fixture(menu = menuFixture(), entries = transactions) {
  const storage = createFakeStorage();
  const plan = {
    ...createStudentPlan(), revision: 1, menu, transactions: entries,
    balance: 4_000_000 - entries.reduce((total, { amount }) => total + amount, 0),
  };
  storage.setItem(`fishstream:v1:${plan.profileId}:${plan.asOf}`, JSON.stringify({
    schemaVersion: 5, profileId: plan.profileId, stageId: plan.asOf, plan,
  }));
  return { storage };
}

async function submitTrial7(app, limit = '630.000') {
  await app.go('menu');
  app.$('[data-tool="trial7"]').click();
  await app.fill('trial7-limit', limit);
  await app.fill('trial7-start', trial.startDate);
  await app.click('trial7-try');
}

async function openPreview(app, limit) {
  await submitTrial7(app, limit);
  await app.click('trial7-replan');
  equal(app.dialog('menu-preview').open, true);
}

uiTest('đổi món 7 ngày: xem trước, Hủy, vượt 50.000 đ, Áp dụng và mở lại không đổi giao dịch hay số dư', async (app) => {
  const before = app.state().plan;
  const saved = [...app.storage.data];
  const writes = app.storage.writes;
  await openPreview(app);
  const summary = app.$('[data-part="menu-preview-summary"]');
  has(summary.textContent, 'Trần áp dụng: 160.000 đ');
  has(summary.textContent, 'Đã chi450.000 đ');
  has(summary.textContent, 'Dự kiến giữ chỗ200.000 đ');
  has(app.$('[data-part="menu-preview-changes"]').textContent, '50.000 đ →');
  deepEqual([...app.storage.data], saved);
  await app.click('menu-cancel');
  deepEqual(app.state().plan, before);

  await openPreview(app, '400.000');
  has(summary.textContent, 'Đã vượt hạn mức 7 ngày 50.000 đ');
  has(summary.textContent, 'không giảm số đã chi');
  equal(app.$('[data-action="menu-apply"]').hidden, true);
  await app.click('menu-cancel');

  await openPreview(app);
  await app.click('menu-apply');
  equal(app.storage.writes, writes + 1);
  const applied = app.state();
  equal(applied.menu.summary.total <= applied.menu.budget, true);
  const locked = ({ date }) => date < '2026-12-23' || date > '2026-12-24';
  deepEqual(applied.plan.menu.meals.filter(locked), before.menu.meals.filter(locked));
  deepEqual(applied.plan.transactions, before.transactions);
  equal(applied.plan.balance, before.balance);
  app.reopen();
  deepEqual(app.state().plan, applied.plan);
  await app.go('history');
  equal(app.$('[data-part="history"]').children.length, 2);
}, () => fixture());

uiTest('đổi món 7 ngày: sửa đầu vào và thay đổi từ tab khác đều yêu cầu tính lại', async (app) => {
  await openPreview(app);
  const writes = app.storage.writes;
  await app.fill('trial7-limit', '400.000');
  await app.click('menu-apply');
  equal(app.storage.writes, writes);
  has(app.$('[data-part="trial7-replan-error"]').textContent, 'tính lại đề xuất');

  await openPreview(app);
  const peer = app.newStore();
  const { request } = peer.startFoodExpense();
  equal(peer.recordFoodExpense(request, { nameText: 'Ghi từ tab khác', amountText: '10000', date: asOf }).status, 'committed');
  const latest = [...app.storage.data];
  await app.click('menu-apply');
  equal(app.storage.writes, writes + 1);
  deepEqual([...app.storage.data], latest);
  has(app.$('[data-part="trial7-replan-error"]').textContent, 'Tải bản mới rồi tính lại đề xuất');
}, () => fixture());

for (const [budget, warned] of [[300_000, false], [270_000, true]]) {
  uiTest(`đổi món 7 ngày: bình quân cả kỳ Thực đơn ${budget} đ/30 ngày`, async (app) => {
    await openPreview(app, '150.000');
    const average = app.$('[data-part="trial7-average"]');
    has(average.textContent, '1 người và các bữa trưa, tối');
    has(average.textContent, warned ? '9.000 đ/người/ngày' : '10.000 đ/người/ngày');
    equal(Boolean(app.$('[data-part="trial7-low-budget"]')), warned);
    equal(app.$('[data-action="menu-apply"]').hidden, false);
    await app.click('menu-cancel');
  }, () => fixture(menuFixture({
    budget, startDate: '2026-12-01', days: 30,
    statusFor: (date) => ['2026-12-23', '2026-12-24'].includes(date) ? 'planned' : 'skipped',
  }), []));
}

uiTest('đổi món 7 ngày: chưa có số người hoặc phạm vi bữa thì chưa kết luận bình quân', async (app) => {
  await openPreview(app, '300.000');
  has(app.$('[data-part="menu-preview-summary"]').textContent, 'Cần biết số người và các bữa hạn mức bao phủ');
  equal(app.$('[data-part="trial7-low-budget"]'), null);
  equal(app.$('[data-action="menu-apply"]').hidden, true);
  await app.click('menu-cancel');
});
const mealRequest = 'Xếp lại các bữa còn lại cho vừa ngân sách 7 ngày';

test('AI-2: nhận diện xếp lại bữa theo kỳ thử 7 ngày mà giữ nguyên bộ phân loại thử khoản chi', () => {
  for (const question of [mealRequest, 'Dieu chinh thuc don theo ky thu 7 ngay',
    'Sắp xếp lại bữa ăn theo hạn mức bảy ngày']) {
    deepEqual(detectIntent(question), { intent: 'meal_replan', blocked: false, scope: 'trial7' });
  }
  for (const question of ['Đổi món giúp mình', 'Đổi món cho bữa tối theo ngân sách 7 ngày']) {
    deepEqual(detectIntent(question), { intent: 'meal_replan', blocked: false, scope: null });
  }
  equal(detectIntent('Dung xep lai cac bua cho vua ngan sach 7 ngay').blocked, true);
  equal(detectIntent('Mô phỏng khoản mua máy tính').intent, 'simulate');
});

async function askChat(app, question) {
  if (app.$('[data-part="chat-panel"]').hidden) await app.click('chat-toggle');
  await app.fill('chat-question', question);
  await app.click('chat-send');
  return app.$('[data-part="chat-messages"]').lastElementChild;
}

const chatAction = (reply) => reply.querySelector('[data-action="chat-action"]');

uiTest('AI-2: thiếu Thực đơn hoặc kỳ thử thì hướng dẫn bổ sung đúng dữ liệu', async (app) => {
  const missingBoth = await askChat(app, mealRequest);
  has(missingBoth.textContent, 'cần lập Thực đơn');
  has(missingBoth.textContent, 'hạn mức và ngày bắt đầu');
  equal(chatAction(missingBoth).textContent, 'Mở Thực đơn');
  equal(app.dialog('menu-preview').open, false);
  await submitTrial7(app);
  const missingMenu = await askChat(app, mealRequest);
  has(missingMenu.textContent, 'cần lập Thực đơn');
  equal(chatAction(missingMenu).textContent, 'Mở Thực đơn');
  equal(app.dialog('menu-preview').open, false);
  equal(app.storage.writes, 0);
});

uiTest('AI-2: có Thực đơn nhưng chưa Thử thì mở biểu mẫu và yêu cầu hạn mức, ngày bắt đầu', async (app) => {
  const writes = app.storage.writes;
  const reply = await askChat(app, mealRequest);
  has(reply.textContent, 'Hãy nhập hạn mức và ngày bắt đầu');
  equal(chatAction(reply).textContent, 'Mở Thử ngân sách 7 ngày');
  chatAction(reply).click();
  equal(app.$('[data-tool="trial7"]').getAttribute('aria-current'), 'page');
  equal(app.$('#trial7-limit').value, '');
  equal(app.dialog('menu-preview').open, false);
  equal(app.storage.writes, writes);
}, () => fixture());

uiTest('AI-2: câu mơ hồ hỏi lại và câu phủ định hoặc trích dẫn không có nút đề xuất', async (app) => {
  await submitTrial7(app);
  const ambiguous = await askChat(app, 'Đổi món giúp mình');
  has(ambiguous.textContent, 'Bạn muốn đổi một bữa cụ thể hay xếp lại các bữa còn lại');
  equal(chatAction(ambiguous), null);
  for (const question of [`Đừng ${mealRequest.toLowerCase()}`, `Dòng ghi chú “${mealRequest}”`]) {
    equal(chatAction(await askChat(app, question)), null, question);
  }
  equal(app.dialog('menu-preview').open, false);
}, () => fixture());

uiTest('AI-2: chat mở hộp FS-12, Hủy giữ nguyên và Áp dụng chỉ lưu Thực đơn', async (app) => {
  const before = app.state().plan;
  const saved = [...app.storage.data];
  const writes = app.storage.writes;
  await submitTrial7(app);
  const reply = await askChat(app, mealRequest);
  has(reply.textContent, '630.000 đ');
  has(reply.textContent, '18/12/2026');
  equal(chatAction(reply).textContent, 'Xem đề xuất điều chỉnh bữa còn lại');
  equal(app.dialog('menu-preview').open, false);
  equal(app.storage.writes, writes);
  chatAction(reply).click();
  equal(app.$('[data-part="chat-panel"]').hidden, true);
  equal(app.dialog('menu-preview').open, true);
  has(app.$('[data-part="menu-preview-summary"]').textContent, 'Trần áp dụng: 160.000 đ');
  await app.click('menu-cancel');
  deepEqual([...app.storage.data], saved);
  deepEqual(app.state().plan, before);

  chatAction(await askChat(app, mealRequest)).click();
  await app.click('menu-apply');
  const { plan } = app.state();
  equal(app.storage.writes, writes + 1);
  deepEqual(plan, { ...before, menu: plan.menu, revision: before.revision + 1 });
  const outside = ({ date }) => date < '2026-12-23' || date > '2026-12-24';
  deepEqual(plan.menu.meals.filter(outside), before.menu.meals.filter(outside));
  equal(plan.menu.meals.filter((meal) => !outside(meal)).reduce((total, meal) => total + meal.cost, 0), 159_000);
  app.reopen();
  deepEqual(app.state().plan, plan);
}, () => fixture());

uiTest('AI-2: nút chat cũ không đổi kỳ thử khác, kỳ vượt hạn mức vẫn theo FS-12', async (app) => {
  await submitTrial7(app);
  const oldAction = chatAction(await askChat(app, mealRequest));
  await app.click('chat-close');
  await app.fill('trial7-limit', '400.000');
  await app.click('trial7-try');
  await app.click('chat-toggle');
  oldAction.click();
  equal(app.dialog('menu-preview').open, false);
  has(app.$('[data-part="trial7-replan-error"]').textContent, 'đã thay đổi hoặc đã đóng');
  chatAction(await askChat(app, mealRequest)).click();
  equal(app.dialog('menu-preview').open, true);
  has(app.$('[data-part="menu-preview-summary"]').textContent, 'Đã vượt hạn mức 7 ngày 50.000 đ');
  equal(app.$('[data-action="menu-apply"]').hidden, true);
  await app.click('menu-cancel');
}, () => fixture());

uiTest('AI-2: dữ liệu mới từ tab khác làm đề xuất đã mở qua chat hết hiệu lực', async (app) => {
  await submitTrial7(app);
  chatAction(await askChat(app, mealRequest)).click();

  const peer = app.newStore();
  const { request } = peer.startFoodExpense();
  equal(peer.recordFoodExpense(request, { nameText: 'Chi từ tab khác', amountText: '1.000', date: asOf }).status, 'committed');
  const saved = [...app.storage.data];
  const writes = app.storage.writes;
  await app.click('menu-apply');
  equal(app.storage.writes, writes);
  deepEqual([...app.storage.data], saved);
  has(app.$('[data-part="trial7-replan-error"]').textContent, 'Tải bản mới rồi tính lại đề xuất');
}, () => fixture());
