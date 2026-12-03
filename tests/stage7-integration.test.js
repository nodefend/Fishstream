import { isPlanKey, mountDemo, planKeyOf } from '../src/app/demo.js';
import { createSyncAdapter } from '../src/sync/sync-adapter.js';
import { createFakeCloudServer } from './fake-cloud.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test } from './harness.js';
import { has, tick } from './ui-helper.js';

// Tích hợp Chặng 7 với hồ sơ mẫu (src/app/demo.js), theo đúng đường của src/main.js. Supabase giả (tests/fake-cloud.js).

const MINH = 'demo.minh@fishstream.app';
const LAN = 'demo.lan@fishstream.app';
const PASSWORD = 'Demo@123456';
const accounts = [{ email: MINH, password: PASSWORD, id: 'uid-minh' }, { email: LAN, password: PASSWORD, id: 'uid-lan' }];
const lanKey = 'fishstream:v1:demo-lan:2026-12-01';

async function waitFor(condition, label, ms = 3000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error(`Hết giờ chờ: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function seededServer() {
  const fixture = await (await fetch(new URL('../supabase/demo-states.json', import.meta.url))).json();
  const server = createFakeCloudServer(accounts);
  for (const { email, state } of fixture.accounts) server.seed(email, state, 1);
  return server;
}

/**
 * Một tab của app như main.js: adapter đồng bộ, mountDemo, dựng lại khi đổi tài khoản. reload() giả lập tải lại
 * trang: localStorage giữ nguyên, phiên Supabase còn hạn thì vẫn đăng nhập.
 */
async function withTab(server, run, { local = createFakeStorage(), user = null } = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  let sync;
  let cloud;
  let unmount = null;
  function start(notice = null) {
    unmount?.();
    unmount = mountDemo(root, { getStorage: () => local, sync, notice, onAccountChanged: start });
  }
  async function open(sessionUser) {
    cloud = server?.client({ user: sessionUser }) ?? null;
    sync = createSyncAdapter({
      cloud, isPlanKey, keyOf: planKeyOf, getLocal: () => local,
    });
    await sync.init();
    start();
  }
  await open(user);
  const $ = (selector) => root.querySelector(selector);
  const action = (id) => $(`[data-action="${id}"]`).click();
  const fill = (id, value) => {
    const input = $(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const tab = {
    $, local, action, fill,
    get sync() { return sync; },
    expireSession() { cloud.expireSession(); },
    text: (part) => $(`[data-part="${part}"]`)?.textContent ?? null,
    go: (page) => $(`[data-nav="${page}"]`).click(),
    answerAll() { for (const id of ['daily', 'compare', 'saving', 'detailed']) $(`[data-answer="${id}"]`).click(); },
    choose: (profile) => $(`[data-profile="${profile}"]`).click(),
    switchProfile() { tab.go('settings'); action('switch-profile'); },
    setBalance(value) { tab.go('settings'); fill('settings-balance', value); action('settings-save'); tab.go('overview'); },
    async reload() { unmount?.(); await open(sync.getState().user?.email ?? null); },
    async signIn(email) {
      action('account-login');
      action(email === MINH ? 'account-fill-minh' : 'account-fill-lan');
      action('account-signin');
      await waitFor(() => sync.getState().mode === 'cloud' && tab.text('account-email') === email, `đăng nhập ${email}`);
      await tick();
    },
    async signOut() {
      action('account-logout');
      await waitFor(() => sync.getState().mode === 'guest' && tab.text('sync-status') === 'Chế độ khách / cục bộ', 'đăng xuất');
      await tick();
    },
  };
  try {
    await run(tab);
  } finally {
    await tick();
    unmount?.();
    root.remove();
  }
}

const snapshot = (local) => JSON.stringify([...local.data.entries()].sort());

test('tích hợp đăng xuất: nút Đăng xuất chuyển về khách ngay cả khi còn lần ghi chờ', async () => {
  const server = await seededServer();
  let finishWrite;
  const write = new Promise((resolve) => { finishWrite = resolve; });
  const slowServer = { ...server, client(options) {
    const base = server.client(options);
    return { ...base, updateState: () => write };
  } };
  await withTab(slowServer, async (tab) => {
    tab.answerAll();
    tab.choose('demo-lan');
    tab.action('onboarding-use-sample');
    const guest = snapshot(tab.local);
    await tab.signIn(MINH);
    tab.setBalance('8.000.000');
    const oldJob = tab.sync.flush();
    tab.setBalance('9.000.000');
    try {
      tab.action('account-logout');
      await waitFor(() => tab.text('balance') === '4.500.000 đ', 'đăng xuất trước khi lần ghi xong');
      has(tab.text('message'), 'Đã đăng xuất');
    } finally {
      finishWrite({ version: 2 });
      await oldJob;
    }
    equal(tab.text('sync-status'), 'Chế độ khách / cục bộ');
    equal(snapshot(tab.local), guest);
  });
});

test('tích hợp mất phiên: quay về đúng dữ liệu khách, báo đăng nhập lại và nạp tài khoản mới', async () => {
  const server = await seededServer();
  await withTab(server, async (tab) => {
    tab.answerAll();
    tab.choose('demo-lan');
    tab.action('onboarding-use-sample');
    tab.setBalance('3.333.000');
    const guest = snapshot(tab.local);
    await tab.signIn(MINH);
    equal(tab.text('balance'), '7.755.000 đ');
    tab.expireSession();
    deepEqual([tab.text('active-profile'), tab.text('balance'), tab.text('sync-status')],
      ['Lan · Dữ liệu mẫu', '3.333.000 đ', 'Cần đăng nhập lại']);
    has(tab.text('message'), 'Hãy đăng nhập lại');
    equal(tab.text('account-email'), '');
    equal(snapshot(tab.local), guest);
    await tab.signIn(LAN);
    deepEqual([tab.text('balance'), tab.text('sync-status')], ['5.025.000 đ', 'Đã đồng bộ cloud']);
    equal(snapshot(tab.local), guest);
  });
});

test('tích hợp khách: có Supabase nhưng chưa đăng nhập, đổi Minh/Lan và tải lại vẫn nạp đúng từng hồ sơ', async () => {
  const server = await seededServer();
  await withTab(server, async (tab) => {
    tab.answerAll();
    tab.choose('demo-minh');
    tab.action('onboarding-use-sample');
    equal(tab.text('active-profile'), 'Minh · Dữ liệu mẫu');
    equal(tab.text('sync-status'), 'Chế độ khách / cục bộ');
    equal(tab.$('[data-action="account-login"]').hidden, false);
    tab.setBalance('9.000.000');
    tab.switchProfile();
    tab.choose('demo-lan');
    tab.action('onboarding-use-sample');
    equal(tab.text('balance'), '4.500.000 đ');
    await tab.reload();
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Lan · Dữ liệu mẫu', '4.500.000 đ']);
    tab.switchProfile();
    tab.choose('demo-minh');
    tab.action('onboarding-resume');
    equal(tab.text('balance'), '9.000.000 đ');
    await tab.reload();
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Minh · Dữ liệu mẫu', '9.000.000 đ']);
    // Chưa đăng nhập thì không có lần ghi nào lên cloud.
    equal(server.calls.length, 0);
  });
});

test('tích hợp tài khoản: đăng nhập Minh → đăng xuất → đăng nhập Lan, mỗi tài khoản nạp đúng bản lưu; đăng xuất về đúng dữ liệu khách', async () => {
  const server = await seededServer();
  await withTab(server, async (tab) => {
    // Khách dùng hồ sơ Lan với số dư riêng.
    tab.answerAll();
    tab.choose('demo-lan');
    tab.action('onboarding-use-sample');
    tab.setBalance('3.333.000');
    const guest = snapshot(tab.local);

    await tab.signIn(MINH);
    deepEqual([tab.text('active-profile'), tab.text('balance'), tab.text('sync-status')],
      ['Minh · Dữ liệu mẫu', '7.755.000 đ', 'Đã đồng bộ cloud']);
    has(tab.text('message'), 'Đã đăng nhập demo.minh@fishstream.app');
    tab.go('settings');
    equal(tab.$('[data-action="switch-profile"]'), null);
    tab.go('history');
    has(tab.text('history'), 'Thưởng dự án');
    tab.setBalance('7.800.000');
    await tab.sync.flush();
    deepEqual([server.row(MINH).version, server.row(MINH).state.plan.balance, server.row(MINH).state.profileId],
      [2, 7_800_000, 'demo-minh']);
    equal(snapshot(tab.local), guest);

    await tab.signOut();
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Lan · Dữ liệu mẫu', '3.333.000 đ']);
    has(tab.text('message'), 'Đã đăng xuất');
    // Chế độ khách lại có nút Đổi hồ sơ.
    tab.go('settings');
    equal(tab.$('[data-action="switch-profile"]') !== null, true);
    tab.go('overview');

    await tab.signIn(LAN);
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Lan · Dữ liệu mẫu', '5.025.000 đ']);
    tab.go('history');
    has(tab.text('history'), 'Học bổng');
    // Tải lại trang khi còn phiên: vẫn là Lan trên cloud.
    await tab.reload();
    deepEqual([tab.sync.getState().user.email, tab.text('balance')], [LAN, '5.025.000 đ']);
    await tab.signOut();
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Lan · Dữ liệu mẫu', '3.333.000 đ']);
    equal(snapshot(tab.local), guest);
    equal(JSON.parse(tab.local.getItem(lanKey)).plan.balance, 3_333_000);
    // Bản cloud của Minh không bị phiên Lan đụng tới.
    deepEqual([server.row(MINH).version, server.row(LAN).version], [2, 1]);
  });
});

test('tích hợp tài khoản mới: chưa có bản lưu cloud thì mở hồ sơ 4.000.000 đ, lần lưu đầu tạo dòng của hồ sơ đó', async () => {
  const server = await seededServer();
  await withTab(server, async (tab) => {
    equal(tab.text('onboarding-progress') !== null, true);
    tab.answerAll();
    tab.choose('demo-minh');
    tab.action('onboarding-use-sample');
    tab.action('account-login');
    tab.fill('account-email', 'moi@fishstream.app');
    tab.fill('account-password', 'Matkhau@1');
    tab.action('account-signup');
    await waitFor(() => tab.sync.getState().mode === 'cloud', 'đăng ký');
    await tick();
    deepEqual([tab.text('active-profile'), tab.text('balance')], ['Demo 4.000.000 đ · Dữ liệu mẫu', '4.000.000 đ']);
    tab.setBalance('4.100.000');
    await tab.sync.flush();
    deepEqual([server.row('moi@fishstream.app').version, server.row('moi@fishstream.app').state.profileId], [1, 'demo-student']);
  });
});

test('tích hợp xung đột: hai phiên cùng tài khoản, phiên dùng bản cũ được cảnh báo và không ghi đè bản mới', async () => {
  const server = await seededServer();
  await withTab(server, async (a) => {
    await withTab(server, async (b) => {
      equal(b.text('balance'), '7.755.000 đ');
      a.setBalance('8.000.000');
      await a.sync.flush();
      const newer = server.row(MINH);
      equal(newer.version, 2);
      b.setBalance('1.000.000');
      await b.sync.flush();
      await tick();
      equal(b.text('sync-status'), 'Xung đột dữ liệu cloud');
      equal(b.$('[data-part="sync-conflict"]').hidden, false);
      deepEqual(server.row(MINH), newer);
      b.action('cloud-reload');
      await waitFor(() => b.text('sync-status') === 'Đã đồng bộ cloud', 'tải lại bản mới');
      await tick();
      deepEqual([b.text('balance'), b.text('active-profile')], ['8.000.000 đ', 'Minh · Dữ liệu mẫu']);
      has(b.text('message'), 'Đã tải lại bản mới nhất từ cloud.');
    }, { user: MINH });
  }, { user: MINH });
});
