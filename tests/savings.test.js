import { createStore } from '../src/app/store.js';
import { calculateGoal } from '../src/core/goal.js';
import { compareSavings, listSavingsMonths, MAX_MONTHS, parseRate } from '../src/core/savings.js';
import { createCarGoalTemplate } from '../src/data/sample-car-goal.js';
import { createStudentPlan } from '../src/data/sample-student.js';
import { createFakeStorage } from './fake-storage.js';
import { deepEqual, deepFreeze, equal, test, throws } from './harness.js';

const PERCENT = 10_000;
const base = {
  target: 300_000_000, saved: 16_000_000, deadline: 12, contribution: 2_000_000, rateUnits: 6 * PERCENT,
};
const run = (change = {}) => compareSavings({ ...base, ...change });
const months = (result) => result.rows.map(({ reachedMonth }) => reachedMonth);
const statuses = (result) => result.rows.map(({ status }) => status);
const totals = (result) => result.rows.map(({ atDeadline }) => atDeadline.total);

// Số mong đợi lấy từ ca nghiệm thu của nhóm.

test('gửi tiết kiệm: ca 300 triệu, 6%/năm, đủ mọi ô', () => {
  deepEqual(run().rows, [
    {
      id: 'none', status: 'reached', reachedMonth: 142,
      atDeadline: { principal: 40_000_000, interest: 0, total: 40_000_000, short: 260_000_000 },
    },
    {
      id: 'simple', status: 'reached', reachedMonth: 109,
      atDeadline: { principal: 40_000_000, interest: 1_620_000, total: 41_620_000, short: 258_380_000 },
    },
    {
      id: 'compound', status: 'reached', reachedMonth: 105,
      atDeadline: { principal: 40_000_000, interest: 1_657_970, total: 41_657_970, short: 258_342_030 },
    },
  ]);
  equal(run().compoundAdvantage, 37_970);
});

test('gửi tiết kiệm: 0% thì ba dòng giống nhau', () => {
  const result = run({ rateUnits: 0 });
  deepEqual(totals(result), [40_000_000, 40_000_000, 40_000_000]);
  deepEqual(months(result), [142, 142, 142]);
  deepEqual(result.rows.map(({ atDeadline }) => atDeadline.interest), [0, 0, 0]);
  equal(result.compoundAdvantage, 0);
});

test('gửi tiết kiệm: tính lãi trước, góp cuối tháng', () => {
  // Tháng 1 chỉ 16 triệu sinh lãi: 80.000. Nếu góp trước thì lãi là 90.000.
  deepEqual(totals(run({ deadline: 1 })), [18_000_000, 18_080_000, 18_080_000]);
  // Tháng 2: lãi đơn trên 18 triệu là 90.000; lãi kép trên 18.080.000 là 90.400.
  deepEqual(totals(run({ deadline: 2 })), [20_000_000, 20_170_000, 20_170_400]);
});

test('gửi tiết kiệm: không có sẵn tiền thì tháng đầu chưa có lãi', () => {
  deepEqual(totals(run({ saved: 0, deadline: 1 })), [2_000_000, 2_000_000, 2_000_000]);
  deepEqual(totals(run({ saved: 0, deadline: 2 })), [4_000_000, 4_010_000, 4_010_000]);
  deepEqual(totals(run({ saved: 0, deadline: 3 })), [6_000_000, 6_030_000, 6_030_050]);
});

test('gửi tiết kiệm: chỉ làm tròn khi hiển thị, không làm tròn từng tháng', () => {
  // 100 đ, 4%/năm: lãi tháng 1/3 đ. Làm tròn từng tháng sẽ mất hết lãi.
  const result = run({ target: 1_000, saved: 100, contribution: 0, rateUnits: 4 * PERCENT, deadline: 12 });
  deepEqual(totals(result), [100, 104, 104]);
  // Nửa đồng làm tròn lên: 100 đ, 6%/năm, một tháng là 100,5 đ.
  equal(totals(run({ target: 1_000, saved: 100, contribution: 0, deadline: 1 }))[1], 101);
});

test('gửi tiết kiệm: so với mục tiêu bằng giá trị chính xác', () => {
  // Sau một tháng có 100,5 đ, hiển thị 101 đ, nhưng chưa đạt 101 đ.
  const result = run({ target: 101, saved: 100, contribution: 0, deadline: 1 });
  deepEqual(months(result).slice(1), [2, 2]);
});

test('gửi tiết kiệm: đạt đúng mục tiêu tính là đạt', () => {
  deepEqual(months(run({ target: 40_000_000 })), [12, 12, 12]);
  deepEqual(months(run({ target: 41_620_000 })), [13, 12, 12]);
  deepEqual(months(run({ target: 41_620_001 })), [13, 13, 12]);
});

test('gửi tiết kiệm: lãi đơn không vượt lãi kép, cả hai không kém không lãi', () => {
  for (const rateUnits of [0, 1, 33_333, 60_000, 123_456, 1_000_000]) {
    const result = run({ rateUnits, deadline: 120 });
    const [none, simple, compound] = totals(result);
    equal(none <= simple && simple <= compound, true, `tổng ở ${rateUnits}`);
    const [a, b, c] = months(result);
    equal(a >= b && b >= c, true, `tháng ở ${rateUnits}`);
    for (const { atDeadline } of result.rows) {
      equal(atDeadline.principal + atDeadline.interest, atDeadline.total);
      equal(atDeadline.principal, 256_000_000);
    }
  }
});

test('gửi tiết kiệm: mục tiêu đã đạt vẫn có số tại hạn', () => {
  const result = run({ target: 16_000_000 });
  deepEqual(statuses(result), ['already', 'already', 'already']);
  deepEqual(months(result), [0, 0, 0]);
  deepEqual(totals(result), [40_000_000, 41_620_000, 41_657_970]);
  deepEqual(result.rows.map(({ atDeadline }) => atDeadline.short), [0, 0, 0]);
});

test('gửi tiết kiệm: không góp, không gốc hoặc không lãi thì không thể đạt', () => {
  deepEqual(statuses(run({ contribution: 0, saved: 0 })), ['unreachable', 'unreachable', 'unreachable']);
  deepEqual(statuses(run({ contribution: 0, rateUnits: 0 })), ['unreachable', 'unreachable', 'unreachable']);
  const onlyInterest = run({ contribution: 0, saved: 200_000_000 });
  deepEqual(statuses(onlyInterest), ['unreachable', 'reached', 'reached']);
  deepEqual(months(onlyInterest), [null, 100, 82]);
});

test('gửi tiết kiệm: vượt 1.200 tháng thì báo ngoài phạm vi, dừng được', () => {
  const started = performance.now();
  const result = run({ contribution: 1, rateUnits: 1, deadline: 600 });
  deepEqual(statuses(result), ['out_of_range', 'out_of_range', 'out_of_range']);
  deepEqual(months(result), [null, null, null]);
  equal(performance.now() - started < 2_000, true, 'thời gian chạy');
  // Biên: đúng 1.200 tháng vẫn đạt, thêm 1 đ thì ngoài phạm vi.
  const edge = { saved: 0, contribution: 1_000, rateUnits: 0 };
  deepEqual(months(run({ ...edge, target: 1_000 * MAX_MONTHS })), [1200, 1200, 1200]);
  deepEqual(statuses(run({ ...edge, target: 1_000 * MAX_MONTHS + 1 })), Array(3).fill('out_of_range'));
});

test('gửi tiết kiệm: số quá lớn không thành Infinity', () => {
  const result = run({
    target: 1_000_000_000, saved: 1_000_000_000, contribution: 1_000_000_000,
    rateUnits: 100 * PERCENT, deadline: 600,
  });
  const [none, simple, compound] = result.rows;
  equal(none.atDeadline.total, 601_000_000_000);
  equal(Number.isSafeInteger(simple.atDeadline.total), true);
  deepEqual(compound.atDeadline, { principal: 601_000_000_000, interest: null, total: null, short: 0 });
  equal(result.compoundAdvantage, null);
});

test('gửi tiết kiệm: không có hạn vẫn có tháng đạt', () => {
  const result = run({ deadline: null });
  deepEqual(result.rows.map(({ atDeadline }) => atDeadline), [null, null, null]);
  deepEqual(months(result), [142, 109, 105]);
  equal(result.compoundAdvantage, null);
});

test('gửi tiết kiệm: từ chối đầu vào sai, không sửa đầu vào', () => {
  for (const value of [-1, 0.5, NaN, Infinity, '1', undefined, 1_000_000_001]) {
    throws(() => run({ target: value }), /Số tiền mục tiêu/);
    throws(() => run({ saved: value }), /Số đã dành/);
    throws(() => run({ contribution: value }), /Khoản góp/);
  }
  throws(() => run({ target: 0 }), /lớn hơn 0/);
  for (const rateUnits of [-1, 0.5, NaN, Infinity, '6', undefined, 1_000_001]) {
    throws(() => run({ rateUnits }), /Lãi suất/);
  }
  for (const deadline of [0, -1, 1.5, 601, undefined]) throws(() => run({ deadline }), /Thời hạn/);
  compareSavings(deepFreeze({ ...base }));
});

// Bảng theo tháng: cùng bộ tính với kết quả đạt mục tiêu

const table = (id, count, change = {}) => listSavingsMonths(id, { ...base, ...change }, count);
const monthRow = (month, opening, interest, closing, reached = false) => (
  { month, opening, interest, contribution: 2_000_000, closing, reached }
);

test('bảng tháng: tháng 1 và 2, lãi đơn và lãi kép', () => {
  deepEqual(table('simple', 2), [
    monthRow(1, 16_000_000, 80_000, 18_080_000), monthRow(2, 18_080_000, 90_000, 20_170_000),
  ]);
  deepEqual(table('compound', 2), [
    monthRow(1, 16_000_000, 80_000, 18_080_000), monthRow(2, 18_080_000, 90_400, 20_170_400),
  ]);
  deepEqual(table('none', 2), [
    monthRow(1, 16_000_000, 0, 18_000_000), monthRow(2, 18_000_000, 0, 20_000_000),
  ]);
});

test('bảng tháng: tổng sau 12 tháng', () => {
  deepEqual(['none', 'simple', 'compound'].map((id) => table(id, 12)[11].closing), [
    40_000_000, 41_620_000, 41_657_970,
  ]);
});

for (const id of ['simple', 'compound']) {
  test(`bảng tháng ${id}: bắt đầu từ 0 đ, lãi tháng 1 là 0, tháng 2 là 10.000`, () => {
    deepEqual(table(id, 2, { saved: 0 }), [
      monthRow(1, 0, 0, 2_000_000), monthRow(2, 2_000_000, 10_000, 4_010_000),
    ]);
  });
}

test('bảng tháng: từ 0 đ, lãi tháng 3 bắt đầu khác nhau', () => {
  // Lãi đơn trên gốc 4.000.000; lãi kép trên 4.010.000 đã gồm lãi tháng 2.
  equal(table('simple', 3, { saved: 0 })[2].interest, 20_000);
  equal(table('compound', 3, { saved: 0 })[2].interest, 20_050);
});

test('bảng tháng: lãi đơn mỗi tháng tăng đều 10.000 vì chỉ gốc sinh lãi', () => {
  deepEqual(table('simple', 5).map(({ interest }) => interest), [80_000, 90_000, 100_000, 110_000, 120_000]);
});

test('bảng tháng: xét mục tiêu sau khi cộng khoản góp cuối tháng', () => {
  // Chỉ có lãi thì 16.080.000; phải cộng khoản góp mới đạt 18.080.000 trong tháng 1.
  equal(table('simple', 1, { target: 18_080_000 })[0].reached, true);
  equal(table('simple', 1, { target: 18_080_001 })[0].reached, false);
  equal(run({ target: 18_080_000 }).rows[1].reachedMonth, 1);
  equal(run({ target: 18_080_001 }).rows[1].reachedMonth, 2);
});

test('bảng tháng: lãi giữ riêng của lãi đơn vẫn được tính vào mục tiêu', () => {
  // Riêng gốc tháng 12 là 40.000.000, chưa tới mục tiêu.
  equal(table('simple', 12, { target: 41_620_000 })[11].reached, true);
  equal(table('none', 12, { target: 41_620_000 })[11].reached, false);
});

test('bảng tháng: khớp kết quả đạt mục tiêu và tổng tại hạn', () => {
  for (const saved of [0, 16_000_000]) {
    for (const rateUnits of [0, 1, 33_333, 60_000, 123_456]) {
      for (const deadline of [1, 2, 12, 37]) {
        for (const row of run({ saved, rateUnits, deadline }).rows) {
          const months = table(row.id, 200, { saved, rateUnits, deadline });
          const label = `${row.id} ${saved} ${rateUnits} ${deadline}`;
          equal(months.find(({ reached }) => reached).month, row.reachedMonth, `tháng đạt ${label}`);
          equal(months[deadline - 1].closing, row.atDeadline.total, `tổng ${label}`);
        }
      }
    }
  }
});

test('bảng tháng: tổng đầu tháng là tổng cuối tháng trước', () => {
  for (const id of ['none', 'simple', 'compound']) {
    const months = table(id, 60, { rateUnits: 33_333 });
    for (let i = 1; i < months.length; i += 1) equal(months[i].opening, months[i - 1].closing, `${id} ${i}`);
  }
});

test('bảng tháng: lãi chưa tới nửa đồng vẫn được cộng dồn chính xác', () => {
  // Lãi mỗi tháng 1/3 đ hiển thị 0 đ, nhưng sau 3 tháng tổng là 101 đ.
  const months = table('simple', 3, { target: 1_000, saved: 100, contribution: 0, rateUnits: 4 * PERCENT });
  deepEqual(months.map(({ interest }) => interest), [0, 0, 0]);
  deepEqual(months.map(({ closing }) => closing), [100, 101, 101]);
  const exact = table('simple', 3, { target: 101, saved: 100, contribution: 0, rateUnits: 4 * PERCENT });
  deepEqual(exact.map(({ reached }) => reached), [false, false, true]);
});

test('bảng tháng: 0% thì lãi luôn bằng 0 ở cả ba cách', () => {
  for (const id of ['none', 'simple', 'compound']) {
    for (const { interest } of table(id, 24, { rateUnits: 0 })) equal(interest, 0);
  }
});

test('bảng tháng: từ chối đầu vào sai, giới hạn 1.200 tháng', () => {
  equal(table('compound', MAX_MONTHS, { rateUnits: 1 }).length, MAX_MONTHS);
  for (const count of [0, -1, 1.5, NaN, '12', undefined, MAX_MONTHS + 1]) {
    throws(() => table('simple', count), /Số tháng/);
  }
  throws(() => table('unknown', 1), /Không có cách tính/);
  throws(() => table('simple', 1, { saved: -1 }), /Số đã dành/);
  throws(() => table('simple', 1, { rateUnits: -1 }), /Lãi suất/);
});

test('bảng tháng: số quá lớn là null, không thành Infinity', () => {
  const last = table('compound', 600, { saved: 1_000_000_000, rateUnits: 100 * PERCENT })[599];
  deepEqual([last.opening, last.interest, last.closing, last.reached], [null, null, null, true]);
});

for (const [text, value] of [
  ['0', 0], ['6', 60_000], [' 6 ', 60_000], ['5,5', 55_000], ['5.5', 55_000], ['0,0001', 1],
  ['6,1234', 61_234], ['6,50', 65_000], ['100', 1_000_000], ['100,0000', 1_000_000],
]) {
  test(`lãi suất nhận "${text}"`, () => deepEqual(parseRate(text), { ok: true, value }));
}
for (const [text, error] of [
  ['', 'empty'], ['  ', 'empty'], ['-1', 'negative'], ['-0,5', 'negative'], ['−6', 'negative'],
  ['abc', 'format'], ['6%', 'format'], ['6.', 'format'], [',5', 'format'], ['06', 'format'],
  ['1e2', 'format'], ['1.000,5', 'format'], ['6,12345', 'format'], ['Infinity', 'format'], ['NaN', 'format'],
  ['100,0001', 'too_large'], ['101', 'too_large'], ['9'.repeat(400), 'too_large'],
]) {
  test(`lãi suất từ chối "${text.slice(0, 12)}"`, () => deepEqual(parseRate(text), { ok: false, error }));
}

// Store: chỉ đọc

function setup() {
  const storage = createFakeStorage();
  const store = createStore({
    basePlan: createStudentPlan(), goalTemplate: createCarGoalTemplate(), getStorage: () => storage,
  });
  return { storage, store };
}
function openCase(store) {
  store.startGoalDraft();
  store.changeGoal('target', '300.000.000');
  store.changeGoal('saved', '16.000.000');
  store.changeGoal('deadline', '12');
}

test('store: lấy số liệu từ phương án đang xem', () => {
  const { store } = setup();
  openCase(store);
  const { status, comparison } = store.compareSavings('keep', '6');
  equal(status, 'compared');
  deepEqual(comparison, run());
  deepEqual(
    ['keep', 'cut-dining', 'cut-all'].map((id) => store.compareSavings(id, '0').comparison.contribution),
    [2_000_000, 2_400_000, 3_000_000],
  );
});

test('store: so sánh và đổi lãi suất không đổi trạng thái, không ghi, không báo listener', () => {
  const { store, storage } = setup();
  store.startGoalDraft();
  store.selectGoalOption('cut-all');
  store.commitGoal();
  openCase(store);
  store.selectGoalOption('keep');
  const before = store.getState();
  const raw = JSON.stringify([...storage.data]);
  const writes = storage.writes;
  let calls = 0;
  store.subscribe(() => { calls += 1; });
  for (const rate of ['6', '0', '12,5', '-1', 'abc', '', '100']) {
    for (const id of ['keep', 'cut-dining', 'cut-all', 'unknown']) store.compareSavings(id, rate);
  }
  deepEqual(store.getState(), before);
  equal(JSON.stringify([...storage.data]), raw);
  equal(storage.writes, writes);
  equal(calls, 0);
  store.cancelGoal();
  equal(store.getState().goal.selected.periods, 8);
  equal(store.getState().goal.result.saved, 6_000_000);
  deepEqual([store.getState().plan.balance, store.getState().plan.reserve], [4_000_000, 300_000]);
});

test('store: sửa kết quả nhận được không ảnh hưởng lần so sánh sau', () => {
  const { store } = setup();
  openCase(store);
  store.compareSavings('keep', '6').comparison.rows[0].atDeadline.total = 0;
  deepEqual(store.compareSavings('keep', '6').comparison, run());
});

test('store: báo rõ khi thiếu nháp, ô sai, phương án lạ, lãi suất sai', () => {
  const { store } = setup();
  deepEqual(store.compareSavings('keep', '6'), { status: 'no_draft' });
  openCase(store);
  deepEqual(store.compareSavings('unknown', '6'), { status: 'option_unavailable' });
  deepEqual(store.compareSavings('keep', '-1'), { status: 'invalid_rate', error: 'negative' });
  store.changeGoal('target', '');
  deepEqual(store.compareSavings('keep', '6'), { status: 'invalid_goal' });
});

test('store: phương án dành 0 vẫn xem được', () => {
  const template = createCarGoalTemplate();
  template.cashflow.income = 10_000_000;
  const store = createStore({
    basePlan: createStudentPlan(), goalTemplate: template, getStorage: () => createFakeStorage(),
  });
  store.startGoalDraft();
  deepEqual(statuses(store.compareSavings('keep', '0').comparison), Array(3).fill('unreachable'));
  deepEqual(statuses(store.compareSavings('keep', '6').comparison), ['unreachable', 'reached', 'reached']);
});

test('dòng không lãi khớp lộ trình mua xe 12, 10, 8 tháng', () => {
  const { store } = setup();
  store.startGoalDraft();
  deepEqual(calculateGoal(createCarGoalTemplate()).options.map(({ id, periods }) => [id, periods]), [
    ['keep', 12], ['cut-dining', 10], ['cut-all', 8],
  ]);
  deepEqual(['keep', 'cut-dining', 'cut-all'].map((id) => months(store.compareSavings(id, '0').comparison)), [
    [12, 12, 12], [10, 10, 10], [8, 8, 8],
  ]);
});
