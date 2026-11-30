/**
 * Ví dụ mua xe trong đặc tả (Phụ lục A, mục 9). Số liệu minh họa.
 * Số tháng của từng phương án do bộ tính tính ra, không ghi ở đây.
 */
export function createCarGoalTemplate() {
  return {
    name: 'Mua xe',
    target: 30_000_000,
    saved: 6_000_000,
    deadline: 8,
    cashflow: {
      income: 12_000_000,
      essentials: 7_000_000,
      monthlyReserve: 1_000_000,
      optional: [
        { id: 'dining', name: 'Ăn ngoài tùy chọn', amount: 900_000 },
        { id: 'drinks', name: 'Cà phê và đồ uống', amount: 600_000 },
        { id: 'shopping', name: 'Mua sắm tùy chọn', amount: 500_000 },
      ],
      options: [
        { id: 'keep', cuts: [] },
        { id: 'cut-dining', cuts: [{ itemId: 'dining', amount: 400_000 }] },
        {
          id: 'cut-all',
          cuts: [
            { itemId: 'dining', amount: 400_000 },
            { itemId: 'drinks', amount: 300_000 },
            { itemId: 'shopping', amount: 300_000 },
          ],
        },
      ],
    },
  };
}
