/**
 * Supabase giả cho test offline. Một server giữ bảng user_states và danh sách tài khoản; mỗi lần gọi client()
 * là một phiên (tab hoặc thiết bị) có phiên đăng nhập riêng, cùng giao diện với src/sync/supabase-cloud.js.
 * Mô phỏng RLS: một phiên chỉ đọc ghi được dòng có user_id của chính mình.
 */
export function createFakeCloudServer(accounts = []) {
  const users = new Map(accounts.map(({ email, password, id }) => [email, { id, email, password }]));
  const rows = new Map();
  const calls = [];
  let nextUser = 1;

  function client({ user: initial = null } = {}) {
    let session = initial ? { id: users.get(initial).id, email: initial } : null;
    const listeners = new Set();
    function expireSession() {
      session = null;
      for (const listener of listeners) listener();
    }
    const own = (userId) => {
      if (!session || session.id !== userId) throw new Error('new row violates row-level security policy');
    };
    return {
      async getUser() { return session && { ...session }; },
      async signIn(email, password) {
        const found = users.get(email);
        if (!found || found.password !== password) return { error: 'Invalid login credentials' };
        session = { id: found.id, email };
        return { user: { ...session } };
      },
      async signUp(email, password) {
        if (users.has(email)) return { error: 'User already registered' };
        const created = { id: `new-user-${nextUser += 1}`, email, password };
        users.set(email, created);
        session = { id: created.id, email };
        return { user: { ...session } };
      },
      async signOut() { expireSession(); },
      onSessionLost(listener) { listeners.add(listener); },
      expireSession,
      async fetchState(userId) {
        own(userId);
        calls.push(['fetch', userId]);
        const row = rows.get(userId);
        return row ? { state: structuredClone(row.state), version: row.version } : null;
      },
      async insertState(userId, state) {
        own(userId);
        calls.push(['insert', userId]);
        if (rows.has(userId)) return { conflict: true };
        rows.set(userId, { state: structuredClone(state), version: 1 });
        return { version: 1 };
      },
      async updateState(userId, state, expectedVersion) {
        own(userId);
        calls.push(['update', userId, expectedVersion]);
        const row = rows.get(userId);
        if (!row || row.version !== expectedVersion) return { conflict: true };
        rows.set(userId, { state: structuredClone(state), version: expectedVersion + 1 });
        return { version: expectedVersion + 1 };
      },
    };
  }

  return {
    client,
    calls,
    /** Đọc thẳng bảng như service_role (bỏ qua RLS), để test đối chiếu. */
    row: (email) => {
      const row = rows.get(users.get(email)?.id);
      return row && { state: structuredClone(row.state), version: row.version };
    },
    seed(email, state, version = 1) { rows.set(users.get(email).id, { state: structuredClone(state), version }); },
  };
}
