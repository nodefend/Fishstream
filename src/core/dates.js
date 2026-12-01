const MS_PER_DAY = 86_400_000;

/** Đổi ngày ISO thành số thứ tự ngày theo UTC. Ngày không có thật bị từ chối. */
export function toUtcDay(iso) {
  const match = typeof iso === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Ngày không hợp lệ: ${iso}`);
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (new Date(ms).toISOString().slice(0, 10) !== iso) {
    throw new RangeError(`Ngày không hợp lệ: ${iso}`);
  }
  return ms / MS_PER_DAY;
}

/** Ngày ISO sau (hoặc trước, nếu âm) iso đúng count ngày. */
export function addDays(iso, count) {
  return new Date((toUtcDay(iso) + count) * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Số ngày từ asOf đến periodEnd, tính cả hai đầu. Trả 0 khi kỳ đã kết thúc. */
export function daysRemaining(asOf, periodEnd) {
  return Math.max(0, toUtcDay(periodEnd) - toUtcDay(asOf) + 1);
}
