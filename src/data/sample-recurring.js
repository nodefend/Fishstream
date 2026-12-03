import { createStudentPlan } from './sample-student.js';

export function createRecurringStudentPlan() {
  const plan = createStudentPlan();
  const rent = plan.plannedItems.find(({ id }) => id === 'rent');
  rent.merchantKey = 'rent';
  return plan;
}

// Lịch sử minh họa chỉ dùng làm bằng chứng. Các giao dịch đã xảy ra và nằm ngoài sổ của hồ sơ.
export const sampleRecurringHistory = [
  ['rent', 'Tiền phòng', 1_950_000, '2026-10-25'],
  ['rent', 'Tiền phòng tháng 11', 1_980_000, '2026-11-25'],
  ['market', 'Đi chợ', 110_000, '2026-11-16'],
  ['market', 'Đi chợ', 100_000, '2026-11-23'],
  ['market', 'Chợ cuối tuần', 125_000, '2026-11-30'],
  ['coffee', 'Cà phê sáng', 30_000, '2026-11-24'],
  ['coffee', 'Cà phê sáng', 34_000, '2026-11-27'],
  ['coffee', 'Cà phê góc phố', 32_000, '2026-11-30'],
  ['membership', 'Gói phòng tập', 180_000, '2026-09-03'],
  ['membership', 'Gói tập cuối tuần', 200_000, '2026-10-31'],
  ['mobile', 'Gói cước di động', 70_000, '2026-11-24'],
].map(([merchantKey, name, amount, date]) => ({ id: `${merchantKey}:${date}`, merchantKey, name, amount, date }));
