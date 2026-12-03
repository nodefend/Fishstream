import { equal, test } from './harness.js';

/** Mở một trang thật trong iframe, dùng localStorage thật rồi dọn đúng khóa đã tạo. */
async function withPage(run) {
  const profileId = `test-${crypto.randomUUID()}`;
  const frame = document.createElement('iframe');
  frame.hidden = true;
  const loaded = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Trang thử không tải được')), 10_000);
    frame.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
  const page = {
    get store() { return frame.contentWindow.store; },
    async reload() {
      const before = frame.contentWindow.store;
      const ready = loaded();
      frame.contentWindow.location.reload();
      await ready;
      equal(frame.contentWindow.store !== before, true, 'trang đã tải lại');
    },
  };
  try {
    const ready = loaded();
    frame.src = `reload-page.html?profile=${profileId}`;
    document.body.append(frame);
    await ready;
    await run(page);
  } finally {
    frame.remove();
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`fishstream:v1:${profileId}:`)) localStorage.removeItem(key);
    }
  }
}

test('tải lại trang thật khi đang thử: bỏ nháp', () => withPage(async (page) => {
  page.store.startNewTrial({ priceText: '800.000' });
  await page.reload();
  equal(page.store.getState().trial, null);
  equal(page.store.getState().source, 'sample');
  equal(page.store.getState().budget.perDay, 70_000);
}));

test('tải lại trang thật sau khi chốt, rồi sửa giá và tải lại', () => withPage(async (page) => {
  page.store.startNewTrial({ priceText: '800.000' });
  const first = page.store.confirmCommit(page.store.requestCommit().confirmation);
  equal(first.persisted, true);

  await page.reload();
  equal(page.store.getState().source, 'saved');
  equal(page.store.getState().budget.expected, 3_800_000);

  page.store.startEditTrial(first.itemId);
  page.store.changePrice('1.200.000');
  page.store.confirmCommit(page.store.requestCommit().confirmation);

  await page.reload();
  const { plan, budget } = page.store.getState();
  equal(budget.expected, 4_200_000);
  equal(plan.balance, 4_000_000);
  equal(plan.plannedItems.length, 3);
}));

test('tải lại trang thật sau khi ghi nhận thanh toán: số dư, trạng thái, lịch sử khớp', () => withPage(async (page) => {
  page.store.startNewTrial({ priceText: '400.000' });
  const { itemId } = page.store.requestCommit();
  equal(page.store.recordPayment(page.store.startPayment(itemId).request, '400.000').persisted, true);
  for (let n = 0; n < 2; n += 1) {
    await page.reload();
    const { plan, budget } = page.store.getState();
    equal(plan.balance, 3_600_000);
    equal(budget.expected, 3_000_000);
    equal(plan.plannedItems.find(({ id }) => id === itemId).status, 'paid');
    equal(plan.transactions.length, 1);
    equal(plan.transactions[0].plannedItemId, itemId);
    equal(page.store.startPayment(itemId).status, 'already_paid');
  }
}));

test('tải lại trang thật giữa hai lần trả: phần còn lại đúng, gửi lại lần cũ không ghi thêm', () => withPage(async (page) => {
  page.store.startNewTrial({ priceText: '400.000' });
  const { itemId } = page.store.requestCommit();
  const { request } = page.store.startPayment(itemId);
  equal(page.store.recordPayment(request, '150.000').persisted, true);
  await page.reload();
  equal(page.store.recordPayment(request, '150.000').status, 'already_recorded');
  let { plan, budget, payments } = page.store.getState();
  equal(plan.balance, 3_850_000);
  equal(budget.expected, 3_250_000);
  equal(payments[itemId].remaining, 250_000);
  equal(page.store.recordPayment(page.store.startPayment(itemId).request, '250.000').persisted, true);
  await page.reload();
  ({ plan, budget } = page.store.getState());
  equal(plan.balance, 3_600_000);
  equal(budget.expected, 3_000_000);
  equal(plan.transactions.length, 2);
}));

test('tải lại trang thật: phục hồi lộ trình và thiết lập, bỏ nháp mục tiêu', () => withPage(async (page) => {
  page.store.startGoalDraft();
  await page.reload();
  equal(page.store.getState().goalDraft, null);
  equal(page.store.getState().goal, null);

  page.store.startGoalDraft();
  page.store.selectGoalOption('cut-all');
  equal(page.store.commitGoal().persisted, true);
  await page.reload();
  equal(page.store.getState().goal.selected.periods, 8);
  equal(page.store.getState().goal.result.saved, 6_000_000);
  equal(page.store.getState().plan.balance, 4_000_000);

  page.store.saveSettings({ balanceText: '5.000.000', reserveText: '500.000' });
  await page.reload();
  equal(page.store.getState().budget.perDay, 150_000);
  equal(page.store.getState().goal.selected.periods, 8);
}));
