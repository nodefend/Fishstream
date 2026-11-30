/** @import { Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';

const SCHEMA_VERSION = 1;

/** Chỉ giữ dữ liệu đầu vào của kế hoạch. Số dẫn xuất luôn được tính lại. */
function pickPlan(plan) {
  return {
    profileId: plan.profileId,
    revision: plan.revision,
    balance: plan.balance,
    reserve: plan.reserve,
    asOf: plan.asOf,
    periodEnd: plan.periodEnd,
    plannedItems: plan.plannedItems.map(({ id, name, amount, dueDate, status }) => (
      { id, name, amount, dueDate, status }
    )),
  };
}

/** Kế hoạch hợp lệ, hoặc báo lỗi. */
function readPlan(data, profileId, stageId) {
  if (data.profileId !== profileId || data.stageId !== stageId) throw new Error('Sai hồ sơ');
  const plan = pickPlan(data.plan);
  if (plan.profileId !== profileId || plan.asOf !== stageId) throw new Error('Sai kế hoạch');
  if (!Number.isSafeInteger(plan.revision) || plan.revision < 1) throw new Error('Sai phiên bản');
  if (plan.plannedItems.some(({ name }) => typeof name !== 'string')) throw new Error('Sai tên khoản');
  if (new Set(plan.plannedItems.map(({ id }) => id)).size !== plan.plannedItems.length) {
    throw new Error('Trùng khoản');
  }
  calculateBudget(plan);
  return plan;
}

/**
 * Nơi lưu kế hoạch của một hồ sơ và mốc.
 * getStorage là hàm vì chỉ riêng việc đọc window.localStorage đã có thể báo lỗi.
 *
 * @param {{profileId: string, stageId: string, getStorage?: () => Storage}} options
 */
export function createPlanStorage({ profileId, stageId, getStorage = () => globalThis.localStorage }) {
  const key = `fishstream:v1:${profileId}:${stageId}`;
  let knownRaw = null;
  let writable = true;

  function backUp(raw) {
    const storage = getStorage();
    for (let n = 1; ; n += 1) {
      const backupKey = `${key}:corrupt:${n}`;
      const existing = storage.getItem(backupKey);
      if (existing === raw) return;
      if (existing === null) {
        storage.setItem(backupKey, raw);
        return;
      }
    }
  }

  return {
    key,

    /** @returns {{status: 'empty' | 'loaded' | 'corrupt' | 'unsupported' | 'unavailable', plan?: Plan}} */
    load() {
      writable = true;
      try {
        knownRaw = getStorage().getItem(key);
      } catch {
        return { status: 'unavailable' };
      }
      if (knownRaw === null) return { status: 'empty' };

      try {
        const data = JSON.parse(knownRaw);
        if (Number.isInteger(data.schemaVersion) && data.schemaVersion > SCHEMA_VERSION) {
          // Dữ liệu của bản ứng dụng mới hơn: không đọc và không ghi đè.
          writable = false;
          return { status: 'unsupported' };
        }
        if (data.schemaVersion !== SCHEMA_VERSION) throw new Error('Sai schemaVersion');
        return { status: 'loaded', plan: readPlan(data, profileId, stageId) };
      } catch {
        try {
          backUp(knownRaw);
        } catch {
          writable = false; // Chưa sao lưu được thì không ghi đè bản hỏng.
        }
        return { status: 'corrupt' };
      }
    },

    /** Dữ liệu đã bị nơi khác (ví dụ tab khác) đổi kể từ lần đọc/ghi cuối. */
    hasChanged() {
      try {
        return getStorage().getItem(key) !== knownRaw;
      } catch {
        return false;
      }
    },

    /** @param {Plan} plan @returns {'saved' | 'conflict' | 'unavailable'} */
    save(plan) {
      if (!writable) return 'unavailable';
      try {
        const storage = getStorage();
        if (storage.getItem(key) !== knownRaw) return 'conflict';
        const raw = JSON.stringify({
          schemaVersion: SCHEMA_VERSION, profileId, stageId, plan: pickPlan(plan),
        });
        storage.setItem(key, raw);
        knownRaw = raw;
        return 'saved';
      } catch {
        return 'unavailable';
      }
    },
  };
}
