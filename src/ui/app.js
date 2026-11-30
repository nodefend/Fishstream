import { describeGoalCommitted, describeSettingsSaved } from '../explain/goal-templates.js';
import { describeCommitted } from '../explain/templates.js';
import { createCompare } from './compare.js';
import { createConfirm } from './confirm.js';
import { createGoalCompare, createGoalForm, createGoalPreview } from './goal-dialogs.js';
import { createGoalPage } from './goal-page.js';
import { createOverview } from './overview.js';
import { createSettings } from './settings.js';
import { createShell } from './shell.js';
import { createSimulator } from './simulator.js';

/** Nối màn hình với store. Trả hàm gỡ app. */
export function mountApp(root, { store, sampleItemIds }) {
  /** Các giá đã chọn đem so sánh trong lần thử này, kèm kết quả store trả về. */
  let compared = [];
  let editedItemId = null;
  let currentPage = 'overview';

  function openPage(id) {
    currentPage = id;
    shell.showMessage('');
    if (id === 'settings') settings.fill(store.getState());
    shell.show(id);
  }

  function openTrial(result) {
    if (result.status !== 'started') return;
    compared = [];
    shell.showMessage('');
    simulator.open(store.getState());
  }

  function finish(message) {
    for (const dialog of [confirm, simulator, goalPreview, goalCompare, goalForm]) dialog.close();
    shell.showMessage(message);
  }

  function handleCommit(result) {
    if (result.status === 'committed') {
      finish(describeCommitted(result.persisted));
    } else if (result.status === 'needs_confirmation') {
      confirm.open(store.getState().trial.draft.item, result.confirmation);
    } else {
      // conflict: thông báo hiện trong màn thử, nháp vẫn còn.
      confirm.close();
      simulator.focusPrice();
    }
  }

  function reload() {
    store.reload();
    settings.fill(store.getState());
    finish('Đã tải bản kế hoạch mới.');
  }

  function startGoal() {
    if (store.startGoalDraft().status !== 'started') return;
    if (currentPage !== 'goal') openPage('goal');
    shell.showMessage('');
    goalForm.open(store.getState());
  }

  const overview = createOverview({
    sampleItemIds,
    onTry() {
      editedItemId = null;
      const added = store.getState().plan.plannedItems
        .filter(({ id }) => !sampleItemIds.includes(id)).length;
      const name = added === 0 ? 'Khoản muốn mua' : `Khoản muốn mua ${added + 1}`;
      openTrial(store.startNewTrial({ name }));
    },
    onEdit(itemId) {
      editedItemId = itemId;
      openTrial(store.startEditTrial(itemId));
    },
    onGoal() {
      if (store.getState().goal) openPage('goal');
      else startGoal();
    },
  });

  const goalPage = createGoalPage({ onStart: startGoal });

  const settings = createSettings({
    onPreview: (texts) => store.previewSettings(texts),
    onSave(texts) {
      const result = store.saveSettings(texts);
      if (result.status !== 'committed') return;
      settings.fill(store.getState());
      shell.showMessage(describeSettingsSaved(result.persisted));
    },
  });

  const shell = createShell({
    pages: [
      { id: 'overview', label: 'Tổng quan', page: overview },
      { id: 'goal', label: 'Mục tiêu', page: goalPage },
      { id: 'settings', label: 'Thiết lập', page: settings },
    ],
    onOpen: openPage,
    onReload: reload,
  });

  const simulator = createSimulator({
    onPrice: (text) => store.changePrice(text),
    onCompare() {
      const { trial } = store.getState();
      const { amount } = trial.draft.item;
      if (!compared.some((option) => option.amount === amount)) {
        compared.push({ amount, result: trial.evaluation.trial });
        compared.sort((a, b) => a.amount - b.amount);
      }
      compare.open(trial.evaluation.current, compared);
    },
    onCommit: () => handleCommit(store.requestCommit()),
    onClose() {
      if (store.getState().trial) store.cancelTrial();
      overview.focus(editedItemId);
    },
    onReload: reload,
  });

  const compare = createCompare({ onClose: () => simulator.focusPrice() });

  const confirm = createConfirm({
    onAccept: (shown) => handleCommit(store.confirmCommit(shown)),
    onClose() {
      const { trial } = store.getState();
      if (trial?.confirmation) store.rejectCommit();
      if (trial) simulator.focusPrice();
    },
  });

  const goalForm = createGoalForm({
    onChange: (field, text) => store.changeGoal(field, text),
    onSimulate() {
      const { evaluation } = store.getState().goalDraft;
      if (evaluation && evaluation.result.remaining > 0) goalCompare.open(evaluation);
    },
    onClose() {
      if (store.getState().goalDraft) store.cancelGoal();
      goalPage.focus();
    },
    onReload: reload,
  });

  const goalCompare = createGoalCompare({
    onSelect(optionId) {
      if (store.selectGoalOption(optionId).status !== 'selected') return;
      goalPreview.open(store.getState().goalDraft);
    },
    onClose() { if (store.getState().goalDraft) goalForm.focus(); },
  });

  const goalPreview = createGoalPreview({
    onCommit() {
      const result = store.commitGoal();
      if (result.status === 'committed') {
        finish(describeGoalCommitted(result.persisted));
      } else {
        // conflict: thông báo và nút tải bản mới nằm ở biểu mẫu, nháp vẫn còn.
        goalPreview.close();
        goalCompare.close();
      }
    },
    onClose() {},
  });

  function render(state) {
    shell.render(state);
    overview.render(state);
    goalPage.render(state);
    if (state.trial) simulator.render(state);
    if (state.goalDraft) goalForm.render(state);
  }

  root.replaceChildren(
    shell.node, simulator.node, compare.node, confirm.node,
    goalForm.node, goalCompare.node, goalPreview.node,
  );
  const unsubscribe = store.subscribe(render);
  render(store.getState());
  openPage('overview');
  return () => {
    unsubscribe();
    root.replaceChildren();
  };
}
