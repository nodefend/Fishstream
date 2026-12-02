import { createStore } from '../src/app/store.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { mountApp } from '../src/ui/app.js';
import { createFakeStorage } from './fake-storage.js';
import { equal, test } from './harness.js';

// Sự kiện close của dialog đến sau, nên chờ một nhịp sau mỗi thao tác.
export const tick = () => new Promise((resolve) => { setTimeout(resolve, 20); });

async function withApp(run, { storage = createFakeStorage(), chatAgent = null } = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  let nextId = 0;
  const newStore = () => createStore({
    basePlan: createStudentPlan(),
    goalTemplate: createCarGoalTemplate(),
    getStorage: () => storage,
    createId: () => `item-${nextId += 1}`,
  });
  let store;
  let unmount;
  const open = () => {
    unmount?.();
    store = newStore();
    unmount = mountApp(root, { store, sampleItemIds: ['rent', 'living'], chatAgent });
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
