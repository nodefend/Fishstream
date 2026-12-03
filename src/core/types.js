/**
 * Kiểu dữ liệu dùng chung. Mọi số tiền là VND nguyên, mọi ngày là ISO YYYY-MM-DD.
 *
 * @typedef {'pending' | 'confirmed' | 'paid' | 'dismissed'} ItemStatus
 *
 * @typedef {Object} PlannedItem
 * @property {string} id
 * @property {string} name
 * @property {number} amount
 * @property {string} dueDate
 * @property {ItemStatus} status
 * @property {string} [merchantKey] Khóa của khoản khai báo hoặc đề xuất lặp từ dữ liệu mẫu
 *
 * Giao dịch chi đã xảy ra. Một khoản dự kiến có thể có nhiều giao dịch (trả nhiều lần).
 * @typedef {Object} Transaction
 * @property {string} id
 * @property {'expense'} type
 * @property {string} name            Tên khoản lúc ghi nhận
 * @property {number} amount
 * @property {string} date
 * @property {string} [plannedItemId]  Có khi thanh toán khoản dự kiến
 * @property {'food'} [category]      Danh mục cho khoản chi Ăn uống phát sinh
 * @property {string} [mealId]         Bữa đã ăn, nếu khoản chi được ghi từ Thực đơn
 *
 * Một lần thanh toán người dùng đang nhập. id sẽ là mã giao dịch, nên gửi lại cùng lần này không ghi thêm.
 * @typedef {Object} PaymentRequest
 * @property {string} id
 * @property {string} itemId
 * @property {number} planRevision
 * @property {string} name
 * @property {number} amount
 * @property {number} paid
 * @property {number} remaining
 * @property {number} balance
 *
 * @typedef {Object} Plan
 * @property {string} profileId
 * @property {number} revision
 * @property {number} balance       Số dư hiện tại (B), đã trừ mọi giao dịch trong transactions
 * @property {number} reserve       Dự phòng muốn giữ (R)
 * @property {string} asOf          Ngày bắt đầu tính, được tính vào D
 * @property {string} periodEnd     Ngày cuối kỳ, được tính vào D
 * @property {PlannedItem[]} plannedItems
 * @property {Transaction[]} transactions  Theo thứ tự ghi
 * @property {Goal | null} [goal]   Lộ trình đã chốt
 * @property {StoredMenu} [menu]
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
 * @property {GoalContribution[]} [contributions]  Tiền đã để riêng được ghi nhận sau khi chốt
 *
 * Một lần ghi nhận tiền đã để riêng cho mục tiêu (G5): không trừ số dư, không phải giao dịch chi.
 * Kỳ của lần ghi tính từ startDate của lộ trình và date.
 * @typedef {Object} GoalContribution
 * @property {string} id      Mã lần ghi; xác nhận lặp cùng mã không ghi thêm
 * @property {number} amount
 * @property {string} date
 *
 * Tiến độ thực tế và mốc dự kiến của lộ trình đã chốt.
 * @typedef {Object} GoalProgress
 * @property {number} target
 * @property {number} initial          Số đã dành khi lập lộ trình
 * @property {number} contributed      Tổng các lần ghi nhận
 * @property {number} saved            Đã dành thực tế = initial + contributed
 * @property {number} remaining
 * @property {number} perPeriod        Mức dự kiến mỗi kỳ của phương án
 * @property {number} currentPeriod
 * @property {{period: number, recorded: number | null, expected: number, purchases: number}} current
 * @property {number | null} plannedPeriods  Kỳ đủ tiền theo lộ trình đã chốt
 * @property {number | null} reachedPeriod   Kỳ đủ tiền dự kiến theo số thực tế; null khi không thể đủ
 * @property {number | null} delay
 * @property {{period: number, kind: 'actual' | 'expected' | 'missed', amount: number, purchases: number, total: number}[]} periods
 * @property {{id: string, amount: number, date: string, period: number}[]} contributions
 * @property {{period: number, kind: string, amount: number, reached: boolean}[]} milestones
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
 * Một cách tính trong phần so sánh khi gửi tiết kiệm. Số tiền đã làm tròn đến đồng.
 * @typedef {Object} SavingsRow
 * @property {'none' | 'simple' | 'compound'} id
 * @property {'already' | 'reached' | 'unreachable' | 'out_of_range'} status
 * @property {number | null} reachedMonth
 * @property {{principal: number, interest: number | null, total: number | null, short: number} | null} atDeadline
 *   null khi chưa đặt hạn; interest và total là null khi vượt số nguyên an toàn
 *
 * Một tháng trong bảng theo tháng. Số tiền đã làm tròn đến đồng, null khi vượt số nguyên an toàn.
 * @typedef {Object} SavingsMonth
 * @property {number} month
 * @property {number | null} opening     Tổng đầu tháng
 * @property {number | null} interest    Lãi của riêng tháng này
 * @property {number} contribution       Khoản góp cuối tháng
 * @property {number | null} closing     Tổng cuối tháng
 * @property {boolean} reached           Tổng cuối tháng (chính xác) đã đạt mục tiêu
 *
 * @typedef {Object} SavingsComparison
 * @property {number} target
 * @property {number} saved
 * @property {number | null} deadline
 * @property {number} contribution
 * @property {number} rateUnits                   Lãi suất năm, đơn vị 1/10.000 của 1%
 * @property {SavingsRow[]} rows
 * @property {number | null} compoundAdvantage    Lãi kép hơn lãi đơn tại hạn
 *
 * @typedef {Object} GoalDraft
 * @property {number} baseRevision
 * @property {{name: string, target: string, saved: string, deadline: string}} texts
 * @property {Cashflow} cashflow
 * @property {string | null} optionId
 *
 * @typedef {'breakfast' | 'lunch' | 'dinner'} MealSlot
 *
 * Món trong danh mục. price là giá ước tính một khẩu phần.
 * @typedef {Object} Dish
 * @property {string} id
 * @property {string} name
 * @property {MealSlot[]} slots
 * @property {number} price
 * @property {string[]} ingredients
 * @property {'home' | 'out'} source      Tự nấu hoặc mua ngoài
 *
 * Nguyên liệu ước tính cho các bữa tự nấu chưa thực hiện (số liệu demo).
 * @typedef {Object} IngredientEstimate
 * @property {number} people
 * @property {number} cookedMeals    Số bữa tự nấu chưa thực hiện
 * @property {number} countedMeals   Trong đó số bữa có định lượng và đã cộng vào tổng
 * @property {number} outsideMeals   Số bữa mua ngoài chưa thực hiện, không tính nguyên liệu
 * @property {{name: string, unit: string, amount: number, meals: number}[]} items
 * @property {{dishId: string, name: string, meals: number}[]} missing  Món tự nấu chưa có định lượng
 *
 * @typedef {{dishes?: string[], ingredients?: string[]}} DishFilter
 *
 * @typedef {Object} MenuInput
 * @property {number} budget              Ngân sách ăn cả kỳ
 * @property {number} [spent]             Tổng đã chi cho ăn uống trong kỳ, gồm cả các bữa đã ăn
 * @property {number} [committed]         Cam kết chi ăn uống chưa trả
 * @property {string} startDate
 * @property {number} days
 * @property {number} people
 * @property {MealSlot[]} slots
 * @property {DishFilter} [likes]
 * @property {DishFilter} [avoid]
 *
 * Một bữa. cost là giá ước tính cho mọi người; actualCost chỉ có ở bữa đã ăn hoặc đã bỏ.
 * @typedef {Object} Meal
 * @property {string} id
 * @property {string} date
 * @property {MealSlot} slot
 * @property {'planned' | 'eaten' | 'skipped'} status
 * @property {string} dishId
 * @property {string} name
 * @property {number} cost
 * @property {number | null} actualCost
 *
 * @typedef {Required<MenuInput> & {version: number, meals: Meal[]}} Menu
 * @typedef {Omit<Menu, 'spent' | 'committed' | 'meals'> & {meals: Omit<Meal, 'actualCost'>[]}} StoredMenu
 *
 * @typedef {Object} MenuChange
 * @property {string} mealId
 * @property {string} date
 * @property {MealSlot} slot
 * @property {{dishId: string, name: string, cost: number}} before
 * @property {{dishId: string, name: string, cost: number}} after
 * @property {number} difference
 *
 * Đề xuất để xem trước. Bỏ đề xuất là không áp dụng nó.
 * @typedef {Object} MenuProposal
 * @property {number} baseVersion
 * @property {number} spent
 * @property {number} committed
 * @property {MenuChange[]} changes
 * @property {number} difference          Chênh lệch giá các bữa chưa thực hiện
 * @property {number} plannedBefore
 * @property {number} plannedAfter
 * @property {number} totalBefore
 * @property {number} totalAfter          Đã chi + cam kết chưa trả + các bữa chưa thực hiện
 * @property {number} remaining           Phần còn lại dành cho các bữa chưa thực hiện
 */

export {};
