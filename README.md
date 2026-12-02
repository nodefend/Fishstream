# Fishstream

Fishstream cho người dùng thấy hậu quả của một khoản chi trước khi chi, và tìm lộ trình đạt mục tiêu tiết kiệm.

Hiện có, chạy với dữ liệu minh họa:

- **Thử khoản chi:** xem kế hoạch, thử giá, so sánh, chốt hoặc hủy. Đặt tên (để trống thì dùng tên tự động), sửa hoặc xóa khoản đã chốt. Xóa phải xác nhận, xóa xong có nút Hoàn tác.
- **Ghi nhận đã thanh toán:** ghi sổ một khoản mua đã chốt sau khi bạn trả đủ. Số dư giảm đúng một lần, giao dịch hiện ở trang Lịch sử. App không chuyển tiền.
- **Mục tiêu:** tạo mục tiêu, so sánh các lộ trình, xem trước, chốt.
- **So sánh khi gửi tiết kiệm:** xem một lộ trình khi không tính lãi, lãi đơn và lãi kép, theo lãi suất giả định tự nhập. Chỉ để xem, không lưu.
- **Thiết lập:** số dư khai báo và quỹ dự phòng muốn giữ.

Chốt chỉ lưu kế hoạch dự kiến: không trừ số dư, không ghi giao dịch, không tăng số đã dành. Khi bật chế độ AI trong chatbox, backend gọi OpenAI để hiểu yêu cầu; các bộ tính và dữ liệu lưu vẫn do Fishstream quản lý.

## Trợ lý Chatbox hỗ trợ

Bấm **Hỏi Fishstream** ở góc dưới phải để hỏi mức chi mỗi ngày, xem cách tính, thử một khoản mua, xem khoản chưa trả hoặc tìm hiểu mục tiêu và lãi tiết kiệm. Các câu hỏi gợi ý cập nhật theo kế hoạch hiện tại. Có thể nhập số tiền tự nhiên như `800k` hoặc `1,2 tr`; trợ lý trả lời bằng VND đầy đủ như `800.000 đ`, `1.200.000 đ`.

Trợ lý cơ bản đọc trực tiếp kết quả từ các bộ tính trong `src/core` và `src/simulation`, hoạt động ngay cả khi chưa cấu hình AI. Hỏi thử không sửa kế hoạch hay tự trừ tiền. Thẻ hành động mở bảng thử với giá điền sẵn hoặc đưa tới trang liên quan; bạn tiếp tục chốt hay hủy theo luồng hiện có.

### Agent OpenAI thao tác trong ứng dụng

Chạy backend với biến môi trường trong **cùng cửa sổ PowerShell**:

```powershell
$env:OPENAI_API_KEY = 'dien-api-key-cua-ban-tai-day'
$env:OPENAI_MODEL = 'gpt-4.1-mini'
python tools/serve.py 8080
```

Mở http://127.0.0.1:8080/, bấm **Hỏi Fishstream**, rồi chọn **Dùng AI OpenAI**. Mỗi lần gửi ở chế độ này, câu hỏi, tối đa 8 tin nhắn gần nhất và số liệu kế hoạch cần thiết được gửi qua backend đến OpenAI. Hội thoại không được lưu vào localStorage; backend đặt `store: false` trong yêu cầu Responses API. Không đưa API key vào frontend, Git hoặc hội thoại. File `.env.example` chỉ minh họa; máy chủ không tự nạp `.env`. Nếu máy chủ cũ đang chạy, dừng bằng Ctrl+C rồi chạy lại để nhận cấu hình mới.

Ví dụ yêu cầu:

- “Thêm khoản mua tai nghe 800k”: mở bản nháp với tên, giá và kết quả ngân sách; bấm **Chốt** để lưu.
- “Tạo mục tiêu mua laptop 20 triệu trong 10 tháng”: điền biểu mẫu mục tiêu, mặc định số đã dành bằng 0 nếu chưa cung cấp; kiểm tra thu chi minh họa, chọn phương án rồi chốt.
- “Đổi số dư thành 5 triệu, giữ dự phòng 500k”: điền Thiết lập và xem trước; bấm **Lưu thiết lập** để áp dụng.
- “Sửa giá tai nghe thành 600k”: mở bản nháp sửa đúng khoản; bấm **Chốt** để lưu.
- “Xóa khoản tai nghe” hoặc “Tôi đã trả đủ tiền tai nghe, ghi nhận thanh toán”: mở hộp xác nhận cho khoản cụ thể; chỉ ghi dữ liệu khi bạn xác nhận.
- “Mở lịch sử”: chuyển trang ngay.

Agent chỉ chọn một thao tác trong danh sách cho phép. Khoản không xác định rõ phải được hỏi lại. Không có công cụ truy cập website khác, chạy mã hoặc tự lưu kế hoạch. Khi đang có nháp, hoàn thành hoặc hủy nháp trước khi yêu cầu thay đổi khác. Đóng/xóa hội thoại hủy yêu cầu đang chờ; kết quả đến muộn hoặc dựa trên kế hoạch cũ không được thực thi. Khi lỗi API hoặc hết hạn mức, app báo lỗi và giữ nguyên kế hoạch; có thể bỏ chọn AI để dùng trợ lý cơ bản.

Máy chủ hiện phục vụ cục bộ trên `127.0.0.1`; nếu triển khai cho nhiều người dùng cần bổ sung xác thực, giới hạn lượt gọi theo tài khoản và cấu hình HTTPS. Chi phí API dùng tài khoản của chủ máy chủ.

Khi mở, ô nhập được focus; nhấn Escape hoặc **Đóng** để đóng và trở về nút **Hỏi Fishstream**. Bấm **Xóa** để đưa hội thoại về lời chào. Hội thoại chỉ giữ trong lần mở app, không lưu vào `localStorage`. Nội dung được tạo bằng text node qua `el()`, không diễn giải câu hỏi thành HTML.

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
python tools/test_chat_agent.py
```

Lệnh đầu tự mở Edge hoặc Chrome ẩn và chạy 493 test, gồm kiểm tra bộ tính, lưu trữ, chatbox cơ bản và agent. Lệnh thứ hai chạy 9 test backend bằng OpenAI giả lập, không dùng key thật hoặc phát sinh phí API. Các test agent kiểm tra chuẩn bị thao tác, xác nhận trước khi ghi dữ liệu, lỗi mạng, hủy yêu cầu và dữ liệu thay đổi trong lúc chờ. Chưa có kiểm thử gọi mô hình thật nếu chưa cấu hình key. Mã thoát của bộ test trình duyệt: 0 là đạt hết, 1 là có test sai, 2 là không chạy được.

## Dữ liệu

Kế hoạch đã chốt nằm trong `localStorage` của trình duyệt, không mã hóa. Bản lưu phiên bản 1 và 2 mở được; lần lưu tiếp theo chuyển sang cấu trúc mới (`schemaVersion: 3`). Muốn về hồ sơ mẫu, xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

## Thư mục

| Thư mục | Vai trò |
|---|---|
| `src/core` | Bộ tính VND nguyên: ngân sách và lộ trình |
| `src/simulation` | Bản nháp thử giá và mục tiêu |
| `src/data` | Hồ sơ demo và ví dụ mua xe |
| `src/app` | Store: trạng thái và thao tác |
| `src/agent` | Client OpenAI và kiểm tra thao tác chuẩn bị trước khi mở UI |
| `src/storage` | Lưu và kiểm tra dữ liệu |
| `src/explain` | Mẫu câu và trợ lý hội thoại theo kết quả bộ tính |
| `src/ui` | Màn hình |
| `tests`, `tools` | Kiểm thử, máy chủ cục bộ |
| `docs` | Đặc tả, thiết kế, bàn giao |
