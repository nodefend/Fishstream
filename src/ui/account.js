import { dialogEl, el, setText } from './dom.js';

/** Hai tài khoản dùng thử cố định, do tools/seed_supabase_demo.py tạo. Chỉ là dữ liệu demo công khai. */
export const DEMO_ACCOUNTS = [
  { id: 'minh', label: 'Minh', email: 'demo.minh@fishstream.app', password: 'Demo@123456' },
  { id: 'lan', label: 'Lan', email: 'demo.lan@fishstream.app', password: 'Demo@123456' },
];

const STATUS_LABELS = {
  local: 'Chế độ khách / cục bộ',
  loading: 'Đang tải từ cloud...',
  saving: 'Đang lưu...',
  synced: 'Đã đồng bộ cloud',
  conflict: 'Xung đột dữ liệu cloud',
  error: 'Chưa đồng bộ được cloud',
};

const AUTH_ERRORS = {
  invalid: 'Nhập email và mật khẩu.',
  unavailable: 'Chưa cấu hình Supabase nên chỉ dùng được chế độ khách.',
  confirm_required: 'Dự án Supabase còn bật xác nhận email. Tắt "Confirm email" rồi đăng ký lại, hoặc xác nhận email trước.',
};

/** Câu báo lỗi đăng nhập dễ hiểu; thông điệp gốc của Supabase giữ ở cuối để dò lỗi. */
function describeAuthError({ status, error }) {
  if (AUTH_ERRORS[status]) return AUTH_ERRORS[status];
  if (AUTH_ERRORS[error]) return AUTH_ERRORS[error];
  if (/invalid login credentials/i.test(error ?? '')) return 'Email hoặc mật khẩu chưa đúng.';
  return `Chưa đăng nhập được${error ? `: ${error}` : '.'}`;
}

/**
 * Góc tài khoản trên header và hộp đăng nhập. Chỉ gọi adapter; đổi chế độ xong thì onChanged(message) để app
 * nạp lại kế hoạch từ nơi lưu mới.
 * @param {{sync: ReturnType<import('../sync/sync-adapter.js').createSyncAdapter>, onChanged: (message: string) => void}} options
 */
export function createAccountBar({ sync, onChanged }) {
  let busy = false;
  const badge = el('span', { class: 'sync-badge', role: 'status', 'data-part': 'sync-status' });
  const email = el('span', { class: 'account-email', 'data-part': 'account-email' });
  const login = el('button', {
    type: 'button', class: 'button small', 'data-action': 'account-login', onclick: () => openDialog(),
  }, 'Đăng nhập / Đăng ký');
  const logout = el('button', {
    type: 'button', class: 'button small', 'data-action': 'account-logout', onclick: () => signOut(),
  }, 'Đăng xuất');
  const conflictText = el('span', {},
    'Dữ liệu trên cloud đã được sửa ở tab hoặc thiết bị khác. Thay đổi mới ở đây chưa được lưu lên cloud.');
  const conflict = el('div', { class: 'sync-conflict', role: 'alert', 'data-part': 'sync-conflict' },
    conflictText,
    el('button', {
      type: 'button', class: 'button small', 'data-action': 'cloud-reload', onclick: () => reloadFromCloud(),
    }, 'Tải lại bản mới nhất từ cloud'));
  const node = el('div', { class: 'account', 'data-part': 'account' }, badge, email, login, logout, conflict);

  // Hộp đăng nhập. Không dùng form để Enter không gửi hai lần; nút nào bấm thì làm việc đó.
  const emailInput = el('input', { id: 'account-email', type: 'email', autocomplete: 'username' });
  const passwordInput = el('input', { id: 'account-password', type: 'password', autocomplete: 'current-password' });
  const error = el('p', { class: 'error', role: 'status', 'data-part': 'account-error' });
  const fills = DEMO_ACCOUNTS.map(({ id, label, email: demoEmail, password }) => el('button', {
    type: 'button', class: 'button small', 'data-action': `account-fill-${id}`,
    onclick() {
      emailInput.value = demoEmail;
      passwordInput.value = password;
      setText(error, '');
    },
  }, `Điền tài khoản ${label}`));
  const signInButton = el('button', {
    type: 'button', class: 'button primary', 'data-action': 'account-signin', onclick: () => authenticate('in'),
  }, 'Đăng nhập');
  const signUpButton = el('button', {
    type: 'button', class: 'button', 'data-action': 'account-signup', onclick: () => authenticate('up'),
  }, 'Đăng ký');
  const dialog = dialogEl({ class: 'panel narrow', 'aria-labelledby': 'account-title', onclose() { setText(error, ''); } },
    el('header', { class: 'panel-head' }, el('h2', { id: 'account-title' }, 'Tài khoản Fishstream')),
    el('div', { class: 'stack' },
      el('p', { class: 'muted' }, 'Đăng nhập để lưu kế hoạch lên cloud và mở lại trên thiết bị khác.'),
      el('div', { class: 'actions', 'data-part': 'account-demo' }, ...fills),
      el('div', {}, el('label', { for: emailInput.id }, 'Email'), emailInput),
      el('div', {}, el('label', { for: passwordInput.id }, 'Mật khẩu'), passwordInput),
      error),
    el('div', { class: 'actions' },
      el('button', {
        type: 'button', class: 'button', 'data-action': 'account-guest', onclick: () => dialog.close(),
      }, 'Dùng thử chế độ khách'),
      signUpButton, signInButton));

  function render(state) {
    setText(badge, STATUS_LABELS[state.status] ?? STATUS_LABELS.local);
    badge.dataset.status = state.status;
    badge.title = state.available ? (state.error ?? '') : 'Chưa cấu hình Supabase: dữ liệu chỉ lưu trên trình duyệt này.';
    setText(email, state.user?.email ?? '');
    email.hidden = !state.user;
    login.hidden = !state.available || state.mode === 'cloud';
    logout.hidden = state.mode !== 'cloud';
    conflict.hidden = state.status !== 'conflict';
  }

  function openDialog() {
    setText(error, '');
    if (!dialog.open) dialog.showModal();
    emailInput.focus();
  }

  async function run(work) {
    if (busy) return null;
    busy = true;
    for (const button of [signInButton, signUpButton, logout, login]) button.disabled = true;
    try {
      return await work();
    } finally {
      busy = false;
      for (const button of [signInButton, signUpButton, logout, login]) button.disabled = false;
    }
  }

  async function authenticate(kind) {
    const result = await run(() => (kind === 'up' ? sync.signUp : sync.signIn)(emailInput.value, passwordInput.value));
    if (!result) return;
    if (result.status !== 'signed_in') {
      setText(error, describeAuthError(result));
      return;
    }
    passwordInput.value = '';
    dialog.close();
    onChanged(`Đã đăng nhập ${sync.getState().user.email}. Kế hoạch được tải từ cloud.`);
  }

  async function signOut() {
    const result = await run(async () => {
      await sync.flush();
      return sync.signOut();
    });
    if (result?.status === 'signed_out') onChanged('Đã đăng xuất. Đang dùng chế độ khách, dữ liệu lưu trên trình duyệt này.');
  }

  async function reloadFromCloud() {
    const result = await run(() => sync.reloadFromCloud());
    if (result?.status === 'reloaded') onChanged('Đã tải lại bản mới nhất từ cloud.');
  }

  sync.subscribe(render);
  render(sync.getState());
  return { node, dialog, openDialog };
}
