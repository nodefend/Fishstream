import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDashboardRepository, mockProfiles } from '../src/data/mockData';
import { budgetMetrics, createDashboardState, dashboardReducer, dishFor, eligibleDishes, goalMetrics, ingredientsFor, mealTotal, money, replanProposal, scenarioModel, simulateCashflow, viewDates } from '../src/model/dashboardModel';

test('Adapter trả bản sao độc lập, giữ nguyên dữ liệu mẫu trong repo', async () => {
  const a = await mockDashboardRepository.loadProfiles();
  a.minh.profile.balance = 0;
  assert.equal((await mockDashboardRepository.loadProfiles()).minh.profile.balance, 10800000);
});
test('Định dạng VND đầy đủ, không tiền phân số hoặc NaN', () => {
  assert.equal(money(1200000), '1.200.000 đ'); assert.equal(money(0), '0 đ'); assert.equal(money(-100000), '−100.000 đ');
  assert.throws(() => money(NaN)); assert.throws(() => money(1.25));
});
test('Catalog đi qua adapter, model không phụ thuộc catalog mock cố định', () => {
  const data = structuredClone(mockProfiles);
  data.minh.catalog.find((dish) => dish.id === 'dau-sot-ca')!.price = 23000;
  assert.equal(mealTotal(createDashboardState(data).profiles.minh, '2026-12-01'), 53000);
  assert.equal(mealTotal(createDashboardState(mockProfiles).profiles.minh, '2026-12-01'), 52000);
});
test('Ba góc nhìn có ngày UTC đúng, tuần bắt đầu thứ Hai', () => {
  assert.deepEqual(viewDates('2026-12-01', 'today'), ['2026-12-01']);
  assert.equal(viewDates('2026-12-01', 'sevenDays').at(-1), '2026-12-07');
  assert.equal(viewDates('2026-12-01', 'week')[0], '2026-11-30');
  assert.equal(viewDates('2026-12-06', 'week')[0], '2026-11-30');
});
test('Hạn mức dùng chi thực tế tháng hiện tại, không trừ lại lịch sử vào B', () => {
  const profile = createDashboardState(mockProfiles).profiles.minh;
  const result = budgetMetrics(profile);
  assert.equal(result.spent, 1840000); assert.equal(result.spendingPercent, 46);
  assert.equal(result.balance, 10800000); assert.equal(result.days, 31);
  assert.equal(result.status, 'green'); assert.equal(mealTotal(profile, profile.snapshot.today), 52000);
});
test('Áp dụng gợi ý chỉ giải phóng dự kiến, không đổi số dư/lịch sử/tiết kiệm', () => {
  const before = createDashboardState(mockProfiles);
  const next = dashboardReducer(before, { type: 'balance', active: true });
  assert.equal(budgetMetrics(next.profiles.minh).outstanding, budgetMetrics(before.profiles.minh).outstanding - 64000);
  assert.deepEqual(next.profiles.minh.snapshot, before.profiles.minh.snapshot);
  const undo = dashboardReducer(next, { type: 'balance', active: false });
  assert.deepEqual(budgetMetrics(undo.profiles.minh), budgetMetrics(before.profiles.minh));
});
test('Mục tiêu lấy số đã dành đúng một lần', () => {
  const result = goalMetrics(createDashboardState(mockProfiles).profiles.minh);
  assert.equal(result.percent, 20); assert.equal(result.remaining, 24000000); assert.equal(result.months, 8);
});
test('Hai hồ sơ không rò lựa chọn hoặc kịch bản sang nhau', () => {
  let state = createDashboardState(mockProfiles);
  state = dashboardReducer(state, { type: 'scenario', changes: { reduction: 300000 } });
  state = dashboardReducer(state, { type: 'profile', profileId: 'lan' });
  assert.equal(state.profiles.lan.controls.reduction, 0); assert.equal(state.profiles.lan.snapshot.profile.balance, 4500000);
  state = dashboardReducer(state, { type: 'profile', profileId: 'minh' });
  assert.equal(state.profiles.minh.controls.reduction, 300000);
});
test('Đổi món chỉ cập nhật bản thử, bảo vệ bữa đã ăn và món sai khung bữa', () => {
  const initial = createDashboardState(mockProfiles);
  const next = dashboardReducer(initial, { type: 'swap', mealId: '2026-12-01:lunch', dishId: 'rau-xao-nam' });
  assert.equal(next.profiles.minh.mealOverrides['2026-12-01:lunch'], 'rau-xao-nam');
  assert.equal(initial.profiles.minh.mealOverrides['2026-12-01:lunch'], undefined);
  assert.deepEqual(next.profiles.minh.snapshot.transactions, initial.profiles.minh.snapshot.transactions);
  assert.equal(dashboardReducer(initial, { type: 'swap', mealId: '2026-12-01:breakfast', dishId: 'mi-trung' }), initial);
  assert.equal(dashboardReducer(initial, { type: 'swap', mealId: '2026-12-01:lunch', dishId: 'chao-trung' }), initial);
});
test('Nguyên liệu cộng đúng các bữa chưa ăn, không cộng bữa sáng đã ăn', () => {
  const result = ingredientsFor(createDashboardState(mockProfiles).profiles.minh, '2026-12-01');
  assert.equal(result.find((item) => item.name === 'Gạo')!.quantity, 200);
  assert.equal(result.find((item) => item.name === 'Trứng')!.quantity, 2);
  assert.equal(result.find((item) => item.name === 'Đậu hũ')!.quantity, 150);
});
test('Nguyên liệu cần tránh chặn ở cả đề xuất và reducer', () => {
  const initial = dashboardReducer(createDashboardState(mockProfiles), { type: 'preferences', preferences: { likedIngredients: ['Trứng'], avoidedIngredients: ['Trứng'] } });
  const profile = initial.profiles.minh;
  const meal = profile.snapshot.meals.find((item) => item.id === '2026-12-01:lunch')!;
  assert.ok(eligibleDishes(profile, meal).every((dish) => dish.ingredients.every((item) => item.name !== 'Trứng')));
  assert.equal(dashboardReducer(initial, { type: 'swap', mealId: meal.id, dishId: 'trung-chien' }), initial);
});
test('Lập lại thực đơn giữ bữa đã ăn và không tự áp dụng', () => {
  const initial = createDashboardState(mockProfiles);
  const original = structuredClone(initial);
  const proposal = replanProposal(initial.profiles.minh, viewDates('2026-12-01', 'sevenDays'));
  assert.deepEqual(initial, original);
  assert.ok(proposal.changes.every((item) => item.mealId !== '2026-12-01:breakfast'));
  assert.ok(proposal.saving > 0);
  const applied = dashboardReducer(initial, { type: 'replan', overrides: proposal.overrides });
  assert.deepEqual(applied.profiles.minh.snapshot, initial.profiles.minh.snapshot);
});
test('Không có món phù hợp phải báo thiếu, không tự bỏ ràng buộc', () => {
  const state = dashboardReducer(createDashboardState(mockProfiles), { type: 'preferences', preferences: { likedIngredients: [], avoidedIngredients: ['Gạo', 'Mì', 'Yến mạch'] } });
  const proposal = replanProposal(state.profiles.minh, ['2026-12-02']);
  assert.ok(proposal.missing.length > 0); assert.equal(proposal.changes.length, 0);
});
test('Mô phỏng giảm 500.000 tăng đúng 500.000, hoãn mua tăng đúng 800.000 cuối kỳ', () => {
  const initial = createDashboardState(mockProfiles);
  const before = scenarioModel(initial.profiles.minh);
  let next = dashboardReducer(initial, { type: 'scenario', changes: { reduction: 500000 } });
  assert.equal(scenarioModel(next.profiles.minh).endBalance - before.endBalance, 500000);
  next = dashboardReducer(next, { type: 'scenario', changes: { delayPurchase: true } });
  assert.equal(scenarioModel(next.profiles.minh).difference, 1300000);
  assert.deepEqual(next.profiles.minh.snapshot, initial.profiles.minh.snapshot);
});
test('Lương trễ chỉ cộng từ đúng ngày nhận, ngoài kỳ không cộng', () => {
  const profile = createDashboardState(mockProfiles).profiles.minh;
  const normal = simulateCashflow(profile.snapshot, { reduction: 0, delayPurchase: false, salaryDelay: 0 });
  const delayed = simulateCashflow(profile.snapshot, { reduction: 0, delayPurchase: false, salaryDelay: 10 });
  assert.equal(normal.endBalance - delayed.endBalance, 12000000); assert.equal(delayed.salaryOutside, true);
  assert.equal(delayed.salaryDate, '2026-12-15');
  assert.ok(delayed.billsBeforeSalary.some((bill) => bill.id === 'rent'));
});
test('Mô phỏng vẫn hiện phần thiếu khi số dư cuối kỳ âm', () => {
  const snapshot = structuredClone(mockProfiles.lan); snapshot.profile.balance = 0;
  const result = simulateCashflow(snapshot, { reduction: 0, delayPurchase: false, salaryDelay: 10 });
  assert.equal(result.status, 'red'); assert.ok(result.shortfall > 0); assert.ok(result.endBalance < 0);
});
test('Kịch bản sai giới hạn hoặc chọn ngày ngoài góc nhìn bị chặn', () => {
  const state = createDashboardState(mockProfiles);
  assert.equal(dashboardReducer(state, { type: 'scenario', changes: { reduction: -1 } }), state);
  assert.equal(dashboardReducer(state, { type: 'scenario', changes: { salaryDelay: 1.5 } }), state);
  assert.equal(dashboardReducer(state, { type: 'date', date: '2027-01-01' }), state);
});
