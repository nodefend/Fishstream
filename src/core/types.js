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
 * @property {Goal | null} [goal]   Lộ trình đã chốt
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
 *
 * Thu chi mỗi kỳ dùng để lập lộ trình. monthlyReserve là dòng tiền mỗi kỳ,
 * khác với Plan.reserve là mức giữ lại trong số dư.
 * @typedef {Object} Cashflow
 * @property {number} income
 * @property {number} essentials
 * @property {number} monthlyReserve
 * @property {{id: string, name: string, amount: number}[]} optional
 * @property {{id: string, cuts: {itemId: string, amount: number}[]}[]} options
 *
 * Lộ trình đã chốt, lưu trong Plan.goal. Chỉ giữ đầu vào, kết quả luôn được tính lại.
 * @typedef {Object} Goal
 * @property {string} name
 * @property {number} target
 * @property {number} saved               Số đã dành thực tế, nằm ngoài số dư
 * @property {number | null} deadline     Số kỳ mong muốn
 * @property {string} optionId
 * @property {string} startDate
 * @property {Cashflow} cashflow
 *
 * @typedef {Object} GoalOption
 * @property {string} id
 * @property {{itemId: string, name: string, before: number, limit: number, cut: number}[]} adjustments
 * @property {number} totalCut
 * @property {number} perPeriod           Khoản dành mỗi kỳ
 * @property {number} deficit             Mỗi kỳ chi vượt thu bao nhiêu
 * @property {number | null} periods      Kỳ đầu tiên đủ tiền; null khi không thể đủ
 * @property {number} lastAmount          Khoản dành ở kỳ cuối
 * @property {'reached' | 'on_time' | 'late' | 'no_deadline' | 'unreachable'} status
 * @property {number} latePeriods
 * @property {number | null} shortPerPeriod   Còn thiếu mỗi kỳ để kịp hạn
 * @property {number | null} shortAtDeadline  Còn thiếu khi đến hạn
 *
 * @typedef {Object} GoalResult
 * @property {number} target
 * @property {number} saved
 * @property {number} remaining
 * @property {number | null} deadline
 * @property {number} currentPerPeriod    Khoản dành được với mức chi hiện tại
 * @property {number | null} required     Cần dành mỗi kỳ để kịp hạn, làm tròn lên
 * @property {number | null} extraNeeded  Cần dành thêm so với hiện tại
 * @property {GoalOption[]} options
 *
 * @typedef {Object} GoalDraft
 * @property {number} baseRevision
 * @property {{name: string, target: string, saved: string, deadline: string}} texts
 * @property {Cashflow} cashflow
 * @property {string | null} optionId
 */

export {};
