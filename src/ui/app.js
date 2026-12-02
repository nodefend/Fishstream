import { describeGoalCommitted, describeSettingsSaved } from '../explain/goal-templates.js';
import {
  describeCommitted, describePaid, describePaymentRefused, describeRemoved, describeRestored,
} from '../explain/templates.js';
import { createCompare } from './compare.js';
import { createChatbox } from './chatbox.js';
import { createConfirm } from './confirm.js';
import { createGoalCompare, createGoalForm, createGoalPreview } from './goal-dialogs.js';
import { createGoalPage } from './goal-page.js';
import { createHistory } from './history.js';
import { createItemConfirm } from './item-confirm.js';
import { createOverview } from './overview.js';
import { createSavingsDialog } from './savings-dialog.js';
import { createSettings } from './settings.js';
import { createShell } from './shell.js';
import { createSimulator } from './simulator.js';

/** Nối màn hình với store. Trả hàm gỡ app. */
export function mountApp(root, { store, sampleItemIds, chatAgent = null }) {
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
    for (const dialog of [confirm, simulator, savings, goalPreview, goalCompare, goalForm]) dialog.close();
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

  /** Tên tự đặt dùng số nhỏ nhất chưa có trong các khoản đang hiện. */
  function suggestName() {
    const used = new Set(store.getState().plan.plannedItems
      .filter(({ status }) => status !== 'dismissed').map(({ name }) => name));
    for (let n = 1; ; n += 1) {
      const name = n === 1 ? 'Khoản muốn mua' : `Khoản muốn mua ${n}`;
      if (!used.has(name)) return name;
    }
  }

  function undoRemove() {
    const result = store.undoRemove();
    shell.showMessage(result.status === 'committed' ? describeRestored(result) : '');
    overview.focus(result.itemId);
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
      openTrial(store.startNewTrial({ name: suggestName() }));
    },
    onEdit(itemId) {
      editedItemId = itemId;
      openTrial(store.startEditTrial(itemId));
    },
    onPay: (item) => payConfirm.open(item),
    onRemove: (item) => removeConfirm.open(item),
    onGoal() {
      if (store.getState().goal) openPage('goal');
      else startGoal();
    },
  });

  const payConfirm = createItemConfirm({
    id: 'pay',
    title: 'Ghi nhận đã thanh toán?',
    note: 'Chỉ ghi khi bạn đã trả đủ khoản này. Số dư thực tế sẽ giảm đúng số tiền trên. '
      + 'App không chuyển tiền và chưa hoàn tác được lần ghi này.',
    acceptLabel: 'Xác nhận đã thanh toán',
    onAccept(itemId) {
      const result = store.payItem(itemId);
      if (result.status === 'committed') {
        shell.showMessage(describePaid(result), {
          id: 'view-history',
          label: 'Xem lịch sử',
          onClick() {
            openPage('history');
            history.focus();
          },
        });
        shell.focusAction();
      } else {
        shell.showMessage(describePaymentRefused(result));
        overview.focusPay(itemId);
      }
    },
    onCancel: (itemId) => overview.focusPay(itemId),
  });

  const removeConfirm = createItemConfirm({
    id: 'remove',
    title: 'Xóa khoản muốn mua?',
    note: 'Khoản này sẽ ra khỏi kế hoạch dự kiến. Số dư thực tế không đổi.',
    acceptLabel: 'Xóa khoản này',
    onAccept(itemId) {
      const result = store.removeItem(itemId);
      if (result.status === 'committed') {
        shell.showMessage(describeRemoved(result), { id: 'undo', label: 'Hoàn tác', onClick: undoRemove });
        shell.focusAction();
      } else {
        // conflict: thông báo chung và nút tải bản mới đã hiện ở đầu trang.
        shell.showMessage('');
        overview.focus(itemId);
      }
    },
    onCancel: (itemId) => overview.focusRemove(itemId),
  });

  const history = createHistory();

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
      { id: 'history', label: 'Lịch sử', page: history },
      { id: 'settings', label: 'Thiết lập', page: settings },
    ],
    onOpen: openPage,
    onReload: reload,
  });

  const simulator = createSimulator({
    onName: (text) => store.changeName(text),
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
    onSavings: (optionId, title) => savings.open(optionId, title),
    onClose() { if (store.getState().goalDraft) goalForm.focus(); },
  });

  const savings = createSavingsDialog({
    onCompare: (optionId, rateText) => store.compareSavings(optionId, rateText),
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

  const chatbox = createChatbox({
    agent: chatAgent, protectedIds: sampleItemIds,
    onAction(action) {
      const snapshot = store.getState();
      if (['PREPARE_GOAL', 'PREPARE_SETTINGS', 'EDIT_ITEM', 'PAY_ITEM', 'REMOVE_ITEM'].includes(action.type)
          && (snapshot.trial || snapshot.goalDraft)) {
        return { error: 'Hãy chốt hoặc hủy bản nháp hiện tại trước khi thao tác.' };
      }
      chatbox.close();
      if (action.type === 'OPEN_TRIAL') {
        const state = store.getState();
        if (state.trial) {
          confirm.close();
          store.changePrice(action.priceText);
          simulator.open(store.getState());
        } else if (state.goalDraft) {
          shell.showMessage('Hãy đóng bản nháp mục tiêu trước khi mở bảng Thử khoản chi.');
        } else {
          editedItemId = null;
          openTrial(store.startNewTrial({ name: action.name ?? suggestName(), priceText: action.priceText }));
        }
      } else if (action.type === 'NAVIGATE') {
        openPage(action.page);
      } else if (action.type === 'START_GOAL') {
        startGoal();
      } else if (action.type === 'PREPARE_GOAL') {
        if (store.startGoalDraft().status !== 'started') return { error: 'Không mở được bản nháp mục tiêu.' };
        for (const [field, text] of Object.entries(action.fields)) store.changeGoal(field, text);
        openPage('goal');
        goalForm.open(store.getState());
      } else if (action.type === 'PREPARE_SETTINGS') {
        openPage('settings');
        settings.prepare(action.fields);
        settings.focus();
      } else if (action.type === 'EDIT_ITEM') {
        if (store.startEditTrial(action.itemId).status !== 'started') return { error: 'Không mở được khoản cần sửa.' };
        editedItemId = action.itemId;
        if (action.fields.name !== undefined) store.changeName(action.fields.name);
        if (action.fields.priceText !== undefined) store.changePrice(action.fields.priceText);
        openTrial({ status: 'started' });
      } else if (action.type === 'PAY_ITEM' || action.type === 'REMOVE_ITEM') {
        const item = snapshot.plan.plannedItems.find(({ id }) => id === action.itemId);
        if (!item || sampleItemIds.includes(item.id)) return { error: 'Khoản này không hỗ trợ thao tác.' };
        openPage('overview');
        if (action.type === 'PAY_ITEM') payConfirm.open(item);
        else removeConfirm.open(item);
      }
    },
  });

  function render(state) {
    shell.render(state);
    overview.render(state);
    goalPage.render(state);
    history.render(state);
    chatbox.render(state);
    if (state.trial) simulator.render(state);
    if (state.goalDraft) goalForm.render(state);
  }

  root.replaceChildren(
    shell.node, simulator.node, compare.node, confirm.node, payConfirm.node, removeConfirm.node,
    goalForm.node, goalCompare.node, goalPreview.node, savings.node, chatbox.node,
  );
  const unsubscribe = store.subscribe(render);
  render(store.getState());
  openPage('overview');
  return () => {
    unsubscribe();
    chatbox.destroy();
    root.replaceChildren();
  };
}
