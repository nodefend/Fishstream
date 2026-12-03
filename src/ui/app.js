import {
  CONTRIBUTION_CHANGE_REFUSED, describeContributed, describeContributionChanged, describeGoalCommitted,
  describeSettingsSaved,
} from '../explain/goal-templates.js';
import { CORRECTION_ERRORS, describeCorrected, describeEntryRecorded } from '../explain/ledger-templates.js';
import {
  describeCommitted, describePaid, describePaymentRefused, describeRemoved, describeRestored,
} from '../explain/templates.js';
import { createAccountBar } from './account.js';
import { createChatbox } from './chatbox.js';
import { createCompare } from './compare.js';
import { createConfirm } from './confirm.js';
import { createContributionDialog, createContributionRemove } from './contribution-dialog.js';
import { createCorrectionDialog } from './correction-dialog.js';
import { el } from './dom.js';
import { createEntryDialog } from './entry-dialog.js';
import { createExpenseReductionDialog } from './expense-reduction.js';
import { createFoodExpenseDialog } from './food-expense.js';
import { createGoalCompare, createGoalForm, createGoalPreview } from './goal-dialogs.js';
import { createGoalPage } from './goal-page.js';
import { createHistory } from './history.js';
import { createItemConfirm } from './item-confirm.js';
import { createMenuPage, createMenuPreview } from './menu-page.js';
import { createOverview } from './overview.js';
import { createPayDialog } from './pay-dialog.js';
import { createPurchaseDelayDialog } from './purchase-delay.js';
import { createSalaryDelayDialog } from './salary-delay.js';
import { createSavingsDialog } from './savings-dialog.js';
import { createSettings } from './settings.js';
import { createShell } from './shell.js';
import { createSimulator } from './simulator.js';
import { createTrial7Page } from './trial7-page.js';

/** Nối màn hình với store. Trả hàm gỡ app. */
export function mountApp(root, {
  store, sampleItemIds, profileName, profileSessionOnly, communication, onSwitchProfile,
  account = null, onAccountChanged = null, notice = null,
}) {
  /** Các giá đã chọn đem so sánh trong lần thử này, kèm kết quả store trả về. */
  let compared = [];
  let editedItemId = null;
  let currentPage = 'overview';
  let menuPreviewSource = null;
  /** Số của lượt thử hoặc lượt lập mục tiêu đang mở. */
  let session = 0;

  /**
   * Bỏ nháp của hộp đã đóng mà sự kiện close chưa tới. Gọi trước thao tác mới, để thao tác không bị nháp cũ
   * chặn và close đến sau không còn gì để bỏ.
   */
  function dropClosedDrafts() {
    const { trial, goalDraft } = store.getState();
    if (trial && !simulator.isOpen) store.cancelTrial();
    if (goalDraft && !goalForm.isOpen) store.cancelGoal();
  }

  /** Hộp con của một lượt: close đến khi lượt đã khác thì không còn việc gì để làm. */
  function inSession(dialog, run) {
    let openedIn = 0;
    return {
      open(...args) {
        openedIn = session;
        dialog().open(...args);
      },
      onClose() { if (openedIn === session) run(); },
    };
  }

  function openPage(id) {
    if (currentPage === 'trial7' && id !== 'trial7') trial7Page.reset();
    currentPage = id;
    shell.showMessage('');
    if (id === 'settings') settings.fill(store.getState());
    if (id === 'menu' || id === 'trial7') showTool(id);
    shell.show(id === 'trial7' ? 'menu' : id);
    if (id === 'trial7') trial7Page.focus();
  }

  function openTrial(result) {
    if (result.status !== 'started') return;
    session += 1;
    compared = [];
    shell.showMessage('');
    simulator.open(store.getState());
  }

  function finish(message) {
    for (const dialog of [confirm, simulator, ...cashflowTrials, savings, goalPreview, goalCompare, goalForm]) {
      dialog.close();
    }
    shell.showMessage(message);
  }

  function handleCommit(result) {
    if (result.status === 'committed') {
      finish(describeCommitted(result.persisted));
    } else if (result.status === 'needs_confirmation') {
      confirmStep.open(store.getState().trial.draft.item, result.confirmation);
    } else {
      // conflict: thông báo hiện trong màn thử, nháp vẫn còn.
      confirm.close();
      simulator.focusPrice();
    }
  }

  function reload(message = 'Đã tải bản kế hoạch mới.') {
    menuPreview.node.close();
    foodDialog.node.close();
    contribution.node.close();
    contributionRemove.node.close();
    entryDialog.node.close();
    correction.node.close();
    trial7Page.reset();
    store.reload();
    settings.fill(store.getState());
    finish(message);
  }

  // Góc tài khoản (Chặng 7): chỉ có khi được truyền adapter đồng bộ. Đổi tài khoản thì bên gọi dựng lại app
  // (onAccountChanged) để chọn đúng hồ sơ của bản lưu mới; không có thì chỉ nạp lại kế hoạch.
  const accountBar = account && createAccountBar({
    sync: account, onChanged: onAccountChanged ?? ((message) => reload(message)),
  });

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
    dropClosedDrafts();
    if (store.startGoalDraft().status !== 'started') return;
    session += 1;
    if (currentPage !== 'goal') openPage('goal');
    shell.showMessage('');
    goalForm.open(store.getState());
  }

  const overview = createOverview({
    sampleItemIds,
    onTry() {
      dropClosedDrafts();
      editedItemId = null;
      openTrial(store.startNewTrial({ name: suggestName() }));
    },
    onEdit(itemId) {
      dropClosedDrafts();
      editedItemId = itemId;
      openTrial(store.startEditTrial(itemId));
    },
    onPay(itemId) {
      dropClosedDrafts();
      const result = store.startPayment(itemId);
      if (result.status !== 'ready') return;
      payDialog.open(result.request);
    },
    onRemove(item) {
      dropClosedDrafts();
      removeConfirm.open(item);
    },
    onRecurringResponse(itemId, action) {
      dropClosedDrafts();
      const result = store.respondToRecurring(itemId, action);
      if (result.status === 'committed') {
        const messages = { confirm: 'Đã xác nhận', dismiss: 'Đã bỏ đề xuất', restore: 'Đã khôi phục đề xuất' };
        shell.showMessage(`${messages[action]} “${result.name}”. Số dư thực tế không đổi.`);
      } else if (result.status === 'conflict') {
        shell.showMessage('');
      }
      overview.focusRecurring(itemId);
    },
    onGoal() {
      if (store.getState().goal) openPage('goal');
      else startGoal();
    },
  });

  const payDialog = createPayDialog({
    onCheck: (request, text) => store.checkPayment(request, text),
    onAccept(request, text) {
      const result = store.recordPayment(request, text);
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
        overview.focusPay(request.itemId);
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

  function openFoodEntry(mealId) {
    dropClosedDrafts();
    const result = store.startFoodExpense(mealId);
    if (result.status === 'ready') foodDialog.open(result.request);
  }

  const history = createHistory({
    onFoodEntry: openFoodEntry,
    onEntry() {
      dropClosedDrafts();
      const result = store.startEntry();
      if (result.status === 'ready') entryDialog.open(result.request);
    },
    onEdit: (transactionId) => openCorrection(transactionId, 'edit'),
    onReverse: (transactionId) => openCorrection(transactionId, 'reverse'),
  });

  function openCorrection(transactionId, kind) {
    dropClosedDrafts();
    const result = store.startCorrection(transactionId);
    if (result.status === 'ready') correction.open(result.request, kind);
    else shell.showMessage(CORRECTION_ERRORS[result.status] ?? '');
  }

  const entryDialog = createEntryDialog({
    onRecord(request, fields) {
      const result = store.recordEntry(request, fields);
      if (result.status === 'committed') shell.showMessage(describeEntryRecorded(result));
      if (['committed', 'conflict', 'already_recorded'].includes(result.status)) queueMicrotask(() => history.focus());
      return result;
    },
  });

  const correction = createCorrectionDialog({
    onPreview: (request, change) => store.previewCorrection(request, change),
    onApply(request, change) {
      const result = store.applyCorrection(request, change);
      if (result.status === 'committed') shell.showMessage(describeCorrected(result));
      else if (result.status !== 'conflict') shell.showMessage(CORRECTION_ERRORS[result.status] ?? '');
      queueMicrotask(() => history.focusRow(request.transactionId));
      return result;
    },
    onCancel: (transactionId) => history.focusRow(transactionId),
  });
  const foodDialog = createFoodExpenseDialog({
    onRecord(request, fields) {
      const result = store.recordFoodExpense(request, fields);
      if (result.status === 'committed') {
        const message = result.amount > 0 ? 'Đã ghi chi ăn uống.' : 'Đã ghi nhận bữa đã ăn.';
        const note = result.persisted ? message : `${message} Dữ liệu chỉ giữ trong phiên này.`;
        const menu = store.getState().menu;
        shell.showMessage(note, request.mealId === undefined && menu ? {
          id: 'view-menu',
          label: 'Xem thực đơn',
          onClick() { openPage('menu'); menuPage.focusReplan(); },
        } : null);
        if (request.mealId !== undefined) queueMicrotask(() => menuPage.focusReplan());
      }
      return result;
    },
  });

  const menuPage = createMenuPage({
    getCatalog: store.menuCatalog,
    onCreate(fields) {
      dropClosedDrafts();
      return store.createMenu(fields);
    },
    onFoodEntry: openFoodEntry,
    onPreview() {
      dropClosedDrafts();
      const result = store.previewMenuReplan();
      if (result.status === 'proposed') {
        menuPreviewSource = 'menu';
        menuPreview.open(result.proposal);
      }
      return result;
    },
    onSwap: openMealSwap,
  });

  function openMealSwap(mealId) {
    dropClosedDrafts();
    const result = store.previewMealSwap(mealId);
    if (!result.meal) {
      menuPage.showError(result);
      return;
    }
    menuPreviewSource = 'swap';
    swapMealId = mealId;
    menuPreview.openSwap(result);
  }

  /** Bữa đang mở hộp Đổi món, để trả tiêu điểm khi hộp đóng. */
  let swapMealId = null;
  const trial7Page = createTrial7Page({
    getPlan: () => store.getState().plan,
    onPreview(input) {
      dropClosedDrafts();
      const result = store.previewMenuReplan(input);
      if (!result.details) {
        trial7Page.showReplanError('Hãy đóng bản nháp đang mở rồi xem lại đề xuất.');
        return;
      }
      menuPreviewSource = 'trial7';
      menuPreview.openTrial7(result);
    },
    onInvalidate() {
      if (menuPreviewSource === 'trial7') store.cancelMenuReplan();
    },
  });
  const tools = [
    { id: 'menu', label: 'Thực đơn', page: menuPage },
    { id: 'trial7', label: 'Thử ngân sách 7 ngày', page: trial7Page },
  ].map(({ id, label, page }) => ({
    id, page, button: el('button', {
      type: 'button', class: 'button small', 'data-tool': id, onclick: () => openPage(id),
    }, label),
  }));
  const toolsPage = {
    node: el('section', { class: 'page', 'aria-label': 'Công cụ' },
      el('nav', { class: 'tools-nav', 'aria-label': 'Công cụ' }, ...tools.map(({ button }) => button)),
      ...tools.map(({ page }) => page.node)),
  };

  function showTool(id) {
    for (const tool of tools) {
      const active = tool.id === id;
      tool.page.node.hidden = !active;
      tool.button.classList.toggle('primary', active);
      if (active) tool.button.setAttribute('aria-current', 'page');
      else tool.button.removeAttribute('aria-current');
    }
  }

  const menuPreview = createMenuPreview({
    onApply() {
      const result = store.applyMenuReplan();
      if (result.status === 'committed') {
        const done = menuPreviewSource === 'swap' ? 'Đã đổi món cho bữa đã chọn.' : 'Đã lưu thực đơn mới.';
        shell.showMessage(result.persisted ? done : `${done} Dữ liệu chỉ giữ trong phiên này.`);
      } else if (menuPreviewSource === 'trial7') {
        trial7Page.showReplanError(result.status === 'conflict'
          ? 'Dữ liệu đã đổi ở tab khác. Tải bản mới rồi tính lại đề xuất.'
          : 'Dữ liệu hoặc hạn mức đã đổi. Hãy tính lại đề xuất trước khi áp dụng.');
      } else if (result.status === 'conflict') {
        shell.showMessage('Dữ liệu đã đổi ở tab khác. Tải bản mới rồi tính lại đề xuất.');
      } else {
        menuPage.showError(result);
      }
    },
    onClose() {
      if (!menuPreview.node.isConnected) return;
      if (menuPreviewSource === 'swap') menuPage.focusSwap(swapMealId);
      menuPreviewSource = null;
      swapMealId = null;
      store.cancelMenuReplan();
    },
  });

  const goalPage = createGoalPage({
    onStart: startGoal,
    onContribute() {
      dropClosedDrafts();
      const result = store.startContribution();
      if (result.status === 'ready') contribution.open(result.request, store.getState().plan.goal.name);
    },
    onEditContribution(contributionId) {
      dropClosedDrafts();
      const result = store.startContributionEdit(contributionId);
      if (result.status === 'ready') contribution.open(result.request, store.getState().plan.goal.name);
      else shell.showMessage(CONTRIBUTION_CHANGE_REFUSED[result.status] ?? '');
    },
    onRemoveContribution(contributionId) {
      dropClosedDrafts();
      const result = store.startContributionRemoval(contributionId);
      if (result.status === 'ready') contributionRemove.open(result.request);
      else shell.showMessage(CONTRIBUTION_CHANGE_REFUSED[result.status] ?? '');
    },
  });

  /** Sau khi hộp tiền đã dành đóng: lần sửa về đúng dòng, lần ghi mới về nút ghi nhận. */
  const focusAfterContribution = (request) => (request?.contributionId !== undefined
    ? goalPage.focusContribution(request.contributionId) : goalPage.focusContribute());

  const contribution = createContributionDialog({
    onCheck: (request, text) => (request.contributionId !== undefined
      ? store.checkContributionEdit(request, text) : store.checkContribution(request, text)),
    onAccept(request, text) {
      if (request.contributionId !== undefined) {
        const result = store.saveContributionEdit(request, text);
        if (result.status === 'committed') shell.showMessage(describeContributionChanged({ kind: 'edit', ...result }));
        else if (result.status !== 'conflict') shell.showMessage(CONTRIBUTION_CHANGE_REFUSED[result.status] ?? '');
      } else {
        const result = store.recordContribution(request, text);
        if (result.status === 'committed') shell.showMessage(describeContributed(result));
      }
      focusAfterContribution(request);
    },
    onCancel: focusAfterContribution,
  });

  const contributionRemove = createContributionRemove({
    onAccept(request) {
      const result = store.removeContribution(request);
      if (result.status === 'committed') shell.showMessage(describeContributionChanged({ kind: 'remove', ...result }));
      else if (result.status !== 'conflict') shell.showMessage(CONTRIBUTION_CHANGE_REFUSED[result.status] ?? '');
      goalPage.focusContribute();
    },
    onCancel: (request) => goalPage.focusContribution(request.contributionId),
  });

  const settings = createSettings({
    onSwitchProfile,
    onPreview: (texts) => store.previewSettings(texts),
    onSave(texts) {
      dropClosedDrafts();
      const result = store.saveSettings(texts);
      if (result.status !== 'committed') return;
      settings.fill(store.getState());
      shell.showMessage(describeSettingsSaved(result.persisted));
    },
  });

  function openCashflowTrial(dialog) {
    if (!simulator.isOpen || store.getState().trial?.draft.mode !== 'add') return;
    simulator.close();
    store.cancelTrial();
    dialog.open(store.getState().plan);
  }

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
      compareStep.open(trial.evaluation.current, compared);
    },
    onCommit: () => handleCommit(store.requestCommit()),
    onSalaryDelay: () => openCashflowTrial(salaryDelay),
    onPurchaseDelay: () => openCashflowTrial(purchaseDelay),
    onExpenseReduction: () => openCashflowTrial(expenseReduction),
    onClose() {
      if (store.getState().trial) store.cancelTrial();
      if (!cashflowTrials.some((dialog) => dialog.isOpen)) overview.focus(editedItemId);
    },
    onReload: () => reload(),
  });

  function restoreCashflowFocus() {
    if (currentPage === 'overview' && !simulator.isOpen && !cashflowTrials.some((dialog) => dialog.isOpen)) overview.focus();
  }

  const salaryDelay = createSalaryDelayDialog({ onClose: restoreCashflowFocus });
  const purchaseDelay = createPurchaseDelayDialog({ protectedIds: sampleItemIds, onClose: restoreCashflowFocus });
  const expenseReduction = createExpenseReductionDialog({ protectedIds: sampleItemIds, onClose: restoreCashflowFocus });
  const cashflowTrials = [salaryDelay, purchaseDelay, expenseReduction];

  const compareStep = inSession(() => compare, () => simulator.focusPrice());
  const compare = createCompare({ onClose: compareStep.onClose });

  const confirmStep = inSession(() => confirm, () => {
    const { trial } = store.getState();
    if (trial?.confirmation) store.rejectCommit();
    if (trial) simulator.focusPrice();
  });
  const confirm = createConfirm({
    onAccept: (shown) => handleCommit(store.confirmCommit(shown)),
    onClose: confirmStep.onClose,
  });

  const goalForm = createGoalForm({
    onChange: (field, text) => store.changeGoal(field, text),
    onSimulate() {
      const { evaluation } = store.getState().goalDraft;
      if (evaluation && evaluation.result.remaining > 0) goalCompareStep.open(evaluation);
    },
    onClose() {
      if (store.getState().goalDraft) store.cancelGoal();
      goalPage.focus();
    },
    onReload: () => reload(),
  });

  const goalCompareStep = inSession(() => goalCompare, () => {
    if (store.getState().goalDraft) goalForm.focus();
  });
  const goalCompare = createGoalCompare({
    onSelect(optionId) {
      if (store.selectGoalOption(optionId).status !== 'selected') return;
      goalPreview.open(store.getState().goalDraft);
    },
    onSavings: (optionId, title) => savings.open(optionId, title),
    onClose: goalCompareStep.onClose,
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

  // Trợ lý mở trang hoặc xem trước; ghi dữ liệu vẫn qua các bước xác nhận hiện có.
  const chatbox = createChatbox({
    communication,
    getTrial7: () => trial7Page.getSubmission(),
    menuCatalog: store.menuCatalog,
    onAction(action) {
      chatbox.close();
      if (action.type === 'OPEN_TRIAL') {
        if (store.getState().trial && simulator.isOpen) {
          confirm.close();
          store.changePrice(action.priceText);
          if (action.name) store.changeName(action.name);
          simulator.open(store.getState());
          return;
        }
        dropClosedDrafts();
        if (store.getState().goalDraft) {
          shell.showMessage('Hãy đóng bản nháp mục tiêu trước khi mở bảng Thử khoản chi.');
          return;
        }
        editedItemId = null;
        openTrial(store.startNewTrial({ name: action.name ?? suggestName(), priceText: action.priceText }));
      } else if (action.type === 'NAVIGATE') {
        openPage(action.page);
      } else if (action.type === 'START_GOAL') {
        startGoal();
      } else if (action.type === 'OPEN_MENU_PLAN' || action.type === 'OPEN_CHAT_MEAL_SWAP') {
        if (!store.isCurrentMenuBasis(action.basis)) {
          shell.showMessage('Hồ sơ hoặc kế hoạch đã thay đổi. Hãy tải bản mới nếu cần, rồi gửi lại yêu cầu để tính đề xuất.');
          return;
        }
        openPage('menu');
        if (action.type === 'OPEN_CHAT_MEAL_SWAP') {
          openMealSwap(action.mealId);
        } else {
          dropClosedDrafts();
          const result = store.previewMenuCreation(action.input);
          menuPreviewSource = 'chat-plan';
          menuPreview.openPlan(result);
        }
      } else if (action.type === 'OPEN_TRIAL7_REPLAN') {
        if (trial7Page.previewSubmitted(action.trial7)) return;
        openPage('trial7');
        trial7Page.showReplanError('Kỳ thử trong câu trả lời đã thay đổi hoặc đã đóng. Hãy chạy lại kỳ thử rồi hỏi lại.');
      }
    },
  });

  const shell = createShell({
    profileName,
    profileSessionOnly,
    pages: [
      { id: 'overview', label: 'Tổng quan', page: overview },
      { id: 'goal', label: 'Mục tiêu', page: goalPage },
      { id: 'history', label: 'Lịch sử', page: history },
      { id: 'menu', label: 'Công cụ', page: toolsPage },
      { id: 'settings', label: 'Thiết lập', page: settings },
    ],
    onOpen(id) {
      openPage(id);
      if (id === 'menu') tools[0].button.focus();
    },
    onReload: () => reload(),
    headerExtra: accountBar?.node ?? null,
    assistant: chatbox.node,
  });

  function render(state) {
    shell.render(state);
    overview.render(state);
    goalPage.render(state);
    history.render(state);
    menuPage.render(state);
    chatbox.render(state);
    if (state.trial) simulator.render(state);
    if (state.goalDraft) goalForm.render(state);
  }

  root.replaceChildren(
    shell.node, simulator.node, ...cashflowTrials.map((dialog) => dialog.node),
    compare.node, confirm.node, payDialog.node, removeConfirm.node,
    goalForm.node, goalCompare.node, goalPreview.node, savings.node, foodDialog.node, menuPreview.node,
    contribution.node, contributionRemove.node, entryDialog.node, correction.node,
    ...(accountBar ? [accountBar.dialog] : []),
  );
  const unsubscribe = store.subscribe(render);
  render(store.getState());
  openPage('overview');
  if (notice) shell.showMessage(notice);
  return () => {
    unsubscribe();
    accountBar?.destroy();
    chatbox.destroy();
    menuPreview.node.close();
    store.cancelMenuReplan();
    root.replaceChildren();
  };
}
