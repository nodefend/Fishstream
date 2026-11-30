# Fishstream

Fishstream cho người dùng thấy hậu quả của một khoản chi trước khi chi.

Hiện có Chặng 1, chạy với dữ liệu minh họa: xem kế hoạch, thử giá, so sánh, chốt hoặc hủy, sửa khoản đã chốt. Chốt chỉ lưu vào kế hoạch dự kiến, không trừ số dư. App không gọi API bên ngoài.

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

Lệnh này tự mở Edge hoặc Chrome ẩn. Mã thoát: 0 là đạt hết, 1 là có test sai, 2 là không chạy được.

## Dữ liệu

Kế hoạch đã chốt nằm trong `localStorage` của trình duyệt, không mã hóa. Muốn về hồ sơ mẫu, xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

## Thư mục

| Thư mục | Vai trò |
|---|---|
| `src/core` | Bộ tính VND nguyên |
| `src/simulation` | Bản nháp thử giá |
| `src/app` | Store: trạng thái và thao tác |
| `src/storage` | Lưu và kiểm tra dữ liệu |
| `src/explain` | Mẫu câu theo kết quả bộ tính |
| `src/ui` | Màn hình |
| `tests`, `tools` | Kiểm thử, máy chủ cục bộ |
| `docs` | Đặc tả, thiết kế, bàn giao |
