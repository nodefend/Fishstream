import { outstandingItemsInPeriod } from './budget.js';
import { hasPayments } from './ledger.js';

/** Mỗi dòng là một lượt có thật trong kế hoạch. Tính phương án giảm toàn bộ các lượt phù hợp. */
export function suggestBudgetBalance(plan, { days, shortCost, shortTotal }, { trialItemId, protectedIds }) {
  if (days === 0 || shortTotal === 0) return null;

  const reductions = outstandingItemsInPeriod(plan)
    .filter(({ id, dueDate }) => id !== trialItemId && dueDate >= plan.asOf
      && !protectedIds.has(id) && !hasPayments(plan, id))
    .map(({ id, name, dueDate, remaining }) => ({ id, name, dueDate, amount: remaining }));
  const total = reductions.reduce((sum, { amount }) => sum + amount, 0);
  return {
    reductions,
    total,
    remainingCost: Math.max(0, shortCost - total),
    remainingTotal: Math.max(0, shortTotal - total),
  };
}
