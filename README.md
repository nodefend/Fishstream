# Fishstream

Fishstream cho người dùng thấy hậu quả của một khoản chi trước khi chi, và tìm lộ trình đạt mục tiêu tiết kiệm.

Hiện có, chạy với dữ liệu minh họa:

- **Thử khoản chi:** xem kế hoạch, thử giá, so sánh, chốt hoặc hủy. Đặt tên (để trống thì dùng tên tự động), sửa hoặc xóa khoản đã chốt. Xóa phải xác nhận, xóa xong có nút Hoàn tác.
- **Ghi nhận thanh toán:** ghi sổ số tiền bạn đã trả cho một khoản mua đã chốt, trả hết hoặc từng phần. Số dư giảm đúng số đã trả, mỗi lần là một giao dịch ở trang Lịch sử. App không chuyển tiền.
- **Khoản quá hạn:** khoản chưa trả mang nhãn “Quá hạn, chưa trả tiền”. Phần còn phải trả vẫn được tính trong tổng phải trả.
- **Mục tiêu:** tạo mục tiêu, so sánh các lộ trình, xem trước, chốt.
- **So sánh khi gửi tiết kiệm:** xem một lộ trình khi không tính lãi, lãi đơn và lãi kép, theo lãi suất giả định tự nhập. Chỉ để xem, không lưu.
- **Thiết lập:** số dư khai báo và quỹ dự phòng muốn giữ.

Chốt chỉ lưu kế hoạch dự kiến: không trừ số dư, không ghi giao dịch, không tăng số đã dành. App không gọi API bên ngoài.

## Chạy

Cần Python 3 và Edge hoặc Chrome, không cần cài thư viện. Chạy ở thư mục gốc của kho:

```powershell
python tools/serve.py
```

- App: http://127.0.0.1:8000/
- Trang test: http://127.0.0.1:8000/tests/

Đổi cổng: `python tools/serve.py 8080`. Không mở `index.html` trực tiếp bằng `file://`, vì ES module không chạy ở đó.

## Kiểm thử

```powershell
python tools/run_tests.py
```

Lệnh này tự mở trình duyệt Chromium tương thích ở chế độ ẩn để chạy bộ test. Mã thoát: 0 là đạt hết, 1 là có test sai, 2 là không chạy được.

## Dữ liệu

Kế hoạch đã chốt nằm trong `localStorage` của trình duyệt, không mã hóa. Bản lưu phiên bản 1, 2 và 3 mở được; lần lưu tiếp theo chuyển sang `schemaVersion: 4`. Muốn về hồ sơ mẫu, xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

## Thư mục

| Thư mục | Vai trò |
|---|---|
| `src/core` | Bộ tính VND nguyên: ngân sách và lộ trình |
| `src/simulation` | Bản nháp thử giá và mục tiêu |
| `src/data` | Hồ sơ demo và ví dụ mua xe |
| `src/app` | Store: trạng thái và thao tác |
| `src/storage` | Lưu và kiểm tra dữ liệu |
| `src/explain` | Mẫu câu theo kết quả bộ tính |
| `src/ui` | Màn hình |
| `tests`, `tools` | Kiểm thử, máy chủ cục bộ |
| `docs` | Đặc tả, thiết kế, bàn giao |
