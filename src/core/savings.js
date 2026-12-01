/** @import { SavingsComparison, SavingsMonth, SavingsRow } from './types.js' */
import { assertTarget, assertDeadline } from './goal.js';
import { assertVnd } from './money.js';

/** Giới hạn mô phỏng: 100 năm. */
export const MAX_MONTHS = 1200;

// Lãi suất giữ ở số nguyên, đơn vị 1/10.000 của 1%: 6% là 60.000.
const UNITS_PER_PERCENT = 10_000;
export const MAX_RATE_UNITS = 100 * UNITS_PER_PERCENT;

/**
 * Đọc lãi suất %/năm, nhận dấu phẩy hoặc dấu chấm thập phân, nhiều nhất 4 chữ số lẻ.
 * @returns {{ok: true, value: number} | {ok: false, error: 'empty' | 'negative' | 'format' | 'too_large'}}
 */
export function parseRate(text) {
  if (typeof text !== 'string') return { ok: false, error: 'format' };
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  if (/^[-−]\s*\d/.test(trimmed)) return { ok: false, error: 'negative' };
  const match = /^(0|[1-9]\d*)(?:[.,](\d{1,4}))?$/.exec(trimmed);
  if (!match) return { ok: false, error: 'format' };
  const value = Number(match[1]) * UNITS_PER_PERCENT + Number((match[2] ?? '').padEnd(4, '0'));
  return value > MAX_RATE_UNITS ? { ok: false, error: 'too_large' } : { ok: true, value };
}

function gcd(a, b) {
  return b === 0n ? a : gcd(b, a % b);
}

/** Lãi suất tháng r = lãi suất năm (%) / 100 / 12, ở dạng phân số tối giản. */
function monthlyRate(rateUnits) {
  const top = BigInt(rateUnits);
  const bottom = BigInt(UNITS_PER_PERCENT * 100 * 12);
  const common = gcd(top, bottom);
  return { top: top / common, bottom: bottom / common };
}

const METHODS = ['none', 'simple', 'compound'];

/**
 * Vòng lặp tháng duy nhất, dùng cho cả bảng theo tháng và kết quả đạt mục tiêu.
 * Mỗi tháng theo đúng thứ tự: tính lãi từ tiền đầu tháng, ghi nhận lãi, rồi mới cộng khoản góp.
 *
 * Tiền giữ chính xác, không làm tròn: principal là VND nguyên, các số còn lại là tử số trên scale.
 */
function* runMonths(id, { saved, contribution, rateUnits }) {
  const rate = monthlyRate(rateUnits);
  const monthly = BigInt(contribution);
  let scale = id === 'simple' ? rate.bottom : 1n;
  let principal = BigInt(saved);
  // Lãi tích lũy. Lãi đơn giữ riêng khỏi gốc; lãi kép thì phần này cũng sinh lãi.
  let accrued = 0n;

  for (let month = 1; month <= MAX_MONTHS; month += 1) {
    const opening = { total: principal * scale + accrued, scale };

    // 1. Tính lãi từ số dư đầu tháng.
    let interest = 0n;
    if (id === 'simple') {
      interest = principal * rate.top;
    } else if (id === 'compound') {
      interest = opening.total * rate.top;
      scale *= rate.bottom;
      accrued *= rate.bottom;
    }

    // 2. Ghi nhận lãi vừa tính.
    accrued += interest;

    // 3. Cộng khoản góp cuối tháng; khoản này chỉ sinh lãi từ tháng sau.
    principal += monthly;

    yield {
      month,
      opening,
      interest: { total: interest, scale },
      closing: { total: principal * scale + accrued, scale },
    };
  }
}

/** Xét mục tiêu bằng tổng cuối tháng chính xác, sau khi đã cộng khoản góp. */
function reaches({ closing }, target) {
  return closing.total >= BigInt(target) * closing.scale;
}

/** Làm tròn đến đồng, nửa đồng làm tròn lên. null khi vượt số nguyên an toàn. */
function roundVnd({ total, scale }) {
  const rounded = (2n * total + scale) / (2n * scale);
  return rounded <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(rounded) : null;
}

function summarize(state, month, { target, saved, contribution }) {
  const principal = saved + contribution * month;
  const total = roundVnd(state);
  return {
    principal,
    interest: total === null ? null : total - principal,
    total,
    // Chỉ vượt giới hạn hiển thị khi tổng đã lớn hơn mọi mục tiêu cho phép.
    short: total === null ? 0 : Math.max(0, target - total),
  };
}

/** @returns {SavingsRow} */
function simulate(id, input) {
  const { target, saved, deadline, contribution, rateUnits } = input;
  const months = runMonths(id, input);
  let month = 0;
  let reachedMonth = saved >= target ? 0 : null;
  let atDeadline = null;
  // Không góp và không có gốc sinh lãi thì tổng không bao giờ tăng.
  const grows = contribution > 0 || (id !== 'none' && rateUnits > 0 && saved > 0);
  const deadlineMonth = deadline ?? 0;

  while (month < MAX_MONTHS && (month < deadlineMonth || (reachedMonth === null && grows))) {
    const step = months.next().value;
    month = step.month;
    if (reachedMonth === null && reaches(step, target)) reachedMonth = month;
    if (month === deadline) atDeadline = summarize(step.closing, month, input);
  }

  let status = 'reached';
  if (reachedMonth === 0) status = 'already';
  else if (reachedMonth === null) status = grows ? 'out_of_range' : 'unreachable';
  return { id, status, reachedMonth, atDeadline };
}

function assertInput({ target, saved, deadline, contribution, rateUnits }) {
  assertTarget(target);
  assertVnd(saved, 'Số đã dành');
  assertDeadline(deadline);
  assertVnd(contribution, 'Khoản góp mỗi tháng');
  if (!Number.isInteger(rateUnits) || rateUnits < 0 || rateUnits > MAX_RATE_UNITS) {
    throw new RangeError('Lãi suất phải từ 0 đến 100%/năm');
  }
}

/**
 * Bảng theo tháng của một cách tính. Mỗi số được làm tròn riêng từ giá trị chính xác,
 * nên cộng các ô đã làm tròn có thể lệch vài đồng so với tổng.
 *
 * @param {'none' | 'simple' | 'compound'} id
 * @param {{target: number, saved: number, deadline: number | null, contribution: number, rateUnits: number}} input
 * @param {number} count
 * @returns {SavingsMonth[]}
 */
export function listSavingsMonths(id, input, count) {
  assertInput(input);
  if (!METHODS.includes(id)) throw new RangeError(`Không có cách tính ${id}`);
  if (!Number.isInteger(count) || count < 1 || count > MAX_MONTHS) {
    throw new RangeError(`Số tháng phải từ 1 đến ${MAX_MONTHS}`);
  }
  const rows = [];
  for (const step of runMonths(id, input)) {
    rows.push({
      month: step.month,
      opening: roundVnd(step.opening),
      interest: roundVnd(step.interest),
      contribution: input.contribution,
      closing: roundVnd(step.closing),
      reached: reaches(step, input.target),
    });
    if (step.month === count) break;
  }
  return rows;
}

/**
 * So sánh không tính lãi, lãi đơn và lãi kép với cùng số ban đầu, khoản góp và thời hạn.
 * Khoản góp giữ nguyên mỗi tháng đến hết hạn, kể cả khi đã đạt mục tiêu.
 *
 * @param {{target: number, saved: number, deadline: number | null, contribution: number, rateUnits: number}} input
 * @returns {SavingsComparison}
 */
export function compareSavings({ target, saved, deadline, contribution, rateUnits }) {
  const input = { target, saved, deadline, contribution, rateUnits };
  assertInput(input);
  const rows = METHODS.map((id) => simulate(id, input));
  const [, simple, compound] = rows.map(({ atDeadline }) => atDeadline?.total ?? null);
  return {
    ...input,
    rows,
    compoundAdvantage: simple === null || compound === null ? null : compound - simple,
  };
}
