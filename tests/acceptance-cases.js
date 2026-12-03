import { createStore } from '../src/app/store.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';

/** Chạy các ca nghiệm thu và trả số thật để in ra. Việc so đúng/sai nằm ở *.test.js. */
export function runAcceptanceCases() {
  const storage = createFakeStorage();
  const open = () => createStore({ basePlan: createStudentPlan(), getStorage: () => storage });
  const cases = [];
  const record = (name, store, status) => {
    const { plan, budget, source, trial } = store.getState();
    cases.push({
      name,
      result: {
        thao_tac: status, so_du: plan.balance, du_kien: budget.expected, moi_ngay: budget.perDay,
        so_khoan: plan.plannedItems.length, nguon: source, con_nhap: trial !== null,
        so_lan_ghi: storage.writes,
      },
    });
  };

  let store = open();
  store.startNewTrial({ priceText: '800.000' });
  record('Ca 1: hủy bản nháp 800.000', store, store.cancelTrial().status);

  for (const price of ['800.000', '1.200.000']) {
    store.startNewTrial({ priceText: price });
    record(`Ca 2: chốt ${price}, hiện cảnh báo`, store, store.requestCommit().status);
    record(`Ca 2: từ chối cảnh báo ${price}`, store, store.rejectCommit().status);
    store.cancelTrial();
  }

  store.startNewTrial({ priceText: '800.000' });
  store = open();
  record('Ca 4: mở lại khi đang thử', store, 'reopened');

  store.startNewTrial({ priceText: '800.000' });
  const { itemId, status } = store.confirmCommit(store.requestCommit().confirmation);
  record('Ca 2 và 3: đồng ý chốt 800.000', store, status);

  store = open();
  record('Ca 4: mở lại sau khi chốt', store, 'reopened');

  store.startEditTrial(itemId);
  store.changePrice('1.200.000');
  record('Ca 5: đồng ý sửa thành 1.200.000', store,
    store.confirmCommit(store.requestCommit().confirmation).status);
  store.startNewTrial({ priceText: '50.000' });
  record('Ca 1: hủy khi đã có kế hoạch lưu', store, store.cancelTrial().status);
  return cases;
}
