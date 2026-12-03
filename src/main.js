import { isPlanKey, mountDemo, planKeyOf } from './app/demo.js';
import { loadSupabaseConfig } from './sync/config.js';
import { createSyncAdapter } from './sync/sync-adapter.js';

// Chặng 7: có cấu hình Supabase thì bật đăng nhập và đồng bộ cloud; không có (hoặc không tải được SDK)
// thì app chạy chế độ khách với localStorage và luồng hồ sơ mẫu như trước.
let cloud = null;
const config = await loadSupabaseConfig();
if (config) {
  try {
    const { createSupabaseCloud } = await import('./sync/supabase-cloud.js');
    cloud = await createSupabaseCloud(config);
  } catch {
    cloud = null;
  }
}
// Mỗi tài khoản giữ một bản lưu; bản lưu đó có thể thuộc bất kỳ hồ sơ nào (khóa theo hồ sơ và mốc).
const sync = createSyncAdapter({ cloud, isPlanKey, keyOf: planKeyOf });
await sync.init();

// Đổi tài khoản (đăng nhập, đăng xuất, tải lại từ cloud) thì dựng lại toàn bộ app, để store và hồ sơ mở đúng
// nơi lưu mới; dữ liệu khách và dữ liệu từng tài khoản không dùng chung store.
const root = document.querySelector('#app');
let unmount = null;
function start(notice = null) {
  unmount?.();
  unmount = mountDemo(root, { sync, notice, onAccountChanged: start });
}
start();
