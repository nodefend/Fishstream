/**
 * Lớp mỏng quanh Supabase JS SDK, chỉ dùng khi có cấu hình. SDK nạp qua CDN ESM với phiên bản cố định,
 * nên chế độ khách và bộ test không tải gì từ mạng.
 *
 * Giao diện trả về (bộ test dùng bản giả có cùng giao diện):
 *   getUser() → {id, email} | null
 *   signIn(email, password), signUp(email, password) → {user} | {error}
 *   signOut()
 *   onSessionLost(listener)
 *   fetchState(userId) → {state, version} | null      (ném lỗi khi mạng hoặc máy chủ lỗi)
 *   insertState(userId, state) → {version} | {conflict: true} | {error}
 *   updateState(userId, state, expectedVersion) → {version} | {conflict: true} | {error}
 */
export const SUPABASE_SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const TABLE = 'user_states';
const userOf = (user) => (user ? { id: user.id, email: user.email } : null);
const sessionRejected = (status, error) => status === 401 || ['PGRST301', 'PGRST303'].includes(error.code);
const writeError = (status, error) => ({ error: error.message, ...(sessionRejected(status, error) && { sessionLost: true }) });

export async function createSupabaseCloud({ url, anonKey }, { importSdk = () => import(SUPABASE_SDK_URL) } = {}) {
  const { createClient } = await importSdk();
  const client = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });

  return {
    async getUser() {
      const { data } = await client.auth.getSession();
      return userOf(data?.session?.user ?? null);
    },
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      return error ? { error: error.message } : { user: userOf(data.user) };
    },
    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) return { error: error.message };
      // Dự án còn bật "Confirm email" thì chưa có phiên đăng nhập.
      if (!data.session) return { error: 'confirm_required' };
      return { user: userOf(data.user) };
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw new Error(error.message);
    },
    onSessionLost(listener) {
      client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') listener();
      });
    },
    async fetchState(userId) {
      const { data, error, status } = await client.from(TABLE).select('state_json, version').eq('user_id', userId).maybeSingle();
      if (error) throw Object.assign(new Error(error.message), { sessionLost: sessionRejected(status, error) });
      return data ? { state: data.state_json, version: data.version } : null;
    },
    async insertState(userId, state) {
      const { error, status } = await client.from(TABLE).insert({ user_id: userId, state_json: state, version: 1 });
      if (error) return error.code === '23505' ? { conflict: true } : writeError(status, error);
      return { version: 1 };
    },
    // Khóa lạc quan: chỉ cập nhật khi version trên máy chủ còn đúng bằng version client đang giữ.
    async updateState(userId, state, expectedVersion) {
      const { data, error, status } = await client.from(TABLE)
        .update({ state_json: state, version: expectedVersion + 1 })
        .eq('user_id', userId).eq('version', expectedVersion)
        .select('version');
      if (error) return writeError(status, error);
      return data.length > 0 ? { version: data[0].version } : { conflict: true };
    },
  };
}
