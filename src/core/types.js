/**
 * Kiểu dữ liệu dùng chung. Mọi số tiền là VND nguyên, mọi ngày là ISO YYYY-MM-DD.
 *
 * @typedef {'pending' | 'confirmed' | 'dismissed'} ItemStatus
 *
 * @typedef {Object} PlannedItem
 * @property {string} id
 * @property {string} name
 * @property {number} amount
 * @property {string} dueDate
 * @property {ItemStatus} status
 *
 * @typedef {Object} Plan
 * @property {string} profileId
 * @property {number} revision
 * @property {number} balance       Số dư có sẵn (B)
 * @property {number} reserve       Dự phòng muốn giữ (R)
 * @property {string} asOf          Ngày bắt đầu tính, được tính vào D
 * @property {string} periodEnd     Ngày cuối kỳ, được tính vào D
 * @property {PlannedItem[]} plannedItems
 *
 * @typedef {'ok' | 'short_reserve' | 'short_cost'} BudgetStatus
 *
 * @typedef {Object} BudgetResult
 * @property {number} balance
 * @property {number} expected       E
 * @property {number} reserve
 * @property {number} days           D
 * @property {number} beforeReserve  B - E
 * @property {number} available      B - E - R
 * @property {number | null} perDay  null khi kỳ đã kết thúc (D = 0)
 * @property {number} shortCost      Thiếu để trả chi phí
 * @property {number} shortTotal     Thiếu để trả chi phí và giữ dự phòng (đã gồm shortCost)
 * @property {BudgetStatus} status
 *
 * @typedef {Object} Draft
 * @property {number} baseRevision
 * @property {number} version
 * @property {'add' | 'edit'} mode
 * @property {PlannedItem} item
 */

export {};
