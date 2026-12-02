import { createRecurringStudentPlan, sampleRecurringHistory } from './sample-recurring.js';

const history = (rows) => rows.map(([merchantKey, name, amount, date]) => ({
  id: `${merchantKey}:${date}`, merchantKey, name, amount, date,
}));

function profile(id, name, balance, expenses, recurringHistory, referenceIncome) {
  const plannedItems = expenses.map(([itemId, name, amount, dueDate, merchantKey]) => ({
    id: itemId, name, amount, dueDate, status: 'confirmed', ...(merchantKey && { merchantKey }),
  }));
  return {
    name, referenceIncome, recurringHistory,
    plan: {
      profileId: id, asOf: '2026-12-01', periodEnd: '2026-12-31', revision: 0,
      balance, reserve: 300_000, plannedItems, transactions: [], goal: null,
    },
  };
}

export const demoProfiles = [
  profile('demo-minh', 'Minh', 10_800_000, [
    ['rent', 'Tiền nhà', 4_200_000, '2026-12-05', 'housing'],
    ['internet', 'Internet', 260_000, '2026-12-12'],
    ['living', 'Ăn uống cơ bản', 2_400_000, '2026-12-31'],
    ['wedding', 'Đám cưới', 800_000, '2026-12-20'],
  ], history([
    ['housing', 'Tiền nhà tháng 10', 4_200_000, '2026-10-05'],
    ['housing', 'Tiền nhà tháng 11', 4_200_000, '2026-11-05'],
    ['coffee', 'Cà phê sáng', 30_000, '2026-11-23'],
    ['coffee', 'Cà phê sáng', 35_000, '2026-11-26'],
    ['coffee', 'Cà phê góc phố', 32_000, '2026-11-29'],
    ['market', 'Đi chợ', 195_000, '2026-11-16'],
    ['market', 'Đi chợ', 210_000, '2026-11-23'],
    ['market', 'Chợ cuối tuần', 205_000, '2026-11-30'],
  ]), 12_000_000),
  profile('demo-lan', 'Lan', 4_500_000, [
    ['rent', 'Tiền phòng và điện nước', 2_000_000, '2026-12-05'],
    ['mobile', 'Gói 4G', 90_000, '2026-12-10', 'mobile'],
    ['living', 'Sinh hoạt cơ bản', 1_200_000, '2026-12-31'],
  ], history([
    ['mobile', 'Gói 4G tháng 10', 90_000, '2026-10-10'],
    ['mobile', 'Gói 4G tháng 11', 90_000, '2026-11-10'],
    ['tea', 'Trà sữa', 42_000, '2026-11-12'],
    ['tea', 'Trà sữa', 45_000, '2026-11-19'],
    ['tea', 'Trà sữa ô long', 40_000, '2026-11-26'],
    ['market', 'Đi chợ', 155_000, '2026-11-16'],
    ['market', 'Đi chợ', 160_000, '2026-11-23'],
    ['market', 'Chợ cuối tuần', 150_000, '2026-11-30'],
  ])),
];

export const studentDemo = {
  name: 'Demo 4.000.000 đ', plan: createRecurringStudentPlan(), recurringHistory: sampleRecurringHistory,
};
