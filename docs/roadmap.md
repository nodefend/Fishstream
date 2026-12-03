# Lộ trình: quyết định cho các chặng sau

## Chặng 3 · Giao dịch và tiến độ

- **Khoản quá hạn chưa trả vẫn tính phần còn phải trả trong dự kiến** (nhóm đã chốt, trước đây là giả định G7).
  - Phần còn phải trả = số dự kiến trừ tổng giao dịch đã đối chiếu với khoản đó, không nhỏ hơn 0.
  - Khoản đã trả đủ hoặc đã bỏ không được tính.
  - G7 đã hỗ trợ khoản quá hạn trong luồng trả đủ. Tổng quan hiện nhãn "Quá hạn, chưa trả tiền".
  - Trả một phần đã làm: phần còn phải trả tính từ tổng các giao dịch liên kết, cả với khoản quá hạn.
