/** @import { Plan } from '../core/types.js' */

/**
 * Hồ sơ demo riêng, ngoài Minh và Lan. Số liệu minh họa.
 * Ngày đến hạn là giả định trong kỳ, không ảnh hưởng kết quả Chặng 1.
 * @returns {Plan}
 */
export function createStudentPlan() {
  return {
    profileId: 'demo-student',
    revision: 0,
    balance: 4_000_000,
    reserve: 300_000,
    asOf: '2026-12-22',
    periodEnd: '2026-12-31',
    plannedItems: [
      { id: 'rent', name: 'Tiền trọ', amount: 2_000_000, dueDate: '2026-12-25', status: 'confirmed' },
      { id: 'living', name: 'Tiền ăn và sinh hoạt', amount: 1_000_000, dueDate: '2026-12-31', status: 'confirmed' },
    ],
    transactions: [],
    goal: null,
  };
}
