/**
 * Định lượng mẫu cho một khẩu phần của các món tự nấu, theo mã món. Số liệu ước tính cho bản demo,
 * không phải công thức nấu ăn đã kiểm chứng. Tên nguyên liệu trùng danh sách ingredients của món.
 * Món tự nấu không có ở đây là món chưa có định lượng (ví dụ cháo gói, mì gói, hủ tiếu gói).
 * @returns {Record<string, [name: string, amount: number, unit: string][]>}
 */
export function createSamplePortions() {
  return {
    'chao-trung': [['gạo', 50, 'g'], ['trứng', 1, 'quả']],
    'mi-trung': [['mì', 80, 'g'], ['trứng', 1, 'quả']],
    'yen-mach-chuoi': [['yến mạch', 40, 'g'], ['sữa', 150, 'ml'], ['chuối', 1, 'quả']],
    'khoai-lang': [['khoai lang', 200, 'g'], ['sữa', 200, 'ml']],
    'com-chien': [['gạo', 100, 'g'], ['trứng', 1, 'quả']],

    'trung-chien': [['gạo', 100, 'g'], ['trứng', 2, 'quả'], ['rau', 150, 'g']],
    'dau-sot-ca': [['gạo', 100, 'g'], ['đậu hũ', 150, 'g'], ['cà chua', 100, 'g']],
    'thit-kho-trung': [['gạo', 100, 'g'], ['thịt heo', 80, 'g'], ['trứng', 1, 'quả']],
    'ca-kho': [['gạo', 100, 'g'], ['cá', 150, 'g']],
    'ga-kho-gung': [['gạo', 100, 'g'], ['thịt gà', 120, 'g'], ['gừng', 10, 'g']],
    'thit-bam-xao': [['gạo', 100, 'g'], ['thịt heo', 80, 'g'], ['đậu que', 100, 'g']],
    'rau-xao-nam': [['gạo', 100, 'g'], ['rau', 150, 'g'], ['nấm', 80, 'g']],
    'canh-chua-ca': [['gạo', 100, 'g'], ['cá', 120, 'g'], ['cà chua', 80, 'g']],
    'tom-rim': [['gạo', 100, 'g'], ['tôm', 120, 'g']],
    'bo-xao': [['gạo', 100, 'g'], ['thịt bò', 100, 'g'], ['rau', 100, 'g']],
    'ga-luoc': [['gạo', 100, 'g'], ['thịt gà', 150, 'g']],
    'kho-qua-trung': [['gạo', 100, 'g'], ['khổ qua', 150, 'g'], ['trứng', 1, 'quả']],
    'ca-chien': [['gạo', 100, 'g'], ['cá', 150, 'g']],

    'banh-mi-sua': [['bánh mì', 1, 'ổ'], ['sữa', 30, 'ml']],
    'bap-luoc': [['bắp', 1, 'trái']],
    'khoai-lang-luoc': [['khoai lang', 200, 'g']],
  };
}
