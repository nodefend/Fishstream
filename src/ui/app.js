import { describeCommitted } from '../explain/templates.js';
import { createCompare } from './compare.js';
import { createConfirm } from './confirm.js';
import { createOverview } from './overview.js';
import { createSimulator } from './simulator.js';

/** Nối màn hình với store. Trả hàm gỡ app. */
export function mountApp(root, { store, sampleItemIds }) {
  /** Các giá đã chọn đem so sánh trong lần thử này, kèm kết quả store trả về. */
  let compared = [];
  let editedItemId = null;

  function openTrial(result) {
    if (result.status !== 'started') return;
    compared = [];
    overview.showMessage('');
    simulator.open(store.getState());
  }

  function finish(message) {
    confirm.close();
    simulator.close();
    overview.showMessage(message);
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
    finish('Đã tải bản kế hoạch mới.');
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

  function render(state) {
    overview.render(state);
    if (state.trial) simulator.render(state);
  }

  root.replaceChildren(overview.node, simulator.node, compare.node, confirm.node);
  const unsubscribe = store.subscribe(render);
  render(store.getState());
  return () => {
    unsubscribe();
    root.replaceChildren();
  };
}
