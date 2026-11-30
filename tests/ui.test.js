import { createStore } from '../src/app/store.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { mountApp } from '../src/ui/app.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';

// Sự kiện close của dialog đến sau, nên chờ một nhịp sau mỗi thao tác.
const tick = () => new Promise((resolve) => { setTimeout(resolve, 20); });

async function withApp(run, { storage = createFakeStorage() } = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  let nextId = 0;
  const newStore = () => createStore({
    basePlan: createStudentPlan(),
    getStorage: () => storage,
    createId: () => `item-${nextId += 1}`,
  });
  let store;
  let unmount;
  const open = () => {
    unmount?.();
    store = newStore();
    unmount = mountApp(root, { store, sampleItemIds: ['rent', 'living'] });
  };
  open();

  const $ = (selector) => root.querySelector(selector);
  const main = (part) => $(`main [data-part="${part}"]`).textContent;
  const app = {
    storage, newStore, $, main,
    state: () => store.getState(),
    reopen: open,
    dialog: (name) => $(`dialog[aria-labelledby="${name}-title"]`),
    trialText: () => $('[data-plan="trial"]').textContent,
    async click(action) { $(`[data-action="${action}"]`).click(); await tick(); },
    async type(text) {
      $('#trial-price').value = text;
      $('#trial-price').dispatchEvent(new Event('input', { bubbles: true }));
      await tick();
    },
    async edit(id) { $(`[data-edit="${id}"]`).click(); await tick(); },
    async commit(text) {
      await app.click('try');
      await app.type(text);
      await app.click('commit');
      if (app.dialog('confirm').open) await app.click('accept');
    },
  };
  try {
    await run(app);
  } finally {
    unmount();
    root.remove();
  }
}
const has = (text, part) => equal(text.includes(part), true, `"${text}" chứa "${part}"`);
const uiTest = (name, run, options) => test(`giao diện: ${name}`, () => withApp(run, options?.()));

uiTest('Tổng quan hiện đúng số của kế hoạch gốc', async ({ main, $ }) => {
  equal(main('balance'), '4.000.000 đ');
  equal(main('expected'), '3.000.000 đ');
  equal(main('reserve'), '300.000 đ');
  equal(main('per-day'), '70.000 đ/ngày');
  equal(main('headline'), 'Đủ giữ dự phòng');
  has(main('detail'), '700.000 đ trong 10 ngày');
  equal($('[data-edit]'), null);
});

uiTest('thử 800.000 hiện hai kế hoạch cạnh nhau', async ({ click, type, trialText, $ }) => {
  await click('try');
  await type('800.000');
  has($('[data-plan="current"]').textContent, '70.000 đ/ngày');
  has(trialText(), '0 đ/ngày');
  has(trialText(), 'Thiếu 100.000 đ dự phòng');
  has(trialText(), 'Các chi phí trong kỳ vẫn được đáp ứng.');
  has($('[data-part="change"]').textContent, 'dự kiến +800.000 đ, mức mỗi ngày -70.000 đ');
  has($('[data-part="live"]').textContent, 'Thiếu 100.000 đ dự phòng');
});

uiTest('thử 1.200.000 tách phần thiếu và tổng', async ({ click, type, trialText }) => {
  await click('try');
  await type('1200000');
  has(trialText(), 'Thiếu 200.000 đ chi phí');
  has(trialText(), 'tổng cộng 500.000 đ');
  has(trialText(), 'đã gồm 200.000 đ');
});

uiTest('giá trống hoặc sai: hiện lỗi, khóa Chốt, ẩn kết quả cũ', async ({ click, type, $ }) => {
  await click('try');
  for (const [text, message] of [
    ['', 'trống'], ['abc', 'chưa đúng'], ['-1', 'chưa đúng'], ['1,5', 'chưa đúng'],
    ['1.000.000.001', 'quá lớn'],
  ]) {
    await type('800.000');
    equal($('[data-action="commit"]').disabled, false);
    await type(text);
    has($('[data-part="price-error"]').textContent, message);
    equal($('[data-action="commit"]').disabled, true);
    equal($('[data-action="compare"]').disabled, true);
    equal($('[data-plan="trial"]').hidden, true);
    equal($('[data-part="change"]').hidden, true);
    equal($('[data-part="live"]').textContent, '');
    equal($('#trial-price').getAttribute('aria-invalid'), 'true');
  }
});

uiTest('mở phần thử với giá trống đã khóa Chốt và có lỗi', async ({ click, $ }) => {
  await click('try');
  equal($('[data-action="commit"]').disabled, true);
  has($('[data-part="price-error"]').textContent, 'trống');
});

for (const [price, headline, detail, expected] of [
  ['800.000', 'Thiếu 100.000 đ dự phòng', 'Các chi phí trong kỳ vẫn được đáp ứng.', '3.800.000 đ'],
  ['1.200.000', 'Thiếu 200.000 đ chi phí', 'tổng cộng 500.000 đ', '4.200.000 đ'],
]) {
  uiTest(`cảnh báo ${price}, từ chối giữ nháp`, async ({ click, type, dialog, $, main, storage }) => {
    await click('try');
    await type(price);
    await click('commit');
    equal(dialog('confirm').open, true);
    equal($('[data-part="warning"]').textContent, headline);
    has($('[data-part="warning-detail"]').textContent, detail);
    equal(document.activeElement, $('[data-action="reject"]'));
    await click('reject');
    equal(dialog('confirm').open, false);
    equal(dialog('trial').open, true);
    equal($('#trial-price').value, price);
    equal(main('expected'), '3.000.000 đ');
    equal(storage.writes, 0);
  });

  uiTest(`cảnh báo ${price}, đồng ý thì chốt`, async ({ commit, dialog, main, storage, reopen }) => {
    await commit(price);
    equal(dialog('trial').open, false);
    equal(dialog('confirm').open, false);
    equal(main('expected'), expected);
    equal(main('balance'), '4.000.000 đ');
    has(main('message'), 'Đã chốt và lưu');
    equal(storage.writes, 1);
    reopen();
    equal(main('expected'), expected);
    equal(main('balance'), '4.000.000 đ');
  });
}

uiTest('đổi giá sau khi từ chối thì hiện cảnh báo mới', async ({ click, type, $, main }) => {
  await click('try');
  await type('800.000');
  await click('commit');
  await click('reject');
  await type('1.200.000');
  await click('commit');
  equal($('[data-part="warning"]').textContent, 'Thiếu 200.000 đ chi phí');
  await click('accept');
  equal(main('expected'), '4.200.000 đ');
});

uiTest('đủ dự phòng thì chốt ngay', async ({ click, type, dialog, main }) => {
  await click('try');
  await type('500.000');
  await click('commit');
  equal(dialog('confirm').open, false);
  equal(main('expected'), '3.500.000 đ');
  equal(main('per-day'), '20.000 đ/ngày');
});

for (const [label, close] of [
  ['nút Hủy', (app) => app.click('cancel')],
  ['đóng hộp thoại', async (app) => { app.dialog('trial').close(); await tick(); }],
]) {
  uiTest(`${label}: bỏ nháp, về kế hoạch đang dùng`, async (app) => {
    await app.click('try');
    await app.type('800.000');
    await close(app);
    equal(app.state().trial, null);
    equal(app.main('expected'), '3.000.000 đ');
    equal(app.storage.writes, 0);
    equal(document.activeElement, app.$('[data-action="try"]'));
    // Lần thử sau bắt đầu trống, không còn giá cũ.
    await app.click('try');
    equal(app.$('#trial-price').value, '');
  });
}

uiTest('đóng hộp xác nhận là từ chối, vẫn còn nháp', async ({ click, type, dialog, state }) => {
  await click('try');
  await type('800.000');
  await click('commit');
  dialog('confirm').close();
  await tick();
  equal(state().trial.confirmation, null);
  equal(state().trial.draft.item.amount, 800_000);
  equal(dialog('trial').open, true);
});

uiTest('sửa khoản đã chốt giữ đúng khoản, vẫn 3 khoản', async (app) => {
  await app.commit('800.000');
  await app.edit('item-1');
  equal(app.$('#trial-price').value, '800.000');
  has(app.dialog('trial').textContent, 'Sửa giá khoản đã chốt');
  await app.type('1.200.000');
  await app.click('commit');
  await app.click('accept');
  equal(app.main('expected'), '4.200.000 đ');
  equal(app.main('balance'), '4.000.000 đ');
  equal(app.$('main [data-part="items"]').children.length, 3);
  deepEqual(app.state().plan.plannedItems.map(({ id }) => id), ['rent', 'living', 'item-1']);
  app.reopen();
  equal(app.main('expected'), '4.200.000 đ');
  equal(app.$('main [data-part="items"]').children.length, 3);
});

uiTest('hủy khi sửa giữ giá đã chốt và trả tiêu điểm', async (app) => {
  await app.commit('800.000');
  await app.edit('item-1');
  await app.type('1.200.000');
  await app.click('cancel');
  equal(app.main('expected'), '3.800.000 đ');
  equal(document.activeElement, app.$('[data-edit="item-1"]'));
});

uiTest('So sánh giữ các giá đã chọn và không đổi nháp', async ({ click, type, $, dialog, state }) => {
  await click('try');
  await type('1.200.000');
  await click('compare');
  await click('back');
  await type('800.000');
  await click('compare');
  const cards = [...$('[data-part="cards"]').children].map((card) => card.textContent);
  equal(cards.length, 3);
  has(cards[0], '70.000 đ/ngày');
  has(cards[1], 'Mua với giá 800.000 đ');
  has(cards[1], 'Thiếu 100.000 đ dự phòng');
  has(cards[2], 'Thiếu 200.000 đ chi phí');
  has(cards[2], 'tổng cộng 500.000 đ');
  dialog('compare').close();
  await tick();
  equal(dialog('trial').open, true);
  equal(state().trial.draft.item.amount, 800_000);
  // Mở lại cùng giá không thêm thẻ; lần thử mới bắt đầu danh sách mới.
  await click('compare');
  equal($('[data-part="cards"]').children.length, 3);
  await click('back');
  await click('cancel');
  await click('try');
  await type('100.000');
  await click('compare');
  equal($('[data-part="cards"]').children.length, 2);
});

uiTest('không lưu được: báo chưa lưu để mở lại', async ({ commit, main, storage }) => {
  storage.failWrite = true;
  await commit('800.000');
  equal(main('expected'), '3.800.000 đ');
  has(main('message'), 'chưa lưu được để mở lại');
  has(main('notices'), 'chưa được lưu để mở lại');
  storage.failWrite = false;
  await commit('1');
  equal(main('notices'), '');
});

uiTest('bộ lưu bị chặn từ đầu: báo trước khi chốt', async ({ click, main, $ }) => {
  has(main('notices'), 'không lưu được');
  await click('try');
  has($('dialog [data-part="notices"]').textContent, 'không lưu được');
}, () => {
  const storage = createFakeStorage();
  storage.failRead = true;
  return { storage };
});

for (const [label, raw, part] of [
  ['dữ liệu hỏng', '{hỏng', 'Không đọc được kế hoạch đã lưu'],
  ['dữ liệu bản mới hơn', '{"schemaVersion":2}', 'phiên bản Fishstream mới hơn'],
]) {
  uiTest(`${label}: có thông báo, mở hồ sơ mẫu`, async ({ main }) => {
    has(main('notices'), part);
    equal(main('expected'), '3.000.000 đ');
  }, () => {
    const storage = createFakeStorage();
    storage.data.set('fishstream:v1:demo-student:2026-12-22', raw);
    return { storage };
  });
}

uiTest('conflict: báo kế hoạch đã đổi, giữ nháp, tải được bản mới', async (app) => {
  await app.click('try');
  await app.type('800.000');
  const other = app.newStore();
  other.startNewTrial({ priceText: '100.000' });
  other.requestCommit();
  await app.click('commit');
  await app.click('accept');
  equal(app.dialog('confirm').open, false);
  equal(app.dialog('trial').open, true);
  equal(app.$('#trial-price').value, '800.000');
  has(app.$('dialog [data-part="notices"]').textContent, 'Kế hoạch đã thay đổi');
  has(app.$('dialog [data-part="notices"]').textContent, 'bỏ bản nháp');
  app.$('dialog [data-action="reload"]').click();
  await tick();
  equal(app.dialog('trial').open, false);
  equal(app.main('expected'), '3.100.000 đ');
  equal(app.main('notices'), '');
});

uiTest('conflict khi chỉ giữ trong phiên: báo sẽ mất gì, tải được bản mới', async (app) => {
  app.storage.failWrite = true;
  await app.commit('200.000');
  app.storage.failWrite = false;
  const other = app.newStore();
  other.startNewTrial({ priceText: '100.000' });
  other.requestCommit();
  await app.click('try');
  await app.type('50.000');
  await app.click('commit');
  has(app.$('dialog [data-part="notices"]').textContent, 'kế hoạch chỉ giữ trong phiên này');
  // Hủy vẫn giữ kế hoạch trong phiên; Tổng quan còn nút tải bản mới.
  await app.click('cancel');
  equal(app.main('expected'), '3.200.000 đ');
  app.$('main [data-action="reload"]').click();
  await tick();
  equal(app.main('expected'), '3.100.000 đ');
  equal(app.main('notices'), '');
});

uiTest('bấm đồng ý hai lần chỉ thêm một khoản', async ({ click, type, $, state }) => {
  await click('try');
  await type('800.000');
  await click('commit');
  $('[data-action="accept"]').click();
  $('[data-action="accept"]').click();
  await tick();
  equal(state().plan.plannedItems.length, 3);
  equal(state().plan.revision, 1);
});
