import { calculateBudget } from '../src/core/budget.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import {
  applyDraft, evaluateDraft, setPrice, startEditItem, startNewItem,
} from '../src/simulation/draft.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const newItem = (plan, amount) => startNewItem(plan, { id: 'laptop', name: 'Món thử', amount });
// Kế hoạch giả lập đã chốt khoản 800.000; bước chốt thật thuộc store ở lượt sau.
const planWithSavedItem = () => {
  const plan = createStudentPlan();
  return {
    ...plan,
    revision: 1,
    plannedItems: [...plan.plannedItems, {
      id: 'laptop', name: 'Món thử', amount: 800_000, dueDate: '2026-12-22', status: 'confirmed',
    }],
  };
};

test('thử nhiều giá không sửa kế hoạch gốc', () => {
  const plan = deepFreeze(createStudentPlan());
  const first = deepFreeze(newItem(plan, 800_000));
  const second = deepFreeze(setPrice(first, 1_200_000));
  equal(evaluateDraft(plan, first).trial.shortTotal, 100_000);
  equal(evaluateDraft(plan, second).trial.shortTotal, 500_000);
  equal(first.item.amount, 800_000);
  // Bỏ cả hai bản nháp: kế hoạch vẫn nguyên.
  deepEqual(plan, createStudentPlan());
  equal(calculateBudget(plan).perDay, 70_000);
});

test('đổi giá trong nháp thay giá cũ, không cộng dồn', () => {
  const plan = createStudentPlan();
  const draft = setPrice(setPrice(newItem(plan, 800_000), 1_200_000), 800_000);
  const candidate = applyDraft(plan, draft);
  equal(candidate.plannedItems.length, 3);
  equal(calculateBudget(candidate).expected, 3_800_000);
});

test('phương án thiếu tiền vẫn tạo được ứng viên và giữ nguyên số dư', () => {
  const plan = createStudentPlan();
  const candidate = applyDraft(plan, newItem(plan, 1_200_000));
  equal(candidate.balance, 4_000_000);
  equal(candidate.revision, 0);
  equal(calculateBudget(candidate).status, 'short_cost');
});

test('mức chênh và phiên bản đi cùng kết quả', () => {
  const plan = createStudentPlan();
  const result = evaluateDraft(plan, setPrice(newItem(plan, 1), 800_000));
  deepEqual(result.change, { expected: 800_000, perDay: -70_000 });
  equal(result.planRevision, 0);
  equal(result.draftVersion, 2);
});

test('sửa khoản đã chốt từ 800.000 lên 1.200.000 không tính hai lần', () => {
  const plan = deepFreeze(planWithSavedItem());
  const draft = setPrice(startEditItem(plan, 'laptop'), 1_200_000);
  const { trial, change } = evaluateDraft(plan, draft);
  equal(trial.expected, 4_200_000);
  equal(change.expected, 400_000);
  // Bỏ nháp: khoản đã chốt vẫn là 800.000.
  equal(calculateBudget(plan).expected, 3_800_000);
});

test('khoản thử mới thứ hai được cộng riêng', () => {
  const plan = planWithSavedItem();
  const draft = startNewItem(plan, { id: 'bag', name: 'Ba lô', amount: 50_000 });
  equal(evaluateDraft(plan, draft).trial.expected, 3_850_000);
});

test('ứng viên không dùng chung khoản với kế hoạch hoặc nháp', () => {
  const plan = createStudentPlan();
  const draft = newItem(plan, 800_000);
  const candidate = applyDraft(plan, draft);
  for (const item of candidate.plannedItems) item.amount = 1;
  deepEqual(plan, createStudentPlan());
  equal(draft.item.amount, 800_000);
});

test('chặn trùng id, khoản lạ, khoản đã bỏ và giá sai', () => {
  const plan = planWithSavedItem();
  throws(() => newItem(plan, 1), /đã có trong kế hoạch/);
  throws(() => startEditItem(plan, 'unknown'), /Không tìm thấy/);
  const dismissed = structuredClone(plan);
  dismissed.plannedItems[2].status = 'dismissed';
  throws(() => startEditItem(dismissed, 'laptop'), /khôi phục/);
  for (const value of [-1, 0.5, NaN, '800000']) {
    throws(() => newItem(createStudentPlan(), value), /Giá thử/);
    throws(() => setPrice(startEditItem(plan, 'laptop'), value), /Giá thử/);
  }
});

test('nháp cũ không áp được vào kế hoạch đã đổi', () => {
  const draft = newItem(createStudentPlan(), 800_000);
  throws(() => applyDraft(planWithSavedItem(), draft), /phiên bản kế hoạch khác/);
  // Cùng revision nhưng khoản đã tồn tại: vẫn không được thêm lần hai.
  throws(() => applyDraft({ ...planWithSavedItem(), revision: 0 }, draft), /không khớp/);
});
