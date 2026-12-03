/**
 * Đọc cấu hình Supabase từ `src/config/supabase-config.js`. Tệp thật bị gitignore; bản mẫu là
 * `supabase-config.example.js`. Thiếu tệp, thiếu khóa hoặc URL sai thì trả null để app chạy chế độ khách.
 * importer được truyền vào để test chạy offline.
 * @returns {Promise<{url: string, anonKey: string} | null>}
 */
export async function loadSupabaseConfig(importer = () => import('../config/supabase-config.js')) {
  let mod;
  try {
    mod = await importer();
  } catch {
    return null;
  }
  const url = String(mod?.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = String(mod?.SUPABASE_ANON_KEY ?? '').trim();
  if (!anonKey || !/^https:\/\/[^\s/]+$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) return null;
  return { url, anonKey };
}
