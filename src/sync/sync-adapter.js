/**
 * StorageSyncAdapter: chọn nơi lưu cho store.
 *
 * - Chế độ khách / cục bộ: không có cấu hình Supabase hoặc chưa đăng nhập. getStorage() trả localStorage như cũ.
 * - Chế độ cloud: đã đăng nhập. getStorage() trả một kho trong bộ nhớ của riêng người dùng đó, nạp từ dòng
 *   user_states khi đăng nhập. Mỗi lần store lưu kế hoạch, bản lưu được đẩy lên Supabase với khóa lạc quan:
 *   chỉ ghi khi version trên máy chủ khớp version client đang giữ. Máy chủ đã có bản mới hơn thì báo xung đột,
 *   không ghi đè, chờ người dùng tải lại bản mới nhất.
 *
 * Store vẫn đọc ghi đồng bộ; việc đẩy lên cloud chạy nền và được gom lại khi có nhiều lần lưu liền nhau.
 *
 * Mỗi tài khoản giữ một bản lưu kế hoạch. Có hai cách chỉ khóa của bản lưu đó:
 * - planKey: một khóa cố định;
 * - isPlanKey(key) và keyOf(state): khi app có nhiều hồ sơ, mỗi hồ sơ một khóa. Bản trên cloud được đặt vào
 *   khóa keyOf(state) để app biết mở hồ sơ nào; lần lưu vào bất kỳ khóa kế hoạch nào đều được đẩy lên.
 *
 * @param {{cloud?: object | null, planKey?: string, isPlanKey?: (key: string) => boolean,
 *   keyOf?: (state: object) => string, getLocal?: () => Storage}} options
 */
export function createSyncAdapter({
  cloud = null, planKey = null, isPlanKey = (key) => key === planKey, keyOf = () => planKey,
  getLocal = () => globalThis.localStorage,
}) {
  /** 'guest' | 'cloud' */
  let mode = 'guest';
  /** 'local' | 'loading' | 'saving' | 'synced' | 'conflict' | 'error' */
  let status = 'local';
  let user = null;
  let version = null;
  let cache = null;
  let error = null;
  let dirty = false;
  let pushing = null;
  /** Khóa kế hoạch vừa được ghi (hoặc vừa nạp từ cloud); lần đẩy lấy bản lưu ở khóa này. */
  let activeKey = null;
  /** Tăng mỗi khi đổi phiên, để lần đẩy của phiên cũ không ghi đè trạng thái phiên mới. */
  let session = 0;
  const listeners = new Set();

  const snapshot = () => ({
    available: Boolean(cloud), mode, status, error, version, user: user && { ...user },
  });
  function emit() {
    const state = snapshot();
    for (const listener of listeners) listener(state);
  }
  function set(next) {
    if ('mode' in next) mode = next.mode;
    if ('status' in next) status = next.status;
    if ('error' in next) error = next.error;
    emit();
  }

  /** Kho trong bộ nhớ có giao diện như Storage. Ghi vào khóa kế hoạch thì đẩy lên cloud. */
  function memoryStorage(entries) {
    const data = new Map(entries);
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem(key, value) {
        data.set(String(key), String(value));
        if (isPlanKey(key)) {
          activeKey = key;
          schedule();
        }
      },
      removeItem: (key) => { data.delete(key); },
    };
  }

  function schedule() {
    if (status === 'conflict') return;
    dirty = true;
    set({ status: 'saving', error: null });
    if (!pushing) pushing = push(session).finally(() => { pushing = null; });
  }

  async function push(owner) {
    while (dirty && owner === session) {
      dirty = false;
      const state = JSON.parse(cache.getItem(activeKey));
      let result;
      try {
        result = version === null
          ? await cloud.insertState(user.id, state)
          : await cloud.updateState(user.id, state, version);
      } catch (caught) {
        result = { error: caught.message };
      }
      if (owner !== session) return;
      if (result.conflict) {
        dirty = false;
        set({ status: 'conflict', error: null });
        return;
      }
      if (result.error) {
        set({ status: 'error', error: result.error });
        return;
      }
      version = result.version;
    }
    if (owner === session) set({ status: 'synced', error: null });
  }

  async function loadRemote() {
    const row = await cloud.fetchState(user.id);
    version = row ? row.version : null;
    activeKey = row ? keyOf(row.state) : null;
    cache = memoryStorage(row ? [[activeKey, JSON.stringify(row.state)]] : []);
    dirty = false;
  }

  async function enter(nextUser) {
    session += 1;
    user = nextUser;
    set({ status: 'loading', error: null });
    try {
      await loadRemote();
    } catch (caught) {
      session += 1;
      user = null;
      cache = null;
      version = null;
      activeKey = null;
      set({ mode: 'guest', status: 'error', error: caught.message });
      return { status: 'error', error: caught.message };
    }
    set({ mode: 'cloud', status: 'synced', error: null });
    return { status: 'signed_in' };
  }

  async function authenticate(kind, email, password) {
    if (!cloud) return { status: 'unavailable' };
    if (!String(email).trim() || !password) return { status: 'invalid' };
    const result = kind === 'up' ? await cloud.signUp(String(email).trim(), password)
      : await cloud.signIn(String(email).trim(), password);
    if (result.error) return { status: 'error', error: result.error };
    return enter(result.user);
  }

  return {
    /** Nơi lưu store đang dùng; gọi lại ở mỗi lần đọc ghi để theo đúng chế độ hiện tại. */
    getStorage: () => (mode === 'cloud' && cache ? cache : getLocal()),
    getState: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Khi mở app: có phiên Supabase còn hạn thì nạp dữ liệu cloud, không thì ở chế độ khách. */
    async init() {
      if (!cloud) return snapshot();
      let current = null;
      try {
        current = await cloud.getUser();
      } catch (caught) {
        set({ status: 'local', error: caught.message });
      }
      if (current) await enter(current);
      return snapshot();
    },
    signIn: (email, password) => authenticate('in', email, password),
    signUp: (email, password) => authenticate('up', email, password),
    async signOut() {
      if (mode !== 'cloud') return { status: 'guest' };
      session += 1;
      try {
        await cloud.signOut();
      } catch {
        // Phiên cục bộ vẫn bỏ; lần sau mở app sẽ hỏi lại máy chủ.
      }
      user = null;
      cache = null;
      version = null;
      activeKey = null;
      dirty = false;
      set({ mode: 'guest', status: 'local', error: null });
      return { status: 'signed_out' };
    },
    /** Bỏ thay đổi chưa đồng bộ, nạp bản mới nhất trên cloud. Dùng sau xung đột. */
    async reloadFromCloud() {
      if (mode !== 'cloud') return { status: 'guest' };
      session += 1;
      set({ status: 'loading', error: null });
      try {
        await loadRemote();
      } catch (caught) {
        set({ status: 'error', error: caught.message });
        return { status: 'error', error: caught.message };
      }
      set({ status: 'synced', error: null });
      return { status: 'reloaded' };
    },
    /** Chờ lần đẩy đang chạy xong (dùng cho test và trước khi đăng xuất). */
    flush: () => pushing ?? Promise.resolve(),
  };
}
