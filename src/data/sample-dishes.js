/** @import { Dish } from '../core/types.js' */

const BREAKFAST = ['breakfast'];
const MAIN = ['lunch', 'dinner'];
const ANY_MEAL = ['breakfast', 'lunch', 'dinner'];

/**
 * Danh mục món minh họa. Giá là ước tính cho một khẩu phần, không phải giá khảo sát.
 * @returns {Dish[]}
 */
export function createSampleDishes() {
  return [
    { id: 'xoi-dau', name: 'Xôi đậu', slots: BREAKFAST, price: 12_000, ingredients: ['nếp', 'đậu xanh'], source: 'out' },
    { id: 'banh-mi-trung', name: 'Bánh mì trứng', slots: BREAKFAST, price: 20_000, ingredients: ['bánh mì', 'trứng'], source: 'out' },
    { id: 'banh-mi-thit', name: 'Bánh mì thịt', slots: BREAKFAST, price: 22_000, ingredients: ['bánh mì', 'thịt heo'], source: 'out' },
    { id: 'chao-trung', name: 'Cháo trứng', slots: BREAKFAST, price: 10_000, ingredients: ['gạo', 'trứng'], source: 'home' },
    { id: 'mi-trung', name: 'Mì trứng', slots: BREAKFAST, price: 13_000, ingredients: ['mì', 'trứng'], source: 'home' },
    { id: 'yen-mach-chuoi', name: 'Yến mạch chuối', slots: BREAKFAST, price: 15_000, ingredients: ['yến mạch', 'sữa', 'chuối'], source: 'home' },
    { id: 'banh-cuon', name: 'Bánh cuốn', slots: BREAKFAST, price: 25_000, ingredients: ['bột gạo', 'thịt heo'], source: 'out' },
    { id: 'bun-rieu', name: 'Bún riêu', slots: BREAKFAST, price: 30_000, ingredients: ['bún', 'cua', 'đậu hũ'], source: 'out' },
    { id: 'khoai-lang', name: 'Khoai lang và sữa', slots: BREAKFAST, price: 14_000, ingredients: ['khoai lang', 'sữa'], source: 'home' },
    { id: 'com-chien', name: 'Cơm chiên trứng', slots: BREAKFAST, price: 16_000, ingredients: ['gạo', 'trứng'], source: 'home' },

    { id: 'trung-chien', name: 'Cơm trứng chiên, rau luộc', slots: MAIN, price: 20_000, ingredients: ['gạo', 'trứng', 'rau'], source: 'home' },
    { id: 'dau-sot-ca', name: 'Cơm đậu hũ sốt cà', slots: MAIN, price: 22_000, ingredients: ['gạo', 'đậu hũ', 'cà chua'], source: 'home' },
    { id: 'thit-kho-trung', name: 'Cơm thịt kho trứng', slots: MAIN, price: 35_000, ingredients: ['gạo', 'thịt heo', 'trứng'], source: 'home' },
    { id: 'ca-kho', name: 'Cơm cá kho', slots: MAIN, price: 36_000, ingredients: ['gạo', 'cá'], source: 'home' },
    { id: 'ga-kho-gung', name: 'Cơm gà kho gừng', slots: MAIN, price: 34_000, ingredients: ['gạo', 'thịt gà', 'gừng'], source: 'home' },
    { id: 'thit-bam-xao', name: 'Cơm thịt băm xào đậu que', slots: MAIN, price: 32_000, ingredients: ['gạo', 'thịt heo', 'đậu que'], source: 'home' },
    { id: 'rau-xao-nam', name: 'Cơm rau xào nấm', slots: MAIN, price: 24_000, ingredients: ['gạo', 'rau', 'nấm'], source: 'home' },
    { id: 'canh-chua-ca', name: 'Cơm canh chua cá', slots: MAIN, price: 40_000, ingredients: ['gạo', 'cá', 'cà chua'], source: 'home' },
    { id: 'tom-rim', name: 'Cơm tôm rim', slots: MAIN, price: 45_000, ingredients: ['gạo', 'tôm'], source: 'home' },
    { id: 'bo-xao', name: 'Cơm bò xào rau', slots: MAIN, price: 50_000, ingredients: ['gạo', 'thịt bò', 'rau'], source: 'home' },
    { id: 'ga-luoc', name: 'Cơm gà luộc', slots: MAIN, price: 38_000, ingredients: ['gạo', 'thịt gà'], source: 'home' },
    { id: 'kho-qua-trung', name: 'Cơm khổ qua xào trứng', slots: MAIN, price: 26_000, ingredients: ['gạo', 'khổ qua', 'trứng'], source: 'home' },
    { id: 'ca-chien', name: 'Cơm cá chiên', slots: MAIN, price: 33_000, ingredients: ['gạo', 'cá'], source: 'home' },
    { id: 'com-tam', name: 'Cơm tấm', slots: MAIN, price: 40_000, ingredients: ['gạo', 'thịt heo'], source: 'out' },
    { id: 'com-ga', name: 'Cơm gà', slots: MAIN, price: 42_000, ingredients: ['gạo', 'thịt gà'], source: 'out' },
    { id: 'bun-thit', name: 'Bún thịt nướng', slots: MAIN, price: 40_000, ingredients: ['bún', 'thịt heo', 'đậu phộng'], source: 'out' },
    { id: 'pho-bo', name: 'Phở bò', slots: MAIN, price: 50_000, ingredients: ['bánh phở', 'thịt bò'], source: 'out' },
    { id: 'bun-dau', name: 'Bún đậu', slots: MAIN, price: 35_000, ingredients: ['bún', 'đậu hũ'], source: 'out' },
    { id: 'mi-xao', name: 'Mì xào rau', slots: MAIN, price: 30_000, ingredients: ['mì', 'rau'], source: 'out' },
    { id: 'com-chay', name: 'Cơm chay', slots: MAIN, price: 28_000, ingredients: ['gạo', 'đậu hũ', 'rau'], source: 'out' },
  ];
}

/** Món minh họa cho ngân sách thấp. Giá mỗi món là giá mẫu cho một khẩu phần. @returns {Dish[]} */
export function createAffordableDishes() {
  return [
    { id: 'chao-goi', name: 'Cháo gói', slots: ANY_MEAL, price: 3_000, ingredients: ['gạo'], source: 'home' },
    { id: 'mi-goi', name: 'Mì gói', slots: ANY_MEAL, price: 4_000, ingredients: ['mì'], source: 'home' },
    { id: 'pho-binh-dan', name: 'Phở bình dân', slots: ANY_MEAL, price: 8_000, ingredients: ['bánh phở'], source: 'out' },
    { id: 'bot-chien', name: 'Bột chiên', slots: MAIN, price: 5_000, ingredients: ['bột gạo', 'trứng'], source: 'out' },
    { id: 'hu-tieu-goi', name: 'Hủ tiếu gói', slots: ANY_MEAL, price: 9_000, ingredients: ['hủ tiếu'], source: 'home' },
    {
      id: 'banh-mi-sua', name: 'Bánh mì chấm sữa', slots: BREAKFAST,
      price: 6_000, ingredients: ['bánh mì', 'sữa'], source: 'home',
    },
    {
      id: 'suat-chay-binh-dan', name: 'Suất chay bình dân (đậu hũ và rau)', slots: MAIN,
      price: 9_000, ingredients: ['đậu hũ', 'rau'], source: 'out',
    },
    { id: 'banh-ran', name: 'Bánh rán', slots: BREAKFAST, price: 4_000, ingredients: ['bột gạo'], source: 'out' },
    { id: 'goi-cuon', name: 'Gỏi cuốn rau', slots: MAIN, price: 5_000, ingredients: ['bánh tráng', 'rau'], source: 'out' },
    { id: 'banh-beo', name: 'Bánh bèo', slots: ANY_MEAL, price: 10_000, ingredients: ['bột gạo'], source: 'out' },
    { id: 'bap-luoc', name: 'Bắp luộc', slots: BREAKFAST, price: 5_000, ingredients: ['bắp'], source: 'home' },
    { id: 'khoai-lang-luoc', name: 'Khoai lang luộc', slots: BREAKFAST, price: 6_000, ingredients: ['khoai lang'], source: 'home' },
  ];
}
