# Fishstream

Fishstream cho người dùng thấy hậu quả của một khoản chi trước khi chi, và tìm lộ trình đạt mục tiêu tiết kiệm.

Hiện có, chạy với dữ liệu minh họa:

- **Thử khoản chi:** xem kế hoạch, thử giá, so sánh, chốt hoặc hủy. Đặt tên (để trống thì dùng tên tự động), sửa hoặc xóa khoản đã chốt. Xóa phải xác nhận, xóa xong có nút Hoàn tác.
- **Ghi nhận thanh toán:** ghi sổ số tiền bạn đã trả cho một khoản mua đã chốt, cho tiền trọ hoặc tiền ăn, trả hết hoặc từng phần. Số dư và phần còn phải trả đổi trong cùng một lần lưu, mỗi lần là một giao dịch ở trang Lịch sử. Thanh toán tiền ăn mang danh mục Ăn uống nên cùng giao dịch đó được Thực đơn và Thử ngân sách 7 ngày đọc. App không chuyển tiền.
- **Sổ giao dịch và Lịch sử:** ghi khoản thu (cộng số dư) hoặc khoản chi phát sinh có danh mục Ăn uống, Nhà ở, Đi lại, Học tập, Khác (trừ số dư). Sửa hoặc đảo một giao dịch đã ghi qua bước xem lại rồi xác nhận. Giao dịch gốc được giữ làm dấu vết; số dư, phần đã trả, trạng thái khoản dự kiến và tổng chi theo kỳ được tính lại trong cùng một lần lưu. Giao dịch gắn với bữa ăn phải giữ danh mục Ăn uống và ngày trong kỳ thực đơn; đảo thì bữa về chưa thực hiện.
- **Chi ăn uống và Thực đơn:** từ Lịch sử, ghi tên, ngày và số tiền đã chi. Thực đơn lấy số đã chi trong kỳ từ sổ giao dịch, giữ nguyên bữa đã ăn và cho xem trước đề xuất xếp lại trước khi áp dụng.
- **Khoản quá hạn:** khoản chưa trả mang nhãn “Quá hạn, chưa trả tiền”. Phần còn phải trả vẫn được tính trong tổng phải trả.
- **Mục tiêu:** tạo mục tiêu, so sánh các lộ trình, xem trước, chốt.
- **Tiết kiệm thực tế:** ở trang Mục tiêu, ghi nhận số tiền bạn đã để riêng cho mục tiêu (xem trước rồi xác nhận). Trang hiện tổng đã dành, số còn thiếu và tháng dự kiến đủ tiền. Tháng đã ghi nhận dùng số thực góp; các tháng khác dùng mức dành của phương án, trừ khoản mua thêm trong tháng đó. Tiền đã để riêng nằm ngoài số dư nên số dư không đổi; app không chuyển tiền. Khi thử lộ trình khác, mỗi phương án được so sánh từ số đã dành thực tế và ngày bắt đầu hiện tại. Chốt lại lộ trình hay thử khoản chi không tự thêm tiền đã dành. Sửa số tiền hoặc xóa một lần ghi phải xác nhận; tiến độ và mốc được tính lại, số dư không đổi.
- **So sánh khi gửi tiết kiệm:** xem một lộ trình khi không tính lãi, lãi đơn và lãi kép, theo lãi suất giả định tự nhập. Chỉ để xem, không lưu.
- **Thiết lập:** số dư khai báo và quỹ dự phòng muốn giữ.

Chốt chỉ lưu kế hoạch dự kiến: không trừ số dư, không ghi giao dịch, không tăng số đã dành. Ở chế độ khách (mặc định), app không gọi API bên ngoài.

**Tài khoản và đồng bộ cloud (Chặng 7, tùy chọn):** khi có `src/config/supabase-config.js` (chép từ `supabase-config.example.js`, đã gitignore), header có nút Đăng nhập / Đăng ký, nút điền nhanh hai tài khoản dùng thử Minh và Lan, huy hiệu trạng thái đồng bộ và nút Đăng xuất. Kế hoạch được lưu theo từng tài khoản trên Supabase; hai tab hoặc thiết bị cùng sửa thì tab ghi sau được cảnh báo xung đột, không ghi đè. Không có tệp cấu hình thì app chạy chế độ khách với `localStorage` như cũ. Cài đặt: [docs/supabase-setup.md](docs/supabase-setup.md).

## Trợ lý Chatbox hỗ trợ

Bấm **Hỏi Fishstream** ở góc dưới phải để hỏi mức chi mỗi ngày, xem cách tính, thử một khoản mua, xem khoản chưa trả hoặc tìm hiểu mục tiêu và lãi tiết kiệm. Các câu hỏi gợi ý cập nhật theo kế hoạch hiện tại. Có thể nhập số tiền tự nhiên như `800k` hoặc `1,2 tr`; trợ lý trả lời bằng VND đầy đủ như `800.000 đ`, `1.200.000 đ`.

Với câu như "Nếu mua iPhone 15 giá 12 triệu thì sao?", trợ lý đọc tên món và giá rồi mở bảng thử đã điền sẵn. Số đứng sát tên (như "15" trong "iPhone 15") không bị đọc thành giá. Câu có hai mức giá thì trợ lý hỏi bạn muốn thử mức nào; câu thiếu giá thì hỏi giá. Ý định của câu được nhận diện bằng một bộ phân loại Naive Bayes nhỏ chạy ngay trong trình duyệt (`src/assistant/intent.js`), kèm từ khóa; không cần khóa API, không gọi mạng. Câu nhờ làm thay (chuyển tiền, đặt hàng) hoặc phủ định ("đừng mua") chỉ nhận hướng dẫn, không mở thao tác nào. Mô hình học từ 44 câu mẫu và chưa được đo độ chính xác trên câu thật.

Trợ lý đọc trực tiếp kết quả từ các bộ tính trong `src/core` và `src/simulation` qua trạng thái kế hoạch. Hỏi thử chỉ tạo bản nháp tạm trong bộ nhớ, không sửa kế hoạch, không tự trừ tiền và không gọi API ngoài. Thẻ hành động mở bảng thử với giá điền sẵn hoặc đưa tới trang liên quan; bạn tiếp tục chốt hay hủy theo luồng hiện có.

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
```

Lệnh này tự mở trình duyệt Chromium tương thích ở chế độ ẩn để chạy bộ test. Mã thoát: 0 là đạt hết, 1 là có test sai, 2 là không chạy được.

## Dữ liệu

Kế hoạch đã chốt nằm trong `localStorage` của trình duyệt, không mã hóa. Ứng dụng đọc bản lưu phiên bản 1–7. Bản lưu có chi ăn uống hoặc thực đơn dùng phiên bản 5; bản lưu có tiền đã dành được ghi nhận cho mục tiêu dùng phiên bản 6; bản lưu có khoản thu, giao dịch đã sửa hoặc đảo, danh mục ngoài Ăn uống hoặc thanh toán tiền trọ, tiền ăn dùng phiên bản 7. Muốn về hồ sơ mẫu, xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

## Thư mục

| Thư mục | Vai trò |
|---|---|
| `src/core` | Bộ tính VND nguyên: ngân sách và lộ trình |
| `src/simulation` | Bản nháp thử giá và mục tiêu |
| `src/data` | Hồ sơ demo và ví dụ mua xe |
| `src/app` | Store: trạng thái và thao tác |
| `src/storage` | Lưu và kiểm tra dữ liệu |
| `src/explain` | Mẫu câu và trợ lý hội thoại theo kết quả bộ tính |
| `src/ui` | Màn hình |
| `tests`, `tools` | Kiểm thử, máy chủ cục bộ |
| `docs` | Đặc tả, thiết kế, bàn giao |

## Dashboard React (prototype độc lập)

Thư mục [`dashboard/`](dashboard/) chứa giao diện thử nghiệm React + TypeScript của nhánh `feature/user-dashboard-design`. Bản demo chính vẫn chạy từ thư mục gốc bằng `python tools/serve.py`. Dashboard dùng dữ liệu mẫu riêng, chưa kết nối store/sổ giao dịch/Supabase thật; không dùng nó thay cho bản demo chính. Xem [hướng dẫn Dashboard](dashboard/README.md).

```sh
cd dashboard
npm ci
npm run dev
```

## Ghi chú hợp nhất nhánh

- Giữ nguyên mã ứng dụng chính và bộ kiểm thử ở mốc `4ef558da0a1a0881b3b8ec366f841cc21cd97562` (PR #1).
- `docs/phase-2-roadmap` và `feature/trial7-meal-replan`: nội dung lộ trình Phase 2 và biên bản nghiệm thu đã có trong tài liệu main; giữ bản cập nhật mới hơn, không ghi đè tài liệu.
- `feature/spending-simulation`: giữ lịch sử commit; trợ lý OpenAI cũ không được đưa vào mã chạy vì đã được thay thế bởi trợ lý cục bộ theo đặc tả bản demo. Không yêu cầu khóa API LLM.
- `feature/user-dashboard-design`: giữ toàn bộ cây thư mục `dashboard/` riêng biệt; không thay thế giao diện chính.
- Chưa chạy lại bộ kiểm thử sau hợp nhất; kết quả trong `docs/handoff.md` thuộc các mốc đã ghi ở đó.
