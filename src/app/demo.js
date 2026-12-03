import { createCarGoalTemplate } from '../data/sample-car-goal.js';
import { demoProfiles, studentDemo } from '../data/demo-profiles.js';
import { createPlanStorage } from '../storage/localStore.js';
import { SESSION_LOST_MESSAGE } from '../ui/account.js';
import { mountApp } from '../ui/app.js';
import { mountOnboarding, validOnboardingAnswers } from '../ui/onboarding.js';
import { createStore } from './store.js';

const activeKey = 'fishstream:active-demo:v1';
const snapshotKey = ({ plan }) => createPlanStorage({ profileId: plan.profileId, stageId: plan.asOf }).key;
const allProfiles = [studentDemo, ...demoProfiles];

/** Khóa bản lưu kế hoạch của một hồ sơ: fishstream:v1:<hồ sơ>:<mốc>. Bản sao hỏng (:corrupt:n) không tính. */
export const isPlanKey = (key) => /^fishstream:v1:[^:]+:[^:]+$/.test(key);
/** Khóa của một bản lưu đã có (state_json trên cloud). */
export const planKeyOf = (state) => `fishstream:v1:${state.profileId}:${state.stageId}`;

/** Hồ sơ của tài khoản cloud: hồ sơ có bản lưu trong kho của tài khoản; chưa có bản lưu thì hồ sơ 4.000.000 đ. */
function cloudProfile(getStorage) {
  return allProfiles.find((profile) => getStorage().getItem(snapshotKey(profile)) !== null) ?? studentDemo;
}

function readActive(getStorage) {
  try {
    const stored = JSON.parse(getStorage().getItem(activeKey));
    const profile = allProfiles.find(({ plan }) => plan.profileId === stored?.profileId && plan.asOf === stored.stageId);
    if (profile && validOnboardingAnswers(stored.answers) && (profile === studentDemo || stored.answers.length)) {
      return { profile, answers: stored.answers };
    }
  } catch {
    // Lựa chọn hồ sơ không hợp lệ hoặc bộ lưu bị chặn thì vẫn có thể mở luồng làm quen.
  }
  try {
    if (getStorage().getItem(snapshotKey(studentDemo)) !== null) return { profile: studentDemo, answers: [] };
  } catch {
    // Bộ lưu bị chặn. Hồ sơ vẫn chạy trong phiên.
  }
  return null;
}

/**
 * Mỗi lần đổi hồ sơ tạo lại app và đọc đúng bản lưu của hồ sơ đó.
 *
 * Có sync (Chặng 7) và đang đăng nhập thì store đọc ghi kho của tài khoản, hồ sơ theo bản lưu cloud, không có
 * luồng làm quen và không đổi hồ sơ (mỗi tài khoản một bản lưu). Chế độ khách giữ nguyên: hồ sơ và lựa chọn hồ sơ
 * nằm trong getStorage (localStorage). Đổi tài khoản thì bên gọi dựng lại toàn bộ qua onAccountChanged.
 */
export function mountDemo(root, {
  getStorage = () => globalThis.localStorage, sync = null, notice = null, onAccountChanged = null,
} = {}) {
  const syncState = sync?.getState();
  const cloud = syncState?.mode === 'cloud';
  const sessionLost = syncState?.status === 'session_lost';
  // Store của màn cloud cũ chỉ giữ kho của chính phiên đó, kể cả khi callback đến sau khi gỡ màn.
  const cloudStorage = cloud ? sync.getStorage() : null;
  const planStorage = cloud ? () => cloudStorage : getStorage;
  let active = cloud ? { profile: cloudProfile(planStorage), answers: [], sessionOnly: false } : readActive(getStorage);
  if (!active && sessionLost) active = { profile: studentDemo, answers: [], sessionOnly: false };
  let unmount = null;
  let pendingNotice = notice ?? (sessionLost ? SESSION_LOST_MESSAGE : null);
  // Trình duyệt có thể từ chối lưu. Giữ riêng phần chỉ tồn tại trong phiên của từng hồ sơ và mốc.
  const sessionStores = new Map();

  function openStore(profile) {
    const key = snapshotKey(profile);
    const existing = sessionStores.get(key);
    if (existing?.getState().source === 'session') return existing;
    const store = createStore({ basePlan: profile.plan, recurringHistory: profile.recurringHistory,
      goalTemplate: createCarGoalTemplate(), getStorage: planStorage });
    sessionStores.set(key, store);
    return store;
  }

  function renderApp(store, moveFocus = false) {
    const { profile, answers, sessionOnly } = active;
    unmount = mountApp(root, {
      store,
      sampleItemIds: profile.plan.plannedItems.map(({ id }) => id),
      profileName: profile.name,
      profileSessionOnly: sessionOnly,
      communication: answers.at(-1),
      onSwitchProfile: cloud ? undefined : showOnboarding,
      account: sync,
      onAccountChanged: onAccountChanged ?? undefined,
      notice: pendingNotice,
    });
    pendingNotice = null;
    if (moveFocus) {
      const heading = root.querySelector('main h1');
      heading.setAttribute('tabindex', '-1');
      heading.focus();
    }
  }

  function activate(profile, answers, store) {
    active = { profile, answers: answers.slice(), sessionOnly: false };
    try {
      getStorage().setItem(activeKey, JSON.stringify({ profileId: profile.plan.profileId, stageId: profile.plan.asOf, answers }));
    } catch {
      active.sessionOnly = true;
    }
    renderApp(store, true);
  }

  function showOnboarding() {
    unmount?.();
    unmount = null;
    mountOnboarding(root, {
      profiles: demoProfiles,
      initialAnswers: active?.answers ?? [],
      onChoose(profile) {
        const store = openStore(profile);
        const { source, plan } = store.getState();
        return {
          saved: source === 'saved' || source === 'session',
          balance: plan.balance,
          finish(answers, balance) {
            if (balance === undefined) {
              activate(profile, answers, openStore(profile));
              return;
            }
            const result = store.saveSettings({ balanceText: String(balance), reserveText: String(plan.reserve) });
            if (result.status === 'conflict') return 'Hồ sơ vừa được lưu ở tab khác. Quay lại chọn hồ sơ để mở kế hoạch mới.';
            if (result.status === 'committed') activate(profile, answers, store);
          },
        };
      },
      onStudentDemo: (answers) => activate(studentDemo, answers, openStore(studentDemo)),
      onCancel: active ? () => renderApp(openStore(active.profile), true) : null,
    });
  }

  if (active) renderApp(openStore(active.profile));
  else showOnboarding();
  return () => { unmount?.(); root.replaceChildren(); };
}
