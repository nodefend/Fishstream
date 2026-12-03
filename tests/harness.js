const tests = [];

export function test(name, run) {
  tests.push({ name, run });
}

export function equal(actual, expected, label = '') {
  if (!Object.is(actual, expected)) {
    throw new Error(`${label} nhận ${String(actual)}, cần ${String(expected)}`.trim());
  }
}

/** So mọi trường, không phụ thuộc thứ tự khóa. */
export function deepEqual(actual, expected, path = 'giá trị') {
  const bothObjects = [actual, expected].every((v) => v !== null && typeof v === 'object');
  if (!bothObjects) return equal(actual, expected, path);
  equal(Array.isArray(actual), Array.isArray(expected), `${path} (mảng)`);
  const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
  for (const key of keys) {
    equal(Object.hasOwn(actual, key), Object.hasOwn(expected, key), `${path}.${key} (có mặt)`);
    deepEqual(actual[key], expected[key], `${path}.${key}`);
  }
}

/** Kiểm tra cả nội dung lỗi để không nhận nhầm một lỗi khác. */
export function throws(run, pattern) {
  let error;
  try {
    run();
  } catch (caught) {
    error = caught;
  }
  if (!error) throw new Error(`Không báo lỗi, cần ${pattern}`);
  if (!pattern.test(error.message)) throw new Error(`Lỗi "${error.message}" không khớp ${pattern}`);
}

export function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export async function runAll() {
  const results = [];
  for (const { name, run } of tests) {
    try {
      await run();
      results.push({ name, ok: true });
    } catch (error) {
      results.push({ name, ok: false, error: error.message });
    }
  }
  return results;
}
