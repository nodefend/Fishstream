/** @import { Plan } from '../core/types.js' */
import { calculateBudget } from '../core/budget.js';
import { toUtcDay } from '../core/dates.js';
import { assertContributions } from '../core/goal-progress.js';
import { assertLedger, usesExtendedLedger } from '../core/ledger.js';
import { assertStoredMenu, pickStoredMenu } from '../core/menu.js';
import { canCommit, evaluateGoal } from '../simulation/goal-draft.js';

// 1: Chặng 1, chưa có lộ trình. 2: thêm plan.goal. 3: thêm plan.transactions và trạng thái 'paid'.
// 4: một khoản có thể có nhiều giao dịch. Cùng các trường với bản 3, nhưng app bản 3 coi khoản trả một phần
// là dữ liệu hỏng, nên phải tăng số để app đó không đọc và không ghi đè.
// 5: giao dịch Ăn uống độc lập và thực đơn. Bản chỉ có dữ liệu cũ tiếp tục ghi theo bản 4.
// 6: plan.goal.contributions, tiền đã để riêng cho mục tiêu. App bản 5 đọc được bản này nhưng sẽ bỏ trường mới
// khi lưu lại, nên phải tăng số để app đó không đọc và không ghi đè. Bản chưa có lần ghi nhận nào ghi như cũ.
// 7: sổ mở rộng: khoản thu, dòng đảo, bản sửa (reverses, replaces), danh mục ngoài Ăn uống và danh mục cho thanh
// toán khoản dự kiến. App bản 6 coi các dòng này là dữ liệu hỏng, nên tăng số để app đó không đọc và không ghi đè.
// 8: khóa merchantKey của khoản lặp. Bản không có khóa vẫn ghi theo bản 4–7.
const SCHEMA_VERSION = 8;
const EXTENDED_LEDGER_VERSION = 7;
const CONTRIBUTIONS_VERSION = 6;

function pickGoal({ name, target, saved, deadline, optionId, startDate, cashflow, contributions = [] }) {
  return {
    name,
    target,
    saved,
    deadline,
    optionId,
    startDate,
    cashflow: {
      income: cashflow.income,
      essentials: cashflow.essentials,
      monthlyReserve: cashflow.monthlyReserve,
      optional: cashflow.optional.map((item) => ({ id: item.id, name: item.name, amount: item.amount })),
      options: cashflow.options.map(({ id, cuts }) => (
        { id, cuts: cuts.map(({ itemId, amount }) => ({ itemId, amount })) }
      )),
    },
    ...(contributions.length > 0 && {
      contributions: contributions.map(({ id, amount, date }) => ({ id, amount, date })),
    }),
  };
}

/** Chỉ giữ dữ liệu đầu vào của kế hoạch. Số dẫn xuất luôn được tính lại. */
function pickPlan(plan) {
  return {
    profileId: plan.profileId,
    revision: plan.revision,
    balance: plan.balance,
    reserve: plan.reserve,
    asOf: plan.asOf,
    periodEnd: plan.periodEnd,
    plannedItems: plan.plannedItems.map(({ id, name, amount, dueDate, status, merchantKey }) => (
      { id, name, amount, dueDate, status, ...(merchantKey !== undefined && { merchantKey }) }
    )),
    transactions: plan.transactions.map(({
      id, type, name, amount, date, plannedItemId, category, mealId, reverses, replaces,
    }) => (
      { id, type, name, amount, date, ...(plannedItemId !== undefined && { plannedItemId }),
        ...(category !== undefined && { category }), ...(mealId !== undefined && { mealId }),
        ...(reverses !== undefined && { reverses }), ...(replaces !== undefined && { replaces }) }
    )),
    goal: plan.goal ? pickGoal(plan.goal) : null,
    ...(plan.menu && { menu: pickStoredMenu(plan.menu) }),
  };
}

function assertGoal(goal) {
  if (typeof goal.name !== 'string' || goal.name === '') throw new Error('Sai tên mục tiêu');
  if (goal.cashflow.optional.some(({ name }) => typeof name !== 'string')) throw new Error('Sai tên khoản tùy chọn');
  toUtcDay(goal.startDate);
  assertContributions(goal);
  const { selected } = evaluateGoal(goal);
  if (!selected || !canCommit(selected)) throw new Error('Sai phương án');
}

/** Kế hoạch hợp lệ, hoặc báo lỗi. */
function readPlan(data, profileId, stageId) {
  if (data.profileId !== profileId || data.stageId !== stageId) throw new Error('Sai hồ sơ');
  if (data.schemaVersion !== 1 && data.plan.goal === undefined) throw new Error('Thiếu lộ trình');
  // Bản 1 chưa có lộ trình, bản 1 và 2 chưa có giao dịch.
  const plan = pickPlan({
    ...data.plan,
    ...(data.schemaVersion === 1 && { goal: null }),
    ...(data.schemaVersion < 3 && { transactions: [] }),
  });
  if (plan.profileId !== profileId || plan.asOf !== stageId) throw new Error('Sai kế hoạch');
  if (!Number.isSafeInteger(plan.revision) || plan.revision < 1) throw new Error('Sai phiên bản');
  if (plan.plannedItems.some(({ name }) => typeof name !== 'string')) throw new Error('Sai tên khoản');
  if (plan.plannedItems.some(({ merchantKey }) => merchantKey !== undefined
    && (data.schemaVersion < SCHEMA_VERSION || typeof merchantKey !== 'string' || !merchantKey.trim()))) {
    throw new Error('Sai khóa khoản lặp');
  }
  if (new Set(plan.plannedItems.map(({ id }) => id)).size !== plan.plannedItems.length) {
    throw new Error('Trùng khoản');
  }
  calculateBudget(plan);
  assertLedger(plan);
  assertStoredMenu(plan.menu, plan.transactions);
  if (plan.goal) assertGoal(plan.goal);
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
        if (![1, 2, 3, 4, 5, CONTRIBUTIONS_VERSION, EXTENDED_LEDGER_VERSION, SCHEMA_VERSION].includes(data.schemaVersion)) {
          throw new Error('Sai schemaVersion');
        }
        // Bản 1–5 chưa có lần ghi nhận tiền đã dành.
        if (data.schemaVersion < CONTRIBUTIONS_VERSION && data.plan?.goal?.contributions !== undefined) {
          throw new Error('Lần ghi nhận trong bản lưu cũ');
        }
        // Bản 1–6 chưa có sổ mở rộng.
        if (data.schemaVersion < EXTENDED_LEDGER_VERSION && usesExtendedLedger(data.plan?.transactions ?? [])) {
          throw new Error('Sổ mở rộng trong bản lưu cũ');
        }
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
        let schemaVersion = 4;
        if (plan.menu || plan.transactions.some(({ category }) => category)) schemaVersion = 5;
        if (plan.goal?.contributions?.length) schemaVersion = CONTRIBUTIONS_VERSION;
        if (usesExtendedLedger(plan.transactions)) schemaVersion = EXTENDED_LEDGER_VERSION;
        if (plan.plannedItems.some(({ merchantKey }) => merchantKey !== undefined)) schemaVersion = SCHEMA_VERSION;
        const raw = JSON.stringify({ schemaVersion, profileId, stageId, plan: pickPlan(plan) });
        storage.setItem(key, raw);
        knownRaw = raw;
        return 'saved';
      } catch {
        return 'unavailable';
      }
    },
  };
}
