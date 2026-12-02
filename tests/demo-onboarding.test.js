import { mountDemo } from '../src/app/demo.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';
import { has, tick } from './ui-helper.js';

const activeKey = 'fishstream:active-demo:v1';
const minhKey = 'fishstream:v1:demo-minh:2026-12-01';
const lanKey = 'fishstream:v1:demo-lan:2026-12-01';
const studentKey = 'fishstream:v1:demo-student:2026-12-22';
const minhMarket = '[data-item="recurring:market:2026-12-07"]';

async function withDemo(run, storage = createFakeStorage()) {
  const root = document.createElement('div');
  document.body.append(root);
  let unmount = mountDemo(root, { getStorage: () => storage });
  const $ = (selector) => root.querySelector(selector);
  const click = (selector) => $(selector).click();
  const action = (id) => click(`[data-action="${id}"]`);
  const choose = (profile) => click(`[data-profile="${profile}"]`);
  const answer = (id) => click(`[data-answer="${id}"]`);
  const go = (page) => click(`[data-nav="${page}"]`);
  const text = (part) => $(`[data-part="${part}"]`).textContent;
  const fill = (id, value) => {
    const input = $(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const reload = () => { unmount(); unmount = mountDemo(root, { getStorage: () => storage }); };
  try {
    await run({ $, storage, click, action, choose, answer, go, text, fill, reload,
      switchProfile() { go('settings'); action('switch-profile'); },
      answerAll() { for (const id of ['daily', 'compare', 'saving', 'detailed']) answer(id); },
    });
  } finally {
    await tick();
    unmount();
    root.remove();
  }
}

test('làm quen: 4 câu, quay lại sửa, báo lỗi số dư và chấp nhận 0 đ', () => withDemo((app) => {
  has(app.text('onboarding-progress'), 'Câu 1/4');
  app.answer('daily');
  app.answer('compare');
  app.action('onboarding-back');
  equal(app.$('[data-answer=compare]').getAttribute('aria-pressed'), 'true');
  app.answer('estimate');
  app.answer('saving');
  app.answer('brief');
  has(app.text('onboarding-progress'), 'Chọn hồ sơ');
  app.choose('demo-minh');
  has(app.text('onboarding-progress'), 'Dữ liệu mẫu');
  has(app.$('[data-action=onboarding-use-sample]').textContent, '10.800.000 đ');
  for (const value of ['', '-1', '1,5', 'abc', '1000000001']) {
    app.fill('onboarding-balance', value);
    app.action('onboarding-use-input');
    equal(app.$('#onboarding-balance').getAttribute('aria-invalid'), 'true', value);
    equal(Boolean(app.$('#onboarding-balance-error').textContent), true, value);
    equal(app.storage.writes, 0, value);
  }
  app.fill('onboarding-balance', '0');
  app.action('onboarding-use-input');
  equal(app.text('active-profile'), 'Minh · Dữ liệu mẫu');
  equal(app.text('balance'), '0 đ');
  deepEqual(JSON.parse(app.storage.getItem(activeKey)), {
    profileId: 'demo-minh', stageId: '2026-12-01', answers: ['daily', 'estimate', 'saving', 'brief'],
  });
  app.reload();
  equal(app.text('balance'), '0 đ');
  app.action('chat-toggle');
  app.fill('chat-question', 'Hôm nay tiêu được bao nhiêu?');
  app.action('chat-send');
  const lastReply = () => app.$('[data-part=chat-messages] > :last-child .chat-text').textContent;
  equal(lastReply().includes('Trừ dự kiến trong kỳ'), false);
  app.fill('chat-question', 'Cách tính ngân sách?');
  app.action('chat-send');
  has(lastReply(), 'Trừ dự kiến trong kỳ');
}));

test('hồ sơ demo: Minh và Lan tách riêng số dư, giao dịch, thực đơn và phản hồi sau khi đổi và tải lại', () => withDemo(async (app) => {
  app.answerAll();
  app.choose('demo-minh');
  app.action('onboarding-use-sample');
  equal(app.text('balance'), '10.800.000 đ');
  has(app.$(minhMarket).textContent, '205.000 đ');
  app.go('settings');
  app.fill('settings-balance', '9.000.000');
  app.action('settings-save');
  app.go('overview');
  app.click(`${minhMarket} [data-recurring-action=dismiss]`);
  has(app.$(minhMarket).textContent, 'Đã bỏ');

  app.go('menu');
  app.fill('menu-days', '3');
  app.action('menu-create');
  equal(app.$('[data-meal-id="2026-12-01:lunch"]') !== null, true);
  app.go('history');
  equal(app.$('[data-transaction]'), null);
  app.action('food-entry');
  app.fill('food-name', 'Khoản của Minh');
  app.fill('food-amount', '100.000');
  app.action('food-confirm');
  await tick();
  has(app.text('history'), 'Khoản của Minh');
  const savedMinh = app.storage.getItem(minhKey);

  app.switchProfile();
  app.choose('demo-lan');
  app.action('onboarding-use-sample');
  equal(app.text('balance'), '4.500.000 đ');
  has(app.$(minhMarket).textContent, '155.000 đ');
  equal(app.$(`${minhMarket} [data-recurring-action=dismiss]`) !== null, true);
  app.go('history');
  equal(app.$('[data-transaction]'), null);
  app.go('menu');
  equal(app.$('[data-action=menu-create]').closest('form').hidden, false);
  equal(app.storage.getItem(minhKey), savedMinh);
  const savedLan = app.storage.getItem(lanKey);
  app.reload();
  equal(app.text('active-profile'), 'Lan · Dữ liệu mẫu');
  equal(app.text('balance'), '4.500.000 đ');

  app.switchProfile();
  app.choose('demo-minh');
  app.action('onboarding-resume');
  equal(app.text('balance'), '8.900.000 đ');
  has(app.$(minhMarket).textContent, 'Đã bỏ');
  app.go('history');
  has(app.text('history'), 'Khoản của Minh');
  app.go('menu');
  equal(app.$('[data-meal-id="2026-12-01:lunch"]') !== null, true);
  equal(app.storage.getItem(minhKey), savedMinh);
  equal(app.storage.getItem(lanKey), savedLan);
}));

test('hồ sơ demo: giữ lối vào hồ sơ 4 triệu và bản lưu cũ', () => withDemo((app) => {
  app.action('onboarding-student');
  equal(app.text('balance'), '4.000.000 đ');
  equal(app.storage.getItem(studentKey), null);
  app.reload();
  has(app.text('active-profile'), 'Demo 4.000.000 đ');
  // Bản cũ chưa có lựa chọn hồ sơ hoạt động.
  const plan = { ...createStudentPlan(), revision: 1, balance: 3_700_000 };
  const raw = JSON.stringify({ schemaVersion: 4, profileId: plan.profileId, stageId: plan.asOf, plan });
  app.storage.data.delete(activeKey);
  app.storage.setItem(studentKey, raw);
  app.reload();
  equal(app.text('balance'), '3.700.000 đ');
  equal(app.storage.getItem(studentKey), raw);
}));

test('hồ sơ demo: từ chối lựa chọn lưu sai mốc và mở lại làm quen', () => withDemo((app) => {
  app.storage.setItem(activeKey, JSON.stringify({
    profileId: 'demo-lan', stageId: '2026-12-22', answers: ['daily', 'compare', 'saving', 'brief'],
  }));
  app.reload();
  has(app.text('onboarding-progress'), 'Câu 1/4');
  equal(app.storage.getItem(lanKey), null);
}));

test('hồ sơ demo: lưu bị chặn thì dữ liệu từng hồ sơ vẫn tách trong phiên', () => {
  const storage = createFakeStorage();
  storage.failWrite = true;
  return withDemo((app) => {
    app.answerAll();
    app.choose('demo-minh');
    app.fill('onboarding-balance', '0');
    app.action('onboarding-use-input');
    has(app.text('profile-session-only'), 'chỉ giữ trong phiên');
    app.switchProfile();
    app.choose('demo-lan');
    app.action('onboarding-use-sample');
    equal(app.text('balance'), '4.500.000 đ');
    app.switchProfile();
    app.choose('demo-minh');
    app.action('onboarding-resume');
    equal(app.text('balance'), '0 đ');
    equal(storage.writes, 0);
  }, storage);
});
