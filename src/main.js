import { createStore } from './app/store.js';
import { createCarGoalTemplate } from './data/sample-car-goal.js';
import { createRecurringStudentPlan, sampleRecurringHistory } from './data/sample-recurring.js';
import { loadSupabaseConfig } from './sync/config.js';
import { createSyncAdapter } from './sync/sync-adapter.js';
import { mountApp } from './ui/app.js';

const basePlan = createRecurringStudentPlan();

// Chặng 7: có cấu hình Supabase thì bật đăng nhập và đồng bộ cloud; không có (hoặc không tải được SDK)
// thì app chạy chế độ khách với localStorage như trước.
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
const sync = createSyncAdapter({ cloud, planKey: `fishstream:v1:${basePlan.profileId}:${basePlan.asOf}` });
await sync.init();

mountApp(document.querySelector('#app'), {
  store: createStore({
    basePlan,
    goalTemplate: createCarGoalTemplate(),
    recurringHistory: sampleRecurringHistory,
    getStorage: () => sync.getStorage(),
  }),
  sampleItemIds: basePlan.plannedItems.map(({ id }) => id),
  account: sync,
});
