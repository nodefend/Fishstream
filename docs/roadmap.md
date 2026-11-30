# Lộ trình: quyết định cho các chặng sau

## Chặng 3 · Giao dịch và tiến độ

- **Khoản quá hạn chưa trả vẫn tính phần còn phải trả trong dự kiến** (nhóm đã chốt, trước đây là giả định G7).
  - Phần còn phải trả = số dự kiến trừ tổng giao dịch đã đối chiếu với khoản đó, không nhỏ hơn 0.
  - Khoản đã trả đủ hoặc đã bỏ không được tính.
  - Chặng 1 chưa xử lý: `src/core/budget.js` báo lỗi khi gặp khoản quá hạn, và `tests/budget.test.js`
    đang kiểm tra lỗi đó. Đổi cả hai khi làm Chặng 3.
