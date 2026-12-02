import { createStore } from '../src/app/store.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { mountApp } from '../src/ui/app.js';
import { createFakeStorage } from './fake-storage.js';
import { equal, test } from './harness.js';

// Sự kiện close của dialog đến sau lời gọi close(). Theo dõi từng lần đóng để chờ đúng sự kiện đó,
// thay vì chờ một khoảng thời gian.
const pendingCloses = [];
const watched = new WeakSet();
/** Sự kiện close của một hộp đến theo đúng thứ tự các lần đóng hộp đó. */
function markArrived(dialog) {
  const index = pendingCloses.findIndex((pending) => pending.dialog === dialog);
  if (index !== -1) pendingCloses.splice(index, 1)[0].resolve();
}
const { close: nativeClose } = HTMLDialogElement.prototype;
HTMLDialogElement.prototype.close = function close(...args) {
  if (this.open) {
    if (!watched.has(this)) {
      watched.add(this);
      // Gắn sau handler của app nên chạy sau cùng: lúc báo thì app đã xử lý xong.
      this.addEventListener('close', (event) => { if (event.isTrusted) markArrived(this); });
    }
    const pending = { dialog: this };
    pending.arrived = new Promise((resolve) => { pending.resolve = resolve; });
    pendingCloses.push(pending);
  }
  return nativeClose.apply(this, args);
};

/** Chờ mọi sự kiện close đang đợi tới nơi. 10 giây chỉ là mức báo lỗi, không phải thời gian chờ. */
export async function tick() {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Sự kiện close không tới sau 10 giây')), 10_000);
  });
  try {
    while (pendingCloses.length > 0) {
      await Promise.race([Promise.all(pendingCloses.map(({ arrived }) => arrived)), late]);
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Giữ sự kiện close thật lại trước khi app nhận, rồi phát lại khi release(). Dùng để dựng đúng thứ tự
 * "hộp cũ đóng, hộp mới mở, close của hộp cũ mới tới".
 */
export function holdCloses() {
  const held = [];
  const hold = (event) => {
    event.stopImmediatePropagation();
    held.push(event.target);
    markArrived(event.target);
  };
  document.addEventListener('close', hold, true);
  return {
    get count() { return held.length; },
    release() {
      document.removeEventListener('close', hold, true);
      for (const dialog of held.splice(0)) dialog.dispatchEvent(new Event('close'));
    },
  };
}

async function withApp(run, { storage = createFakeStorage(), basePlan = createStudentPlan(), recurringHistory } = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  let nextId = 0;
  const newStore = () => createStore({
    basePlan,
    recurringHistory,
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `item-${nextId += 1}`,
  });
  let store;
  let unmount;
  const open = () => {
    unmount?.();
    store = newStore();
    unmount = mountApp(root, { store, sampleItemIds: ['rent', 'living'] });
  };
  open();

  const $ = (selector) => root.querySelector(selector);
  const main = (part) => $(`main [data-part="${part}"]`).textContent;
  const app = {
    storage, newStore, $, main,
    state: () => store.getState(),
    reopen: open,
    dialog: (name) => $(`dialog[aria-labelledby="${name}-title"]`),
    trialText: () => $('[data-plan="trial"]').textContent,
    async click(action) { $(`[data-action="${action}"]`).click(); await tick(); },
    async go(page) { $(`[data-nav="${page}"]`).click(); await tick(); },
    async fill(id, text) {
      $(`#${id}`).value = text;
      $(`#${id}`).dispatchEvent(new Event('input', { bubbles: true }));
      await tick();
    },
    type: (text) => app.fill('trial-price', text),
    async edit(id) { $(`[data-edit="${id}"]`).click(); await tick(); },
    async select(id) { $(`[data-select="${id}"]`).click(); await tick(); },
    async commit(text) {
      await app.click('try');
      await app.type(text);
      await app.click('commit');
      if (app.dialog('confirm').open) await app.click('accept');
    },
    async commitGoal(id) {
      await app.click('goal');
      await app.click('simulate');
      await app.select(id);
      await app.click('goal-commit');
    },
  };
  try {
    await run(app);
  } finally {
    unmount();
    root.remove();
  }
}

export const has = (text, part) => equal(text.includes(part), true, `"${text}" chứa "${part}"`);
export const uiTest = (name, run, options) => (
  test(`giao diện: ${name}`, () => withApp(run, options?.()))
);
