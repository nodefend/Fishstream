export const MAX_INPUT_VND = 1_000_000_000;

const VND_PATTERN = /^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)$/;

/** Số tiền đầu vào hợp lệ: nguyên, từ 0 đến 1.000.000.000. */
export function isVnd(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_INPUT_VND;
}

export function assertVnd(value, label) {
  if (!isVnd(value)) {
    throw new RangeError(`${label} phải là VND nguyên từ 0 đến ${MAX_INPUT_VND}`);
  }
}

/**
 * Đọc chuỗi người dùng nhập. Không ép giá trị sai thành 0.
 * @returns {{ok: true, value: number} | {ok: false, error: 'empty' | 'format' | 'too_large'}}
 */
export function parseVnd(text) {
  if (typeof text !== 'string') return { ok: false, error: 'format' };
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  if (!VND_PATTERN.test(trimmed)) return { ok: false, error: 'format' };
  const value = Number(trimmed.replaceAll('.', ''));
  return value > MAX_INPUT_VND ? { ok: false, error: 'too_large' } : { ok: true, value };
}

/** Nhận cả số âm vì kết quả tính có thể âm. */
export function formatVnd(value) {
  if (!Number.isSafeInteger(value)) throw new RangeError('Số tiền phải là số nguyên');
  const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${value < 0 ? '-' : ''}${digits} đ`;
}
