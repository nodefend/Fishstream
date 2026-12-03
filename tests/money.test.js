import { formatVnd, isVnd, parseVnd } from '../src/core/money.js';
import { deepEqual, equal, test, throws } from './harness.js';

for (const [text, value] of [
  ['0', 0], ['800000', 800_000], ['800.000', 800_000], [' 1.200.000 ', 1_200_000],
  ['1000000000', 1_000_000_000], ['1.000.000.000', 1_000_000_000],
]) {
  test(`parseVnd nhận "${text}"`, () => deepEqual(parseVnd(text), { ok: true, value }));
}

for (const [text, error] of [
  ['', 'empty'], ['   ', 'empty'], ['-1', 'format'], ['1,5', 'format'], ['1.5', 'format'],
  ['80.00', 'format'], ['8000.000', 'format'], ['0.800', 'format'], ['0800', 'format'],
  ['800k', 'format'], ['abc', 'format'], ['1e6', 'format'], ['800 000', 'format'],
  ['1.000.000.001', 'too_large'], ['9'.repeat(400), 'too_large'],
]) {
  test(`parseVnd từ chối "${text.slice(0, 20)}"`, () => deepEqual(parseVnd(text), { ok: false, error }));
}

test('parseVnd từ chối giá trị không phải chuỗi', () => {
  for (const value of [800_000, null, undefined, NaN]) {
    deepEqual(parseVnd(value), { ok: false, error: 'format' });
  }
});

test('isVnd chỉ nhận số nguyên trong giới hạn', () => {
  for (const value of [0, 1, 1_000_000_000]) equal(isVnd(value), true);
  for (const value of [-1, 0.5, NaN, Infinity, '1', null, 1_000_000_001]) equal(isVnd(value), false);
});

test('formatVnd ghi đủ chữ số', () => {
  equal(formatVnd(0), '0 đ');
  equal(formatVnd(999), '999 đ');
  equal(formatVnd(70_000), '70.000 đ');
  equal(formatVnd(4_000_000), '4.000.000 đ');
  equal(formatVnd(-500_000), '-500.000 đ');
  throws(() => formatVnd(1.5), /số nguyên/);
});
