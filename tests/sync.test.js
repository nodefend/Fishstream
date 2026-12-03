import { createStore } from '../src/app/store.js';
import { demoProfiles, studentDemo } from '../src/data/demo-profiles.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { loadSupabaseConfig } from '../src/sync/config.js';
import { createSyncAdapter } from '../src/sync/sync-adapter.js';
import { DEMO_ACCOUNTS } from '../src/ui/account.js';
import { mountApp } from '../src/ui/app.js';
import { createFakeCloudServer } from './fake-cloud.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, equal, test, throws } from './harness.js';
import { has, tick } from './ui-helper.js';

// Chặng 7: tài khoản và đồng bộ cloud. Chạy offline với Supabase giả (tests/fake-cloud.js).

const basePlan = studentDemo.plan;
const keyOfProfile = ({ plan }) => `fishstream:v1:${plan.profileId}:${plan.asOf}`;
const KEY = keyOfProfile(studentDemo);
const profileOf = (profileId) => [studentDemo, ...demoProfiles].find(({ plan }) => plan.profileId === profileId);
const MINH = 'demo.minh@fishstream.app';
const LAN = 'demo.lan@fishstream.app';
const PASSWORD = 'Demo@123456';
const accounts = [{ email: MINH, password: PASSWORD, id: 'uid-minh' }, { email: LAN, password: PASSWORD, id: 'uid-lan' }];

/** Store của một hồ sơ, giống src/app/demo.js, đọc ghi qua adapter. */
function storeOf(sync, profile = studentDemo) {
  return createStore({
    basePlan: profile.plan, goalTemplate: createCarGoalTemplate(), recurringHistory: profile.recurringHistory,
    getStorage: () => sync.getStorage(),
  });
}
/** Một phiên (tab) mới: localStorage riêng, client Supabase riêng trên cùng server. */
function session(server, options = {}, profile = studentDemo) {
  const local = createFakeStorage();
  const sync = createSyncAdapter({
    cloud: server ? server.client(options) : null, planKey: keyOfProfile(profile), getLocal: () => local,
  });
  return { local, sync, store: storeOf(sync, profile) };
}
const balanceOf = (store) => store.getState().plan.balance;
const setBalance = (store, text) => store.saveSettings({ balanceText: text, reserveText: '300.000' });
async function waitFor(condition, label, ms = 3000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error(`Hết giờ chờ: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

// Cấu hình

test('cấu hình Supabase: thiếu tệp, thiếu khóa hoặc URL sai thì về chế độ khách; đủ thì trả cấu hình', async () => {
  equal(await loadSupabaseConfig(() => Promise.reject(new Error('404'))), null);
  equal(await loadSupabaseConfig(async () => ({ SUPABASE_URL: '', SUPABASE_ANON_KEY: '' })), null);
  equal(await loadSupabaseConfig(async () => ({ SUPABASE_URL: 'https://abc.supabase.co' })), null);
  equal(await loadSupabaseConfig(async () => ({ SUPABASE_URL: 'ftp://abc', SUPABASE_ANON_KEY: 'k' })), null);
  equal(await loadSupabaseConfig(async () => ({ SUPABASE_URL: 'https://abc.supabase.co/rest', SUPABASE_ANON_KEY: 'k' })), null);
  deepEqual(await loadSupabaseConfig(async () => ({ SUPABASE_URL: ' https://abc.supabase.co/ ', SUPABASE_ANON_KEY: ' anon ' })),
    { url: 'https://abc.supabase.co', anonKey: 'anon' });
  deepEqual(await loadSupabaseConfig(async () => ({ SUPABASE_URL: 'http://localhost:54321', SUPABASE_ANON_KEY: 'k' })),
    { url: 'http://localhost:54321', anonKey: 'k' });
});

// Lớp Supabase với SDK giả: kiểm câu lệnh gửi đi và cách đọc kết quả

function fakeSdk(responses) {
  const queries = [];
  const signOutCalls = [];
  let authChanged;
  const auth = {
    getSession: async () => ({ data: { session: responses.session ?? null } }),
    signInWithPassword: async () => responses.auth.shift(),
    signUp: async () => responses.auth.shift(),
    signOut: async (options) => { signOutCalls.push(options); return {}; },
    onAuthStateChange(listener) { authChanged = listener; },
  };
  const from = (table) => {
    const query = { table, ops: [] };
    const chain = {};
    for (const op of ['select', 'eq', 'update', 'insert', 'maybeSingle']) {
      chain[op] = (...args) => { query.ops.push([op, ...args]); return chain; };
    }
    chain.then = (resolve, reject) => { queries.push(query); return Promise.resolve(responses.db.shift()).then(resolve, reject); };
    return chain;
  };
  return { queries, signOutCalls, emitAuth: (event) => authChanged(event),
    importSdk: async () => ({ createClient: (url, key, options) => ({ url, key, options, auth, from }) }) };
}

test('lớp Supabase: update lọc theo user_id và version, không dòng nào khớp là xung đột; insert trùng là xung đột', async () => {
  const { createSupabaseCloud } = await import('../src/sync/supabase-cloud.js');
  const sdk = fakeSdk({
    auth: [{ data: { user: { id: 'u1', email: MINH } }, error: null }, { data: { user: { id: 'u2' }, session: null }, error: null },
      { data: {}, error: { message: 'Invalid login credentials' } }],
    db: [{ data: { state_json: { a: 1 }, version: 3 }, error: null }, { data: [{ version: 4 }], error: null },
      { data: [], error: null }, { error: { code: '23505', message: 'duplicate key' } }, { error: null }],
  });
  const cloud = await createSupabaseCloud({ url: 'https://x.supabase.co', anonKey: 'anon' }, { importSdk: sdk.importSdk });
  deepEqual(await cloud.signIn(MINH, PASSWORD), { user: { id: 'u1', email: MINH } });
  deepEqual(await cloud.signUp('b@x', 'p'), { error: 'confirm_required' });
  deepEqual(await cloud.signIn(MINH, 'sai'), { error: 'Invalid login credentials' });
  equal(await cloud.getUser(), null);
  deepEqual(await cloud.fetchState('u1'), { state: { a: 1 }, version: 3 });
  deepEqual(await cloud.updateState('u1', { a: 2 }, 3), { version: 4 });
  deepEqual(await cloud.updateState('u1', { a: 3 }, 3), { conflict: true });
  deepEqual(await cloud.insertState('u1', { a: 1 }), { conflict: true });
  deepEqual(await cloud.insertState('u2', { b: 1 }), { version: 1 });
  deepEqual(sdk.queries[1].ops, [
    ['update', { state_json: { a: 2 }, version: 4 }], ['eq', 'user_id', 'u1'], ['eq', 'version', 3], ['select', 'version'],
  ]);
  deepEqual(sdk.queries.map(({ table }) => table), Array(5).fill('user_states'));
  deepEqual(sdk.queries[4].ops, [['insert', { user_id: 'u2', state_json: { b: 1 }, version: 1 }]]);
});

test('lớp Supabase: đăng xuất scope local và nhận SIGNED_OUT, làm mới token không làm mất phiên', async () => {
  const { createSupabaseCloud } = await import('../src/sync/supabase-cloud.js');
  const sdk = fakeSdk({});
  const cloud = await createSupabaseCloud({ url: 'https://x.supabase.co', anonKey: 'anon' }, { importSdk: sdk.importSdk });
  let lost = 0;
  cloud.onSessionLost(() => { lost += 1; });
  sdk.emitAuth('INITIAL_SESSION');
  sdk.emitAuth('TOKEN_REFRESHED');
  equal(lost, 0);
  await cloud.signOut();
  deepEqual(sdk.signOutCalls, [{ scope: 'local' }]);
  sdk.emitAuth('SIGNED_OUT');
  equal(lost, 1);
});

test('lớp Supabase: REST trả lỗi phiên thì báo mất phiên, lỗi máy chủ vẫn là lỗi đồng bộ', async () => {
  const { createSupabaseCloud } = await import('../src/sync/supabase-cloud.js');
  const sdk = fakeSdk({ db: [
    { status: 401, error: { message: 'JWT expired' } },
    { status: 401, error: { code: 'PGRST301', message: 'JWT expired' } },
    { status: 500, error: { message: 'Server error' } },
  ] });
  const cloud = await createSupabaseCloud({ url: 'https://x.supabase.co', anonKey: 'anon' }, { importSdk: sdk.importSdk });
  const error = await cloud.fetchState('u1').catch((caught) => caught);
  deepEqual([error.message, error.sessionLost], ['JWT expired', true]);
  deepEqual(await cloud.updateState('u1', {}, 1), { error: 'JWT expired', sessionLost: true });
  deepEqual(await cloud.insertState('u1', {}), { error: 'Server error' });
});

// Chế độ khách

test('chế độ khách: không có cloud thì dùng localStorage như cũ, đăng nhập báo chưa cấu hình', async () => {
  const { local, sync, store } = session(null);
  await sync.init();
  deepEqual(sync.getState(), { available: false, mode: 'guest', status: 'local', error: null, version: null, user: null });
  equal(sync.getStorage(), local);
  equal(setBalance(store, '5.000.000').status, 'committed');
  equal(JSON.parse(local.data.get(KEY)).plan.balance, 5_000_000);
  equal((await sync.signIn(MINH, PASSWORD)).status, 'unavailable');
  equal(sync.getState().mode, 'guest');
});

// Đăng nhập, đăng xuất

test('đăng nhập: sai mật khẩu báo lỗi và vẫn là khách; đúng thì chuyển sang cloud; đăng xuất về dữ liệu cục bộ', async () => {
  const server = createFakeCloudServer(accounts);
  const { local, sync, store } = session(server);
  setBalance(store, '1.234.000');
  const localRaw = local.data.get(KEY);
  deepEqual(await sync.signIn(MINH, 'sai'), { status: 'error', error: 'Invalid login credentials' });
  equal((await sync.signIn(' ', '')).status, 'invalid');
  equal(sync.getState().mode, 'guest');

  equal((await sync.signIn(MINH, PASSWORD)).status, 'signed_in');
  deepEqual([sync.getState().mode, sync.getState().status, sync.getState().user], ['cloud', 'synced', { id: 'uid-minh', email: MINH }]);
  equal(sync.getStorage() === local, false);
  store.reload();
  // Tài khoản mới chưa có dòng trên cloud: mở hồ sơ mẫu, không lấy dữ liệu khách.
  equal(balanceOf(store), basePlan.balance);
  setBalance(store, '5.000.000');
  await sync.flush();
  equal(server.row(MINH).state.plan.balance, 5_000_000);
  equal(local.data.get(KEY), localRaw);

  equal((await sync.signOut()).status, 'signed_out');
  deepEqual([sync.getState().mode, sync.getState().status, sync.getState().user], ['guest', 'local', null]);
  equal(sync.getStorage(), local);
  store.reload();
  equal(balanceOf(store), 1_234_000);
});

test('đăng ký tài khoản mới: vào cloud ngay, lần lưu đầu tạo dòng version 1; email đã có thì báo lỗi', async () => {
  const server = createFakeCloudServer(accounts);
  const { sync, store } = session(server);
  equal((await sync.signUp(MINH, PASSWORD)).status, 'error');
  equal((await sync.signUp('moi@fishstream.app', 'Matkhau@1')).status, 'signed_in');
  store.reload();
  setBalance(store, '2.000.000');
  await sync.flush();
  deepEqual([server.row('moi@fishstream.app').version, server.row('moi@fishstream.app').state.plan.balance], [1, 2_000_000]);
});

// Tách dữ liệu theo user_id

test('tách dữ liệu: Minh và Lan mỗi người một dòng; phiên này không đọc ghi được dòng của người kia', async () => {
  const server = createFakeCloudServer(accounts);
  const minh = session(server);
  await minh.sync.signIn(MINH, PASSWORD);
  minh.store.reload();
  setBalance(minh.store, '5.000.000');
  await minh.sync.flush();

  const lan = session(server);
  await lan.sync.signIn(LAN, PASSWORD);
  lan.store.reload();
  equal(balanceOf(lan.store), basePlan.balance);
  setBalance(lan.store, '7.000.000');
  await lan.sync.flush();
  deepEqual([server.row(MINH).state.plan.balance, server.row(LAN).state.plan.balance], [5_000_000, 7_000_000]);

  const lanClient = server.client({ user: LAN });
  let refused = null;
  try {
    await lanClient.fetchState('uid-minh');
  } catch (error) {
    refused = error.message;
  }
  has(refused ?? '', 'row-level security');
});

// Đồng bộ lưu, tải

test('đồng bộ: phiên còn hạn tự tải dữ liệu cloud khi mở app; mỗi lần lưu tăng version đúng 1', async () => {
  const server = createFakeCloudServer(accounts);
  const first = session(server);
  await first.sync.signIn(MINH, PASSWORD);
  first.store.reload();
  setBalance(first.store, '5.000.000');
  await first.sync.flush();
  setBalance(first.store, '5.100.000');
  setBalance(first.store, '5.200.000');
  equal(first.sync.getState().status, 'saving');
  await first.sync.flush();
  // Hai lần lưu liền nhau được gom: version 1 → 2 → 3 hoặc ít hơn, nhưng bản cuối luôn lên cloud.
  equal(server.row(MINH).state.plan.balance, 5_200_000);
  equal(first.sync.getState().status, 'synced');
  equal(first.sync.getState().version, server.row(MINH).version);

  // Mở lại app ở thiết bị khác, Supabase còn phiên của Minh.
  const second = session(server, { user: MINH });
  await second.sync.init();
  const store = storeOf(second.sync);
  deepEqual([second.sync.getState().mode, balanceOf(store)], ['cloud', 5_200_000]);
  const before = server.row(MINH).version;
  setBalance(store, '6.000.000');
  await second.sync.flush();
  deepEqual([server.row(MINH).version, server.row(MINH).state.plan.balance], [before + 1, 6_000_000]);
});

// Xung đột version

test('xung đột: hai phiên cùng ghi thì phiên sau không ghi đè, báo xung đột; tải lại bản mới nhất rồi ghi tiếp được', async () => {
  const server = createFakeCloudServer(accounts);
  const a = session(server);
  const b = session(server);
  await a.sync.signIn(MINH, PASSWORD);
  a.store.reload();
  setBalance(a.store, '5.000.000');
  await a.sync.flush();
  await b.sync.signIn(MINH, PASSWORD);
  b.store.reload();
  equal(balanceOf(b.store), 5_000_000);

  setBalance(a.store, '5.500.000');
  await a.sync.flush();
  const winner = server.row(MINH);
  setBalance(b.store, '9.999.000');
  await b.sync.flush();
  equal(b.sync.getState().status, 'conflict');
  deepEqual(server.row(MINH), winner);
  // Phiên đang xung đột không đẩy thêm lần nào cho tới khi tải lại.
  setBalance(b.store, '8.888.000');
  await b.sync.flush();
  deepEqual(server.row(MINH), winner);
  // Lần đầu của A là insert; sau đó một update của A và một update bị từ chối của B.
  equal(server.calls.filter(([kind]) => kind === 'update').length, 2);

  equal((await b.sync.reloadFromCloud()).status, 'reloaded');
  b.store.reload();
  deepEqual([b.sync.getState().status, balanceOf(b.store), b.sync.getState().version], ['synced', 5_500_000, winner.version]);
  setBalance(b.store, '6.000.000');
  await b.sync.flush();
  deepEqual([server.row(MINH).version, server.row(MINH).state.plan.balance], [winner.version + 1, 6_000_000]);
});

test('đổi phiên khi lần đẩy cũ còn chạy: kết quả trễ của Minh không ghi vào phiên Lan', async () => {
  const server = createFakeCloudServer(accounts);
  const base = server.client();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  // Client có lần ghi đầu tiên bị giữ lại, như mạng chậm.
  let held = true;
  const slow = { ...base, async insertState(...args) {
    if (held) { held = false; await gate; }
    return base.insertState(...args);
  } };
  const local = createFakeStorage();
  const sync = createSyncAdapter({ cloud: slow, planKey: KEY, getLocal: () => local });
  const store = storeOf(sync);
  await sync.signIn(MINH, PASSWORD);
  store.reload();
  setBalance(store, '5.000.000');
  const pending = sync.flush();
  // Không chờ lần đẩy của Minh: đăng xuất và đăng nhập Lan ngay.
  await sync.signOut();
  await sync.signIn(LAN, PASSWORD);
  store.reload();
  release();
  await pending;
  deepEqual([sync.getState().user.email, sync.getState().version, sync.getState().status], [LAN, null, 'synced']);
  setBalance(store, '7.000.000');
  await sync.flush();
  deepEqual([sync.getState().status, server.row(LAN).version, server.row(LAN).state.plan.balance], ['synced', 1, 7_000_000]);
});

test('mất phiên khi đang lưu: bỏ lần ghi chờ và kết quả cũ, giữ hàng đợi phiên mới và dữ liệu khách', async () => {
  const base = createFakeCloudServer(accounts).client();
  let finishMinh;
  let finishLan;
  const minhWrite = new Promise((resolve) => { finishMinh = resolve; });
  const lanWrite = new Promise((resolve) => { finishLan = resolve; });
  const requests = [];
  const cloud = { ...base, insertState(id, state) {
    requests.push([id, state.value]);
    return id === 'uid-minh' ? minhWrite : lanWrite;
  } };
  const local = createFakeStorage();
  local.setItem(KEY, 'bản lưu khách');
  const sync = createSyncAdapter({ cloud, planKey: KEY, getLocal: () => local });
  await sync.signIn(MINH, PASSWORD);
  const oldStorage = sync.getStorage();
  oldStorage.setItem(KEY, JSON.stringify({ value: 1 }));
  const oldJob = sync.flush();
  oldStorage.setItem(KEY, JSON.stringify({ value: 2 }));
  base.expireSession();
  deepEqual([sync.getState().mode, sync.getState().status, sync.getState().user], ['guest', 'session_lost', null]);
  throws(() => oldStorage.setItem(KEY, JSON.stringify({ value: 3 })), /Kho cloud đã đóng/);

  await sync.signIn(LAN, PASSWORD);
  sync.getStorage().setItem(KEY, JSON.stringify({ value: 4 }));
  const newJob = sync.flush();
  deepEqual(requests, [['uid-minh', 1], ['uid-lan', 4]]);
  finishMinh({ version: 99 });
  await oldJob;
  equal(sync.flush(), newJob);
  deepEqual([sync.getState().user.email, sync.getState().version, sync.getState().status], [LAN, null, 'saving']);
  finishLan({ version: 1 });
  await newJob;
  deepEqual([sync.getState().version, sync.getState().status], [1, 'synced']);
  equal(local.getItem(KEY), 'bản lưu khách');
});

test('mất phiên khi đang tải: kết quả đến trễ không thay cache tài khoản mới', async () => {
  const server = createFakeCloudServer(accounts);
  server.seed(LAN, { value: 'Lan' }, 3);
  const base = server.client();
  let finishMinh;
  const minhLoad = new Promise((resolve) => { finishMinh = resolve; });
  const cloud = { ...base, fetchState: (id) => (id === 'uid-minh' ? minhLoad : base.fetchState(id)) };
  const sync = createSyncAdapter({ cloud, planKey: KEY, getLocal: createFakeStorage });
  const oldLogin = sync.signIn(MINH, PASSWORD);
  await waitFor(() => sync.getState().status === 'loading', 'đang tải bản Minh');
  base.expireSession();
  equal(sync.getState().status, 'session_lost');
  equal((await sync.signIn(LAN, PASSWORD)).status, 'signed_in');
  finishMinh({ state: { value: 'Minh' }, version: 99 });
  equal((await oldLogin).status, 'stale_session');
  deepEqual([sync.getState().user.email, sync.getState().version, JSON.parse(sync.getStorage().getItem(KEY))],
    [LAN, 3, { value: 'Lan' }]);
});

test('máy chủ từ chối JWT khi đồng bộ: quay về bản khách và báo cần đăng nhập lại', async () => {
  const base = createFakeCloudServer(accounts).client();
  const cloud = { ...base, async insertState() { return { error: 'JWT expired', sessionLost: true }; } };
  const local = createFakeStorage();
  local.setItem(KEY, 'bản lưu khách');
  const sync = createSyncAdapter({ cloud, planKey: KEY, getLocal: () => local });
  await sync.signIn(MINH, PASSWORD);
  sync.getStorage().setItem(KEY, '{}');
  await sync.flush();
  deepEqual([sync.getState().mode, sync.getState().status], ['guest', 'session_lost']);
  equal(sync.getStorage(), local);
  equal(local.getItem(KEY), 'bản lưu khách');
});

test('lỗi mạng khi tải dữ liệu cloud: ở lại chế độ khách và báo lỗi, không mất dữ liệu cục bộ', async () => {
  const server = createFakeCloudServer(accounts);
  const { local, sync, store } = session(server);
  setBalance(store, '1.000.000');
  const raw = local.data.get(KEY);
  const broken = { ...server.client(), signIn: async () => ({ user: { id: 'uid-minh', email: MINH } }), fetchState: async () => { throw new Error('Failed to fetch'); } };
  const offline = createSyncAdapter({ cloud: broken, planKey: KEY, getLocal: () => local });
  deepEqual(await offline.signIn(MINH, PASSWORD), { status: 'error', error: 'Failed to fetch' });
  deepEqual([offline.getState().mode, offline.getState().status], ['guest', 'error']);
  equal(offline.getStorage(), local);
  equal(local.data.get(KEY), raw);
  equal(sync.getState().mode, 'guest');
});

// Dữ liệu mẫu của hai tài khoản dùng thử

test('dữ liệu mẫu supabase/demo-states.json: mở được bằng app, có số dư, mục tiêu, giao dịch, thực đơn 7 ngày', async () => {
  const fixture = await (await fetch(new URL('../supabase/demo-states.json', import.meta.url))).json();
  deepEqual(fixture.accounts.map(({ email }) => email), DEMO_ACCOUNTS.map(({ email }) => email));
  // Tài khoản Minh mở hồ sơ Minh, Lan mở hồ sơ Lan (mốc 01/12/2026).
  deepEqual(fixture.accounts.map(({ state }) => state.profileId), ['demo-minh', 'demo-lan']);
  for (const { email, state } of fixture.accounts) {
    const profile = profileOf(state.profileId);
    const local = createFakeStorage();
    local.data.set(keyOfProfile(profile), JSON.stringify(state));
    const store = createStore({
      basePlan: profile.plan, goalTemplate: createCarGoalTemplate(), recurringHistory: profile.recurringHistory,
      getStorage: () => local,
    });
    const { plan, source, notice, goal, menu } = store.getState();
    deepEqual([source, notice], ['saved', null], email);
    equal(plan.balance > 0, true, email);
    equal(goal !== null && goal.progress !== null, true, email);
    equal(plan.transactions.length >= 4, true, email);
    deepEqual([menu.days, menu.meals.length, menu.meals.some(({ status }) => status === 'eaten')], [7, 14, true], email);
  }
  deepEqual(fixture.accounts.map(({ state }) => state.plan.balance), [7_755_000, 5_025_000]);
});

// Giao diện tài khoản

async function withAccountApp(server, run, profile = studentDemo) {
  const root = document.createElement('div');
  document.body.append(root);
  const { local, sync, store } = session(server, {}, profile);
  await sync.init();
  const unmount = mountApp(root, { store, sampleItemIds: profile.plan.plannedItems.map(({ id }) => id), account: sync });
  const $ = (selector) => root.querySelector(selector);
  const click = async (action) => { $(`[data-action="${action}"]`).click(); await tick(); };
  try {
    await run({ $, click, sync, store, local, main: (part) => $(`main [data-part="${part}"]`).textContent });
  } finally {
    unmount();
    root.remove();
  }
}

test('giao diện: không cấu hình Supabase thì header ghi Chế độ khách / cục bộ, không có nút đăng nhập', () => withAccountApp(null, async ({ $ }) => {
  equal($('[data-part="sync-status"]').textContent, 'Chế độ khách / cục bộ');
  equal($('[data-action="account-login"]').hidden, true);
  equal($('[data-action="account-logout"]').hidden, true);
  equal($('[data-part="sync-conflict"]').hidden, true);
}));

test('giao diện: đăng nhập bằng nút điền nhanh, đồng bộ, xung đột rồi tải lại bản mới nhất, đăng xuất', async () => {
  const fixture = await (await fetch(new URL('../supabase/demo-states.json', import.meta.url))).json();
  const server = createFakeCloudServer(accounts);
  server.seed(MINH, fixture.accounts[0].state, 4);
  await withAccountApp(server, async ({ $, click, sync, main }) => {
    equal($('[data-part="sync-status"]').textContent, 'Chế độ khách / cục bộ');
    await click('account-login');
    const dialog = $('dialog[aria-labelledby="account-title"]');
    equal(dialog.open, true);
    await click('account-fill-lan');
    equal($('#account-email').value, LAN);
    await click('account-fill-minh');
    deepEqual([$('#account-email').value, $('#account-password').value], [MINH, PASSWORD]);
    $('#account-password').value = 'sai';
    await click('account-signin');
    await waitFor(() => $('[data-part="account-error"]').textContent !== '', 'báo lỗi mật khẩu');
    equal($('[data-part="account-error"]').textContent, 'Email hoặc mật khẩu chưa đúng.');
    await click('account-fill-minh');
    await click('account-signin');
    await waitFor(() => sync.getState().mode === 'cloud', 'đăng nhập Minh');
    await tick();
    equal(dialog.open, false);
    equal($('[data-part="sync-status"]').textContent, 'Đã đồng bộ cloud');
    equal($('[data-part="account-email"]').textContent, MINH);
    equal(main('balance'), '7.755.000 đ');
    has(main('message'), 'Đã đăng nhập demo.minh@fishstream.app');

    // Lưu: Đang lưu... rồi Đã đồng bộ cloud, version tăng 1.
    $('[data-nav="settings"]').click();
    await tick();
    $('#settings-balance').value = '2.500.000';
    $('#settings-balance').dispatchEvent(new Event('input', { bubbles: true }));
    // Đọc huy hiệu ngay sau cú bấm, trước khi lần đẩy (bất đồng bộ) kịp xong.
    $('[data-action="settings-save"]').click();
    equal($('[data-part="sync-status"]').textContent, 'Đang lưu...');
    await sync.flush();
    await tick();
    equal($('[data-part="sync-status"]').textContent, 'Đã đồng bộ cloud');
    deepEqual([server.row(MINH).version, server.row(MINH).state.plan.balance], [5, 2_500_000]);

    // Thiết bị khác ghi trước: lần lưu ở đây bị chặn, có nút tải lại.
    const other = server.client({ user: MINH });
    const newer = server.row(MINH).state;
    newer.plan.balance = 7_777_000;
    newer.plan.revision += 1;
    equal((await other.updateState('uid-minh', newer, 5)).version, 6);
    $('#settings-balance').value = '1.111.000';
    $('#settings-balance').dispatchEvent(new Event('input', { bubbles: true }));
    await click('settings-save');
    await sync.flush();
    equal($('[data-part="sync-status"]').textContent, 'Xung đột dữ liệu cloud');
    equal($('[data-part="sync-conflict"]').hidden, false);
    equal(server.row(MINH).state.plan.balance, 7_777_000);
    await click('cloud-reload');
    await waitFor(() => sync.getState().status === 'synced', 'tải lại từ cloud');
    await tick();
    equal($('[data-part="sync-conflict"]').hidden, true);
    has(main('message'), 'Đã tải lại bản mới nhất từ cloud.');
    $('[data-nav="overview"]').click();
    await tick();
    equal(main('balance'), '7.777.000 đ');

    await click('account-logout');
    // App nạp lại kế hoạch từ localStorage của khách (đang trống nên là số dư mẫu 10.800.000 đ của hồ sơ Minh).
    await waitFor(() => main('balance') === '10.800.000 đ', 'nạp lại dữ liệu khách sau đăng xuất');
    equal(sync.getState().mode, 'guest');
    equal($('[data-part="sync-status"]').textContent, 'Chế độ khách / cục bộ');
    equal($('[data-action="account-login"]').hidden, false);
    has(main('message'), 'Đã đăng xuất');
  }, profileOf('demo-minh'));
});
