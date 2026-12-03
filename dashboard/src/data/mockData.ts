import type { DashboardRepository, DashboardSnapshot, Dish, MealSlot, ProfileId } from '../types';

// Values adapted from demo-profiles.js, sample-dishes.js and sample-portions.js
// on feature/budget-balance-suggestions@2fe6434. Extra display records are mock-only.
export const DEMO_TODAY = '2026-12-01';
const main: MealSlot[] = ['lunch', 'dinner'];
export const dishCatalog: Dish[] = [
  { id: 'chao-trung', name: 'Cháo trứng', price: 10000, slots: ['breakfast'], ingredients: [{ name: 'Gạo', quantity: 50, unit: 'g' }, { name: 'Trứng', quantity: 1, unit: 'quả' }], tags: ['Tự nấu', 'Tiết kiệm'], artwork: 'porridge' },
  { id: 'yen-mach-chuoi', name: 'Yến mạch chuối', price: 15000, slots: ['breakfast'], ingredients: [{ name: 'Yến mạch', quantity: 40, unit: 'g' }, { name: 'Sữa', quantity: 150, unit: 'ml' }, { name: 'Chuối', quantity: 1, unit: 'quả' }], tags: ['Tự nấu', 'Nhanh gọn'], artwork: 'oats' },
  { id: 'mi-trung', name: 'Mì trứng', price: 13000, slots: ['breakfast'], ingredients: [{ name: 'Mì', quantity: 80, unit: 'g' }, { name: 'Trứng', quantity: 1, unit: 'quả' }], tags: ['Tự nấu', 'Nhanh gọn'], artwork: 'porridge' },
  { id: 'dau-sot-ca', name: 'Cơm đậu hũ sốt cà', price: 22000, slots: main, ingredients: [{ name: 'Gạo', quantity: 100, unit: 'g' }, { name: 'Đậu hũ', quantity: 150, unit: 'g' }, { name: 'Cà chua', quantity: 100, unit: 'g' }], tags: ['Tự nấu', 'Tiết kiệm'], artwork: 'tofu' },
  { id: 'trung-chien', name: 'Cơm trứng chiên, rau luộc', price: 20000, slots: main, ingredients: [{ name: 'Gạo', quantity: 100, unit: 'g' }, { name: 'Trứng', quantity: 2, unit: 'quả' }, { name: 'Rau', quantity: 150, unit: 'g' }], tags: ['Tự nấu', 'Tiết kiệm'], artwork: 'egg' },
  { id: 'rau-xao-nam', name: 'Cơm rau xào nấm', price: 24000, slots: main, ingredients: [{ name: 'Gạo', quantity: 100, unit: 'g' }, { name: 'Rau', quantity: 150, unit: 'g' }, { name: 'Nấm', quantity: 80, unit: 'g' }], tags: ['Tự nấu', 'Nhiều rau'], artwork: 'vegetables' },
  { id: 'ga-kho-gung', name: 'Cơm gà kho gừng', price: 34000, slots: main, ingredients: [{ name: 'Gạo', quantity: 100, unit: 'g' }, { name: 'Thịt gà', quantity: 120, unit: 'g' }, { name: 'Gừng', quantity: 10, unit: 'g' }], tags: ['Tự nấu'], artwork: 'rice' },
  { id: 'ca-kho', name: 'Cơm cá kho', price: 36000, slots: main, ingredients: [{ name: 'Gạo', quantity: 100, unit: 'g' }, { name: 'Cá', quantity: 150, unit: 'g' }], tags: ['Tự nấu'], artwork: 'rice' },
];
const slots: MealSlot[] = ['breakfast', 'lunch', 'dinner'];
const menuDays = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
const meals = menuDays.flatMap((date, day) => slots.map((slot, index) => ({
  id: `${date}:${slot}`, date, slot,
  dishId: slot === 'breakfast' ? ['yen-mach-chuoi', 'chao-trung', 'mi-trung'][day % 3]
    : slot === 'lunch' ? ['trung-chien', 'dau-sot-ca', 'rau-xao-nam'][day % 3]
      : ['rau-xao-nam', 'trung-chien', 'ga-kho-gung'][day % 3],
  completed: date < DEMO_TODAY || (date === DEMO_TODAY && index === 0),
})));

function createMockSnapshot(profileId: ProfileId): DashboardSnapshot {
  const minh = profileId === 'minh';
  const drink = minh ? 32000 : 40000;
  return {
    profile: { id: profileId, name: minh ? 'Minh' : 'Lan', caption: minh ? 'Người mới đi làm' : 'Sinh viên ở trọ', avatar: minh ? 'M' : 'L', balance: minh ? 10800000 : 4500000 },
    today: DEMO_TODAY, reserve: 300000, spendingLimit: minh ? 4000000 : 2500000,
    remainingEssentials: minh ? 7660000 : 3290000,
    goal: { name: minh ? 'Chiếc xe đầu tiên' : 'Laptop cho việc học', target: minh ? 30000000 : 18000000, saved: minh ? 6000000 : 4500000, monthlySaving: minh ? 3000000 : 1500000 },
    catalog: structuredClone(dishCatalog), meals: structuredClone(meals), preferences: { likedIngredients: ['Đậu hũ', 'Trứng'], avoidedIngredients: [] },
    transactions: [
      { id: 'lunch', name: 'Bữa trưa tự nấu', amount: 22000, date: DEMO_TODAY, time: '12:15', category: 'food' },
      { id: 'coffee', name: minh ? 'Cà phê góc phố' : 'Trà sữa ô long', amount: drink, date: DEMO_TODAY, time: '09:10', category: 'drink' },
      { id: 'market', name: 'Đi chợ đầu tuần', amount: minh ? 445000 : 205000, date: DEMO_TODAY, time: '08:30', category: 'food' },
      { id: 'bus', name: 'Di chuyển', amount: 15000, date: DEMO_TODAY, time: '07:45', category: 'transport' },
      { id: 'shopping', name: 'Mua sắm cá nhân', amount: minh ? 1310000 : 300000, date: DEMO_TODAY, time: '07:00', category: 'shopping' },
      { id: 'breakfast', name: 'Chuẩn bị bữa sáng', amount: 16000, date: DEMO_TODAY, time: '06:30', category: 'food' },
      { id: 'previous-market', name: 'Chợ cuối tuần', amount: 205000, date: '2026-11-30', time: '17:30', category: 'food' },
    ],
    recurring: [
      { id: 'rent', name: minh ? 'Tiền nhà' : 'Phòng, điện nước', amount: minh ? 4200000 : 2000000, dueDate: '2026-12-05', category: 'home', cadence: 'Hằng tháng', optional: false, evidence: [{ date: '2026-11-05', name: 'Tiền nhà tháng 11', amount: minh ? 4200000 : 2000000 }, { date: '2026-10-05', name: 'Tiền nhà tháng 10', amount: minh ? 4200000 : 2000000 }] },
      { id: 'internet', name: minh ? 'Internet' : 'Gói 4G', amount: minh ? 260000 : 90000, dueDate: '2026-12-12', category: 'internet', cadence: 'Hằng tháng', optional: false, evidence: [{ date: '2026-11-12', name: 'Gói tháng 11', amount: minh ? 260000 : 90000 }, { date: '2026-10-12', name: 'Gói tháng 10', amount: minh ? 260000 : 90000 }] },
      ...['2026-12-04', '2026-12-06'].map((dueDate, index) => ({ id: `drink-${index}`, name: minh ? 'Cà phê góc phố' : 'Trà sữa ô long', amount: drink, dueDate, category: 'drink' as const, cadence: 'Có thể lặp lại', optional: true, evidence: [{ date: '2026-11-29', name: minh ? 'Cà phê góc phố' : 'Trà sữa ô long', amount: drink }, { date: '2026-11-26', name: minh ? 'Cà phê sáng' : 'Trà sữa', amount: drink }, { date: '2026-11-23', name: minh ? 'Cà phê sáng' : 'Trà sữa', amount: drink }] })),
    ],
    cashflow: [
      { id: 'flexible', name: 'Chi tiêu linh hoạt', amount: 900000, date: '2026-12-02', kind: 'flexible' },
      { id: 'groceries', name: 'Thực phẩm', amount: 600000, date: '2026-12-03', kind: 'essential' },
      { id: 'purchase', name: 'Khoản mua đang cân nhắc', amount: 800000, date: '2026-12-04', kind: 'purchase' },
      { id: 'rent', name: minh ? 'Tiền nhà' : 'Tiền phòng', amount: minh ? 4200000 : 2000000, date: '2026-12-05', kind: 'essential' },
      { id: 'salary', name: 'Thu nhập dự kiến', amount: minh ? 12000000 : 5000000, date: '2026-12-05', kind: 'income' },
    ],
  };
}
export const mockProfiles: Record<ProfileId, DashboardSnapshot> = { minh: createMockSnapshot('minh'), lan: createMockSnapshot('lan') };
export const mockDashboardRepository: DashboardRepository = {
  async loadProfiles() { return structuredClone(mockProfiles); },
};
