/** @import { Goal, GoalDraft, Plan } from '../core/types.js' */
import { calculateGoal, listMilestones, MAX_PERIODS } from '../core/goal.js';
import { formatVnd, parseVnd } from '../core/money.js';
import { parseName } from '../core/name.js';

// Các hàm ở đây không sửa kế hoạch và không lưu gì. Hủy là bỏ bản nháp.

const FIELDS = ['name', 'target', 'saved', 'deadline'];

const asText = (amount) => formatVnd(amount).replace(' đ', '');

/** Bắt đầu từ lộ trình đã chốt hoặc mẫu. @param {Plan} plan @returns {GoalDraft} */
export function startGoal(plan, template) {
  const source = plan.goal ?? template;
  return {
    baseRevision: plan.revision,
    texts: {
      name: source.name,
      target: asText(source.target),
      saved: asText(source.saved),
      deadline: source.deadline === null ? '' : String(source.deadline),
    },
    cashflow: structuredClone(source.cashflow),
    optionId: null,
  };
}

/** Đổi đầu vào thì phương án đang chọn không còn hiệu lực. @returns {GoalDraft} */
export function setGoalField(draft, field, text) {
  if (!FIELDS.includes(field)) throw new Error(`Không có ô ${field}`);
  return { ...draft, texts: { ...draft.texts, [field]: text }, optionId: null };
}

function parseDeadline(text) {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^[1-9]\d*$/.test(trimmed)) return { ok: false, error: 'format' };
  const value = Number(trimmed);
  return value > MAX_PERIODS ? { ok: false, error: 'too_large' } : { ok: true, value };
}

/** Đọc các ô nhập. values là null khi còn ô sai. */
export function parseGoal({ texts }) {
  const parsed = {
    name: parseName(texts.name),
    target: parseVnd(texts.target),
    saved: parseVnd(texts.saved),
    deadline: parseDeadline(texts.deadline),
  };
  if (parsed.target.ok && parsed.target.value === 0) parsed.target = { ok: false, error: 'zero' };
  const errors = {};
  const values = {};
  for (const field of FIELDS) {
    if (parsed[field].ok) values[field] = parsed[field].value;
    else errors[field] = parsed[field].error;
  }
  return { errors, values: Object.keys(errors).length === 0 ? values : null };
}

/** Kết quả lộ trình và phương án đang chọn của một mục tiêu. @param {Goal} goal */
export function evaluateGoal(goal) {
  const result = calculateGoal(goal);
  const selected = result.options.find(({ id }) => id === goal.optionId) ?? null;
  return { result, selected, milestones: selected ? listMilestones(result, selected) : [] };
}

/** @returns {{errors: Object, evaluation: ReturnType<typeof evaluateGoal> | null}} */
export function evaluateGoalDraft(draft) {
  const { errors, values } = parseGoal(draft);
  return {
    errors,
    evaluation: values && evaluateGoal({ ...values, cashflow: draft.cashflow, optionId: draft.optionId }),
  };
}

/** Chỉ chốt được phương án thật sự dẫn tới mục tiêu. */
export function canCommit({ status }) {
  return status === 'on_time' || status === 'late' || status === 'no_deadline';
}

/**
 * Kế hoạch ứng viên có lộ trình. Số dư, dự phòng và khoản dự kiến giữ nguyên.
 * Chốt lại lộ trình đang có giữ ngày bắt đầu và các lần ghi nhận tiền đã dành: chốt chỉ đổi phần dự kiến,
 * không thêm hay bớt tiền thực góp. @returns {Plan}
 */
export function applyGoal(plan, draft) {
  if (draft.baseRevision !== plan.revision) {
    throw new Error('Bản nháp được tạo từ phiên bản kế hoạch khác');
  }
  const { evaluation } = evaluateGoalDraft(draft);
  if (!evaluation?.selected || !canCommit(evaluation.selected)) {
    throw new Error('Chưa có phương án chốt được');
  }
  const contributions = plan.goal?.contributions ?? [];
  return {
    ...plan,
    goal: {
      ...parseGoal(draft).values,
      optionId: draft.optionId,
      startDate: plan.goal?.startDate ?? plan.asOf,
      cashflow: structuredClone(draft.cashflow),
      ...(contributions.length > 0 && { contributions: structuredClone(contributions) }),
    },
  };
}
