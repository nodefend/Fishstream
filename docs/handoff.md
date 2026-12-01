# Bàn giao Fishstream

Đối chiếu ngày 01/12/2026 với bản làm việc trên nền commit `ad520d9`. Nếu code đã đổi sau mốc đó, tin code và test, rồi cập nhật tệp này.

Fishstream cho người dùng thấy hậu quả của một khoản chi **trước khi** chi và tìm lộ trình đạt mục tiêu tiết kiệm. Đặc tả: [product-spec.md](product-spec.md). Giao diện: [ui-reference.md](design/ui-reference.md). Bảng công việc tổng thể (bản khôi phục): [project-plan.md](project-plan.md).

## 1. Mốc bàn giao

> **Đọc trước**
>
> - Commit `ad520d9` (ghi nhận đã thanh toán) **chỉ có ở máy cục bộ, chưa push** lúc đối chiếu. Remote còn ở `35c6f42` (371 test).
> - Bộ test có 427 ca nhưng **chưa ổn định**: cùng một mã, có lượt đạt đủ, có lượt 1–2 test giao diện sai. Xem "Sự cố: test giao diện không ổn định" ở mục 2 trước khi tin một lượt chạy đơn lẻ.

| | |
|---|---|
| Remote | `https://github.com/nodefend/Fishstream.git` |
| Nhánh | `feature/spending-simulation` |
| Commit nền | `ad520d9` "Add payment recording for confirmed purchases", đi trước remote 1 commit; gồm Chặng 1, 2, gửi tiết kiệm, đặt tên, xóa khoản và ghi nhận thanh toán |
| Nhánh trên remote | `35c6f42` (đối chiếu bằng `git ls-remote` ngày 01/12/2026) |
| `main` trên remote | `f6dd076`, chỉ có tài liệu |
| Chưa commit | Chỉ tệp này. Trước khi sửa, `git status --short` không có dòng nào |

**Đang ở:** Chặng 3, xong hạng mục đầu: ghi nhận trả đủ một khoản mua đã chốt (một phần của việc 3.1 và 3.2). Chặng 2, ba phần nhóm yêu cầu ngoài kế hoạch gốc và hạng mục này **chưa có ghi nhận người kiểm tra tay theo danh sách**. Chặng 1 đã được một người tự kiểm đủ 14 bước (mục 5); thành viên khác chưa chạy lại, và trong kho không có ghi nhận nghiệm thu của cả nhóm.

| Phần | Tệp | Trạng thái |
|---|---|---|
| Chặng 1: bộ tính, nháp, store, lưu, giao diện thử giá | `src/core/budget.js`, `src/simulation/draft.js`, `src/ui/` | Đã triển khai; test tự động, thao tác trình duyệt tự động, một người tự kiểm tay trước khi có Chặng 2 |
| Bộ tính lộ trình | `src/core/goal.js` | Đã triển khai; có test tự động |
| Nháp mục tiêu | `src/simulation/goal-draft.js` | Đã triển khai; có test tự động |
| Store: mục tiêu, thiết lập | `src/app/store.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động |
| Bản lưu phiên bản 3, đọc được phiên bản 1 và 2 | `src/storage/localStore.js` | Đã triển khai; phiên bản 1 kiểm bằng bản lưu thật của app Chặng 1, phiên bản 2 bằng bản lưu hạ cấp từ phiên bản 3 |
| Giao diện Mục tiêu và Thiết lập | `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js`, `shell.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| So sánh khi gửi tiết kiệm: không lãi, lãi đơn, lãi kép | `src/core/savings.js`, `src/ui/savings-dialog.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Đặt tên, sửa, xóa khoản muốn mua | `src/core/name.js`, `src/simulation/draft.js`, `src/app/store.js`, `src/ui/simulator.js`, `overview.js`, `item-confirm.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Ghi nhận đã thanh toán (trả đủ), Lịch sử | `src/core/ledger.js`, `src/app/store.js`, `src/ui/item-confirm.js`, `history.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Trả một phần, sửa/đảo giao dịch, ghi khoản phát sinh, thu nhập, góp tiết kiệm, G7, thực đơn, kho, nhóm, ML | – | **Chưa làm** |

### Tiến độ Chặng 3

**Đã triển khai: "Ghi nhận đã thanh toán"** cho khoản mua đã chốt, chưa trả, theo luồng trả đủ. Đây là thao tác ghi sổ; app không chuyển tiền.

1. Ở "Khoản sắp chi", bấm **Ghi nhận đã thanh toán**. Hộp xác nhận hiện tên và số tiền của khoản. Hủy hoặc Escape thì không đổi gì.
2. Xác nhận thì `store.payItem` lập một kế hoạch mới bằng `payInFull` (`src/core/ledger.js`) rồi lưu **một lần**, gồm: trừ số dư, đánh dấu khoản `paid`, thêm một giao dịch chi có `plannedItemId` là mã khoản.
3. Khoản `paid` không vào tổng còn phải trả (`calculateBudget` bỏ qua), chuyển sang nhóm "Đã thanh toán" và không còn nút. Trang **Lịch sử** hiện tên, số tiền, ngày.

**Chống ghi trùng theo mã khoản (trong store):** trước khi ghi, `isPaid` kiểm tra khoản đã `paid` **hoặc** đã có giao dịch mang `plannedItemId` đó; nếu có thì trả `already_paid` và không ghi. `payInFull` kiểm tra lại lần nữa. Nếu tab khác đã lưu bản mới thì trả `conflict`, không trừ tiền. Khi mở bản lưu, `assertLedger` đòi mỗi khoản `paid` khớp đúng một giao dịch cùng số tiền; sai thì coi là bản lưu hỏng và sao lưu.

| Việc trong project-plan | Đã có | Còn lại |
|---|---|---|
| 3.1 Sổ giao dịch | Trả đủ khoản mua, chống ghi trùng | G7, trả một phần, sửa hoặc đảo giao dịch, thu nhập, tiền trọ và tiền ăn |
| 3.2 Lịch sử | Trang Lịch sử chỉ đọc | Ghi khoản phát sinh, danh mục |
| 3.3 Tiết kiệm thực tế | – | Toàn bộ: góp tiền, tiến độ, khoản mua làm lùi mốc |

### Giới hạn và điểm cần biết trong code

Các điểm dưới đây gồm cả phần đã có test và phần chỉ thấy trong code.

- `startEditTrial` mở được cả khoản có sẵn (tiền trọ, tiền ăn). Giao diện chỉ hiện nút "Sửa" ở khoản thêm từ thử giá.
- Thu chi mỗi tháng và mức giảm của từng phương án lấy từ `src/data/sample-car-goal.js`; giao diện chỉ cho xem, chưa cho sửa.
- `store.removeItem` xóa và lưu ngay khi được gọi. Bước hỏi xác nhận nằm ở giao diện (`item-confirm.js`), nên màn hình mới muốn xóa khoản phải đi qua hộp này.
- **Số dư:** bản demo lưu `plan.balance` trực tiếp, cạnh giao dịch và trạng thái khoản mua. Đây là **cách hiện tại**, khác đề xuất tính lại từ giao dịch trong project-plan. App không phát hiện được số dư bị sửa ngoài app. Sửa số dư trong Thiết lập ghi đè số dư và không tạo giao dịch điều chỉnh; **cách xử lý điều chỉnh này cần nhóm chốt khi mở rộng sổ giao dịch.**
- **Số dư âm bị chặn:** số dư trong app thấp hơn số tiền khoản thì từ chối ghi và nêu hai số.
- **Không lưu được:** thanh toán chỉ giữ trong phiên, app cảnh báo; tải lại thì về bản đã lưu và khoản vẫn còn phải trả.
- **Chưa có thao tác hoàn tác thanh toán.** Nút Hoàn tác chỉ dành cho xóa khoản.
- **Ngày giao dịch** lấy từ hồ sơ demo (`asOf`, 22/12/2026), vì app không đọc đồng hồ máy.
- Ở `src/ui`, chỉ `payConfirm` gọi `store.payItem`. Chống ghi trùng nằm trong store.
- Khoản đã xóa vẫn nằm trong bản lưu với trạng thái `dismissed`. Ngoài nút Hoàn tác, chưa có màn khôi phục.
- Bảng gửi tiết kiệm từng tháng (`listSavingsMonths`) có trong bộ tính và có test, nhưng chưa có màn hình.
- Mã khoản dùng `crypto.randomUUID()`: có trên `127.0.0.1` và HTTPS, không có khi mở bằng địa chỉ LAN qua HTTP (ví dụ thử bằng điện thoại cùng mạng).
- Khi số chi đã khai báo vượt thu nhập, "cần dành thêm" vẫn so với mức hiện tại là 0 đ; phần vượt hiện riêng ở từng phương án.
- Kiểm tra xung đột giữa hai tab là đọc rồi ghi liền nhau, không có khóa. Ca hai tab thao tác **lần lượt** đã kiểm. Ca hai tab xác nhận **đồng thời chưa được kiểm tra**.
- **Phạm vi đã kiểm với bản lưu cũ** (`schemaVersion: 3`, đọc được 1 và 2):

| Bản lưu | Đã kiểm | Chưa kiểm |
|---|---|---|
| 1 | Bản do app Chặng 1 thật ghi: mở, chốt lộ trình, sửa giá (thao tác trình duyệt). Ghi nhận thanh toán: chỉ với dữ liệu hạ từ 3 xuống 1 (test) | Ghi nhận thanh toán trên bản do app Chặng 1 thật ghi |
| 2 | Dữ liệu **hạ từ phiên bản 3**: mở, ghi nhận thanh toán, mở lại (test và thao tác trình duyệt) | **Bản do app cũ (ví dụ `35c6f42`) tạo ra** |
| 3 | Mở lại, tải lại, bản lưu hỏng | – |
| 4 trở lên | Giả lập: không đọc, không ghi đè | – |

**Lỗi hiển thị đã thấy:** ở màn hẹp, chữ "đ" hoặc "đ/tháng" đôi khi rớt xuống dòng sau số. Đã sửa ở bảng gửi tiết kiệm; các màn khác chưa sửa.

**Tệp cache:** Git không còn theo dõi tệp nào trong `__pycache__` (kiểm bằng `git ls-files`).

## 2. Cách chạy và kiểm tra

Cần Python 3 và Edge hoặc Chrome. Không cần Node hay cài thư viện. Chạy ở thư mục gốc của kho. Xem thêm [README.md](../README.md).

```powershell
python tools/serve.py        # chạy app, cổng 8000; thêm số để đổi cổng
python -B tools/run_tests.py    # test tự động; mã thoát 0 đạt, 1 có test sai, 2 không chạy được
```

- **App:** `http://127.0.0.1:8000/`
- **Trang test:** `http://127.0.0.1:8000/tests/`
- Không mở `index.html` bằng `file://`, vì ES module không chạy ở đó.
- Về hồ sơ mẫu: xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

| Tệp chính | Vai trò |
|---|---|
| `src/core/budget.js`, `money.js`, `dates.js`, `types.js` | Công thức, đọc/ghi VND, ngày UTC, kiểu dữ liệu |
| `src/core/savings.js`, `name.js` | Gửi tiết kiệm bằng phân số BigInt, chỉ làm tròn khi xuất; đọc tên |
| `src/core/goal.js` | Lộ trình: còn thiếu, cần dành mỗi kỳ, số kỳ, phần thiếu theo hạn, mốc dự kiến |
| `src/simulation/draft.js` | Tạo/sửa nháp, đổi tên, bỏ và khôi phục khoản, so mức chênh |
| `src/simulation/goal-draft.js` | Nháp mục tiêu: đọc ô nhập, chọn phương án, kế hoạch ứng viên |
| `src/app/store.js` | Cửa duy nhất để giao diện đọc trạng thái và gọi hành động |
| `src/storage/localStore.js` | Khóa `fishstream:v1:<hồ sơ>:<ngày mốc>`. Ghi `schemaVersion: 3` (2 thêm `plan.goal`, 3 thêm `plan.transactions` và trạng thái `paid`), đọc được 1, 2, 3 |
| `src/core/ledger.js` | Trả đủ một khoản, kiểm tra khoản đã trả khớp giao dịch |
| `src/data/sample-student.js`, `sample-car-goal.js` | Hồ sơ demo; ví dụ mua xe (thu chi và mức giảm, không ghi số tháng) |
| `index.html`, `src/main.js`, `src/styles.css` | Trang app |
| `src/ui/app.js` | Nối các màn hình với store |
| `src/ui/shell.js` | Menu, thông báo chung, chuyển trang |
| `src/ui/overview.js`, `simulator.js`, `compare.js`, `confirm.js`, `dom.js` | Màn hình Chặng 1 và hàm dựng DOM |
| `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js` | Màn hình Chặng 2 |
| `src/ui/savings-dialog.js`, `item-confirm.js`, `history.js` | Hộp so sánh gửi tiết kiệm; hộp xác nhận xóa và thanh toán; trang Lịch sử |
| `src/explain/templates.js`, `goal-templates.js`, `savings-templates.js` | Câu chữ điền số từ bộ tính và store |
| `tests/run.js`, `tests/*.test.js` | Bộ test; tệp test mới phải thêm vào `run.js` |
| `tools/serve.py`, `tools/run_tests.py` | Máy chủ cục bộ, chạy test |

### Kết quả đã kiểm chứng

Môi trường: Windows, Python 3.11.3, Edge 157, Chrome 158, chạy ẩn. Các mốc trước: Chặng 1 122, Chặng 2 221, gửi tiết kiệm 291, đặt tên và xóa 349, xác nhận xóa và tên trống 371.

**A. Test tự động** (`python -B tools/run_tests.py`, trong kho): có 427 test. Kết quả ngày 01/12/2026:

| Lượt chạy | Kết quả |
|---|---|
| Lúc hoàn thành hạng mục và ngay trước khi chuẩn bị commit | 427/427 ở cả hai lượt |
| 21 lượt chạy lại khi viết tài liệu này, trên `ad520d9` | **12 lượt 427/427; 8 lượt 426/427; 1 lượt 425/427** |
| Lượt cuối cùng trong số đó | 427/427 |

Mọi test sai đều là test giao diện và khác nhau giữa các lượt (xem sự cố bên dưới). Số test theo nhóm:

| Nhóm | Số test |
|---|---:|
| Chặng 1: tiền, ngày, bộ tính, nháp | 54 |
| Chặng 1: store | 42 |
| Chặng 1: giao diện | 24 |
| Chặng 2: bộ tính lộ trình | 22 |
| Chặng 2: store mục tiêu và thiết lập, bản lưu, bản lưu Chặng 1 | 55 |
| Chặng 2: giao diện | 21 |
| Tải lại trang thật (2 của Chặng 1, 1 của Chặng 2, 1 của thanh toán) | 4 |
| Gửi tiết kiệm: bộ tính, store, giao diện | 70 |
| Đặt tên, sửa, xóa khoản: hàm thuần, store, giao diện | 80 |
| Ghi nhận đã thanh toán: sổ, store, bản lưu, giao diện | 55 |

Khi thêm thanh toán, test cũ phải đổi ở các chỗ phụ thuộc cấu trúc: phiên bản lưu 3 có `transactions: []`, "bản mới hơn" là phiên bản 4, ví dụ trạng thái lạ không còn là `paid`, danh sách nút của khoản mua có thêm nút thanh toán.

Test Chặng 1 được giữ. Ba chỗ phải đổi theo cấu trúc lưu mới: bản lưu mong đợi là phiên bản 2 có `goal: null`, và "dữ liệu bản mới hơn" trong hai test là phiên bản 3. Phần dựng app của `ui.test.js` chuyển sang `ui-helper.js` để dùng chung.

**B. Thao tác trình duyệt tự động** (app thật, chuột và phím qua DevTools Protocol). Script nằm ngoài kho, thành viên khác **không chạy lại được**.

| Kịch bản | Edge | Chrome |
|---|---|---|
| Ghi nhận đã thanh toán | 35/35 | 35/35 |
| Đặt tên, xác nhận xóa, tên trống | 53/53 | 53/53 |
| Gửi tiết kiệm | 33/33 | 33/33 |
| Chặng 2 | 68/68 | 68/68 |
| Chặng 1 | 45/45 | 45/45 |

Cả năm kịch bản chạy trên mã đã vào `ad520d9`, ngày 01/12/2026; không chạy lại khi viết tài liệu này. Ở kịch bản Chặng 2, một ca khẳng định bản lưu không có trường giao dịch được đổi thành danh sách giao dịch rỗng. Kịch bản thanh toán gồm: Hủy, Escape, Enter ở nút Hủy, tải lại khi đang hỏi; bấm xác nhận ba lần liền; gửi lại qua store thật; tải lại, đóng hẳn rồi mở lại; hai tab; ghi lỗi; số dư thấp hơn; bàn phím; bốn cỡ màn hình; bản lưu phiên bản 2. Kịch bản đặt tên và xóa gồm: hộp xác nhận có tên và số tiền; Hủy, Escape, Enter ở nút Hủy và tải lại đều không xóa, không đổi bản lưu; xác nhận bằng chuột và bàn phím; Hoàn tác; tên trống hoặc chỉ khoảng trắng ở khoản mới và khoản đã chốt; hai tab; ghi lỗi; rộng 1280, 768, 360, 320 px.

Edge chạy với tiện ích tắt. Ở đợt kiểm Chặng 2 ngày 30/11, một lượt Edge Chặng 2 trước đó dừng giữa chừng vì tiến trình Edge không thoát trong 20 giây khi script đóng trình duyệt; không tính là đạt. Nới thời gian chờ lên 90 giây thì ba lượt sau chạy hết.

Kịch bản Chặng 2 gồm: mở bản lưu do **app Chặng 1 thật** ghi, trên cùng địa chỉ và hồ sơ trình duyệt; ba mốc 12, 10, 8 tháng; đổi mục tiêu và hạn; ô nhập sai; xem trước, chốt, tải lại, đóng hẳn rồi mở lại; chỉnh số dư và dự phòng; thử giá khi đã có lộ trình; hai tab; chỉ dùng bàn phím; rộng 1280, 768, 360, 320 px; không gọi ra ngoài; Console không lỗi.

**C. Ca giả lập** (nằm trong B)

| Ca | Cách giả lập |
|---|---|
| Ghi lỗi giữa chừng (thử giá, lộ trình, thiết lập, xóa khoản, thanh toán) | Cho `Storage.prototype.setItem` ném lỗi |
| `localStorage` bị chặn từ đầu (Chặng 1) | Cho thuộc tính `window.localStorage` ném lỗi |

Bản lưu hỏng và bản lưu của phiên bản mới hơn chỉ được kiểm ở A, bằng bộ lưu giả.

**D. Người thật kiểm tra**

- **Chặng 1:** một người tự kiểm, 14/14 bước Đạt (mục 5).
- **Chặng 2, gửi tiết kiệm, đặt tên, xóa khoản và ghi nhận thanh toán:** **chưa có ghi nhận.**
- **Thành viên khác chạy lại theo README:** **chưa có kết quả.**

**Chưa kiểm tra:** bản lưu phiên bản 2 do app cũ tạo; hai tab xác nhận thanh toán đồng thời; lỗi ghi thật của trình duyệt (mới giả lập); Firefox, Safari, điện thoại thật, trình đọc màn hình; `localStorage` bị chặn bằng cài đặt thật của trình duyệt; mở lại bản lưu phiên bản 2 bằng app Chặng 1 (theo code Chặng 1, app cũ báo "phiên bản mới hơn" và không ghi đè).

**Thử chèn lỗi cho ghi nhận thanh toán** (script ngoài kho, ngày 01/12/2026): 46 lỗi, lần đầu lọt 3. Đã thêm test cho cả ba, chèn lại thì lệnh test trả mã 1. **Cần chạy lại:** script coi mã thoát 1 là "bị bắt", mà bộ test có lúc tự sai, nên con số này có thể cao hơn thực tế. Các đợt chèn lỗi dưới đây dùng cùng cách đếm nên cũng cần xem lại.

**Thử chèn lỗi cho xác nhận xóa và tên trống** (script ngoài kho, ngày 01/12/2026): 26 lỗi, bắt được 22. Bốn lỗi lọt đều ở `remove-confirm.js` (nay là `item-confirm.js`) và là thay đổi tương đương, không đổi hành vi (hai lần xóa mã khoản khi đóng hộp và một lần gán khi mở trùng ý nhau; `autofocus` ở nút vốn đã nhận tiêu điểm đầu tiên). Đợt đặt tên và xóa trước đó: 32 lỗi, lọt 3; một đã thêm test, một là điều kiện thừa đã bỏ, một tương đương.

**Thử chèn lỗi Chặng 2** (script ngoài kho): 47 lỗi khác nhau. Lần đầu lọt 1 lỗi (áp nháp cũ vào kế hoạch đã đổi), đã thêm test. Hai lỗi không bị bắt là thay đổi tương đương, không đổi hành vi (đặt tiêu điểm ban đầu).

**Lỗi tìm được khi xem ảnh chụp, đã sửa:** màn So sánh lộ trình mở ra ở cuối trang vì tiêu điểm nằm ở nút Quay lại. Nay tiêu điểm ở tiêu đề và có test.

### Sự cố: test giao diện không ổn định (phát hiện 01/12/2026, chưa sửa)

- **Đã thấy:** 9 trong 21 lượt chạy có 1–2 test giao diện sai, mỗi lượt một test khác, thường là `Cannot read properties of null (reading 'click')` hoặc số tiền chưa đổi. Test bộ tính, store và bản lưu không sai lượt nào.
- **Đã tái hiện** trên bản sao ngoài kho, mã ứng dụng trong kho không đổi: bỏ nhịp chờ 20 ms trong `tests/ui-helper.js` thì 27 test sai; giữ nhịp chờ nhưng làm trễ sự kiện `close` của `<dialog>` 60 ms thì 31 test sai, cùng kiểu lỗi.
- **Nguyên nhân nhiều khả năng:** sự kiện `close` đến không đồng bộ. Test chờ cố định 20 ms, máy chậm thì không đủ. Chưa đo trực tiếp trong các lượt sai tự nhiên.
- **Cũng là rủi ro trong app:** `onClose` ở `src/ui/app.js` hủy nháp **đang mở**, không kiểm tra đó có phải nháp của hộp vừa đóng không. Nếu mở lượt thử mới trước khi `close` cũ tới, nháp mới bị hủy. Theo code, việc này chỉ bỏ nháp chứ không ghi dữ liệu. Chưa thấy khi thao tác thật.
- **Hướng sửa đề xuất:** gắn mỗi lần mở hộp với một mã và bỏ qua `close` của lần mở cũ; cho test chờ đúng sự kiện thay vì 20 ms. Sau đó chạy liền ít nhất 20 lượt và chèn lỗi lại.
- **Trong lúc chưa sửa:** lượt sai thì ghi tên test rồi chạy lại. Test sai lặp lại ở cùng một chỗ, hoặc sai ở bộ tính, store, bản lưu, thì coi là lỗi thật.

### Sự cố: trang trống trên Edge (quan sát một lần, chưa rõ nguyên nhân)

- **Đã thấy:** trong một lượt thao tác tự động trên Edge (tiện ích tắt), HTML đã tới nhưng `#app` rỗng. Chỉ quan sát **một lần**.
- **Trong lượt kiểm Chặng 2:** không gặp lại.
- **Đã thử ở Chặng 1:** 280 lần tải (bốn lượt 40 lần và hai lượt 60 lần) không gặp lại.
- **Một thay đổi chưa được chứng minh là liên quan:** máy chủ cục bộ để hàng chờ kết nối bằng 5; thử 600 kết nối dồn dập thì 58 bị chậm, nâng lên 128 thì còn 0. `serve.py` và `run_tests.py` đã dùng 128. **Không kết luận đây là nguyên nhân hay lỗi đã được sửa.**

**Nếu tái hiện, thu thập trước khi tải lại:**

1. Mở DevTools bằng F12. Ở tab **Console**, sao chép toàn bộ lỗi đang có.
2. Chạy hai lệnh này trong Console và lưu kết quả (tab Network không ghi lại yêu cầu xảy ra trước khi mở DevTools):

   ```js
   document.querySelector('#app').innerHTML.length
   JSON.stringify(performance.getEntriesByType('resource').map(r => [r.name, r.responseStatus, Math.round(r.duration)]))
   ```

3. Sao chép phần log của cửa sổ đang chạy `python tools/serve.py`.
4. Bật **Preserve log** ở Console và Network, bật **Disable cache** ở Network, rồi mới tải lại. Nếu lại trống, chụp tab Network (cột Status, Type, Time) và xuất tệp HAR.
5. Ghi phiên bản trình duyệt (`edge://version`), tiện ích đang bật, cổng và thao tác ngay trước đó.

Xem lại tệp HAR và ảnh chụp trước khi chia sẻ, để không lộ thông tin của tiện ích hay trang khác.

## 3. Quy tắc nghiệp vụ đã chốt

1. **Thử** chỉ đổi bản nháp trong bộ nhớ. **Hủy** quay về kế hoạch đang dùng: bản đã lưu, hoặc bản chỉ có trong phiên, hoặc hồ sơ mẫu. Nếu tab khác đã lưu bản mới thì hủy sẽ mở bản đó, trừ khi kế hoạch đang dùng chỉ ở trong phiên.
2. **Chốt** cập nhật khoản dự kiến, **giữ nguyên số dư thực tế**. Chỉ ghi nhận thanh toán (quy tắc 19) hoặc khai báo lại trong Thiết lập mới đổi số dư.
3. **Thiếu dự phòng hoặc thiếu chi phí** phải cảnh báo và được xác nhận. **Từ chối thì giữ nháp.** Đổi giá sau khi cảnh báo hiện thì phải xác nhận cảnh báo mới. Đủ dự phòng thì chốt ngay.
4. **Tải lại** bỏ nháp và mở kế hoạch đã lưu nếu có. Nếu chỉ lưu được trong phiên (`persisted: false`, `source: 'session'`), **giao diện phải báo rõ**.
5. **"Thử khoản chi" tạo khoản mới.** Sửa khoản đã chốt thì cập nhật chính khoản đó, tránh tính hai lần. Chỉ đổi tên, giá giữ nguyên thì lưu ngay, không cảnh báo.
6. **Khoản quá hạn chưa trả (G7):**
   - Đã chốt: Chặng 3 sẽ tính **phần còn phải trả** vào dự kiến. Chi tiết ở [roadmap.md](roadmap.md).
   - Hiện tại: `calculateBudget` **báo lỗi** khi gặp khoản chưa bỏ có ngày đến hạn trước `asOf`, và `budget.test.js` đang kiểm tra lỗi này. Bản lưu chứa khoản như vậy bị coi là hỏng và được sao lưu.
   - Cần làm: khoản quá hạn chưa trả vẫn nằm trong tổng còn phải trả **cho đến khi ghi nhận thanh toán**. Khoản `paid` hoặc `dismissed` đã được bỏ qua, kể cả khi quá hạn.
   - Chưa triển khai: trả một phần, phần còn phải trả của khoản quá hạn.
7. **Không cần API LLM.** Lời giải thích là mẫu câu điền số do bộ tính trả về. Đặc tả còn nhắc "Giải thích bằng AI"; quyết định này thay cho phần đó.
8. **FNN/MLP** là thử nghiệm riêng để dự báo tổng tiền ăn tuần tới. So với trung vị 4 tuần ghi nhận đầy đủ bằng MAE (VND/tuần), kiểm thử theo thứ tự thời gian, chỉ tích hợp nếu cải thiện ổn định. Tiền trọ, hóa đơn, ngày nhận lương lấy từ dữ liệu đã khai báo.
9. Tiền là **VND nguyên**, mỗi ô nhập từ 0 đến 1.000.000.000, hiển thị đủ chữ số. Ngày lấy từ hồ sơ, không đọc đồng hồ máy.
10. Hồ sơ demo là **hồ sơ riêng**, ngoài Minh và Lan; từ 22/12 đến 31/12/2026, tính cả hai đầu là 10 ngày.
11. **G5:** tiền đã dành cho mục tiêu nằm ngoài số dư, không trừ lần nữa. Khoản dành được lập sau khi nhận thu nhập nên không vào dự kiến kỳ này.
12. **Chốt lộ trình** chỉ lưu phương án dự kiến: không ghi giao dịch, không đổi số dư, không tăng số đã dành.
13. **Dự phòng giữ lại (300.000 đ, so với số dư) và dự phòng mỗi tháng (1.000.000 đ, trừ vào thu nhập) là hai trường riêng.** Sửa quỹ dự phòng trong Thiết lập không đổi lộ trình.
14. **Thiếu tiền ở kỳ hiện tại không trừ vào lộ trình** ở Chặng 2. Khoản mua làm lùi mốc thuộc Chặng 3.
15. **Xóa khoản muốn mua phải xác nhận.** Hộp hỏi hiện tên và số tiền. Hủy hoặc Escape thì khoản còn nguyên và không lưu gì. Xác nhận mới xóa và lưu; số dư, dự phòng và lộ trình không đổi. Tiền trọ, tiền ăn không xóa được.
16. **Hoàn tác** có sau khi xóa thành công, trả đúng khoản cũ. Mất khi bắt đầu thử, sửa, lưu hoặc mở mục tiêu, tải bản mới, chuyển trang hay tải lại trang. Mở hộp xóa khoản khác rồi Hủy thì Hoàn tác vẫn còn.
17. **Tên khoản:** bỏ khoảng trắng hai đầu, tối đa 60 ký tự, được trùng. **Khoản mới** để trống thì dùng tên tự động (số nhỏ nhất chưa dùng) và chốt được. **Khoản đã chốt** để trống khi sửa thì báo lỗi, khóa Chốt.
18. **Gửi tiết kiệm** chỉ để xem, không lưu. Lãi suất là giả định người dùng nhập; khoản dành vào cuối tháng nên chưa sinh lãi trong tháng đó.
19. **Ghi nhận đã thanh toán** là ghi sổ sau khi người dùng đã trả đủ; app không chuyển tiền.
    - Chỉ cho khoản mua thêm từ thử giá, đã chốt, chưa trả. Tiền trọ, tiền ăn chưa có luồng này.
    - Phải xác nhận trong hộp có tên và số tiền. Hủy hoặc Escape giữ nguyên dữ liệu.
    - Một giao dịch chi liên kết mã khoản, trừ số dư và đánh dấu `paid` nằm trong **một lần lưu**. Số tiền là giá đang lưu của khoản.
    - Mỗi khoản chỉ có một giao dịch; gọi lại trả `already_paid`. Tab khác đã lưu thì trả `conflict`, không ghi.
    - Khoản đã trả không sửa, không xóa, không vào phần còn phải trả. Mức mỗi ngày giữ nguyên, vì số dư và dự kiến cùng giảm.
    - Không lưu được thì chỉ giữ trong phiên và báo rõ, như các thao tác khác.
20. **Số dư trong app thấp hơn số tiền khoản** thì từ chối ghi, không cho số dư âm (mặc định tạm, chờ nhóm xác nhận).

Công thức (B số dư, E dự kiến, R dự phòng, D số ngày):

```text
mức mỗi ngày  = max(0, ⌊(B − E − R) / D⌋)
thiếu chi phí = max(0, E − B)
thiếu tổng    = max(0, E + R − B)      đã gồm thiếu chi phí
ok: B−E ≥ R   |   short_reserve: 0 ≤ B−E < R   |   short_cost: B−E < 0
```

Công thức lộ trình (mỗi kỳ là một tháng):

```text
còn thiếu            = max(0, mục tiêu − đã dành)
cần dành mỗi kỳ      = làm tròn lên(còn thiếu / số kỳ mong muốn)
mức dành phương án   = max(0, thu nhập − thiết yếu − dự phòng mỗi kỳ − tùy chọn + tổng giảm)
số kỳ                = làm tròn lên(còn thiếu / mức dành); mức dành 0 thì không thể đủ
thiếu khi đến hạn    = max(0, còn thiếu − mức dành × số kỳ mong muốn)
```

Phương án không thể đủ tiền, hoặc mục tiêu đã đủ, thì không chốt được. Phương án muộn hạn chốt được, kèm phần thiếu.

**Ranh giới code:** `core` không đụng DOM, lưu trữ hay đồng hồ. Giao diện không tự tính tiền và không gọi `localStorage`; mọi thao tác đi qua store.

## 4. Ca nghiệm thu cần giữ

Hồ sơ mẫu: số dư 4.000.000 đ, dự kiến 3.000.000 đ (tiền trọ 2.000.000, ăn và sinh hoạt 1.000.000), dự phòng 300.000 đ, còn 10 ngày. **Số dư thực tế là 4.000.000 đ ở mọi ca.**

| Ca | Tổng dự kiến | Mỗi ngày | Kết quả phải giữ | Tự động (A, B) | Người thật |
|---|---:|---:|---|---|---|
| Kế hoạch gốc | 3.000.000 đ | **70.000 đ** | Đủ dự phòng, 2 khoản | Đạt | Đạt (tự kiểm) |
| Thử 800.000 đ | 3.800.000 đ (nháp) | 0 đ | **Thiếu 100.000 đ** để giữ đủ dự phòng; chi phí vẫn đủ | Đạt | Đạt (tự kiểm) |
| Thử 1.200.000 đ | 4.200.000 đ (nháp) | 0 đ | **Thiếu 200.000 đ** để trả chi phí; cần **tổng cộng 500.000 đ** để vừa trả chi phí vừa giữ dự phòng | Đạt | Đạt (tự kiểm) |
| Hủy khi đang thử | Như trước khi thử | Như trước | Không ghi gì vào bộ lưu | Đạt | Đạt (tự kiểm) |
| Từ chối cảnh báo | Như trước khi thử | Như trước | Còn nháp, chưa lưu | Đạt | Đạt (tự kiểm) |
| Chốt 800.000 đ rồi tải lại | **3.800.000 đ** | 0 đ | 3 khoản, `source: 'saved'` | Đạt | Đạt (tự kiểm) |
| Sửa khoản đã chốt 800.000 → 1.200.000 đ | **4.200.000 đ** | 0 đ | **Vẫn 3 khoản**, không phải 5.000.000 đ | Đạt | Đạt (tự kiểm) |
| Xóa khoản 400.000 trong 4.002.000 đ, chưa xác nhận hoặc Hủy | 4.002.000 đ | Như trước | 5 khoản, không ghi gì | Đạt | Chưa chạy |
| Xác nhận xóa khoản đó | **3.602.000 đ** | 9.800 đ | 4 khoản, có Hoàn tác; Hoàn tác về 4.002.000 đ | Đạt | Chưa chạy |
| Khoản mới, tên chỉ có khoảng trắng | Theo giá | Theo giá | Chốt được bằng tên tự động, còn sau khi tải lại | Đạt | Chưa chạy |

**Ghi nhận thanh toán khoản 400.000 đ** (số dư 4.000.000 đ, dự kiến 3.400.000 đ trước khi ghi). Câu "số dư thực tế là 4.000.000 đ ở mọi ca" ở trên không áp dụng cho bảng này.

| Ca | Số dư | Còn phải trả | Lịch sử | Tự động (A, B) | Người thật |
|---|---:|---:|---|---|---|
| Mở xác nhận rồi Hủy hoặc Escape | 4.000.000 đ | 3.400.000 đ | Không có giao dịch mới | Đạt | Chưa chạy (bước 18) |
| Xác nhận đã thanh toán | **3.600.000 đ** | **3.000.000 đ** | Đúng một giao dịch chi 400.000 đ liên kết khoản mua | Đạt | Chưa chạy (bước 19) |
| Xác nhận lại cùng khoản | 3.600.000 đ | 3.000.000 đ | Vẫn chỉ một giao dịch cho khoản này | Đạt | Chưa chạy (bước 19) |
| Tải lại; đóng hẳn rồi mở lại app | 3.600.000 đ | 3.000.000 đ | Vẫn một, khoản "Đã thanh toán" | Đạt | Chưa chạy (bước 20) |

"Đạt" ở cột tự động: test trong kho và luồng thanh toán 35/35 trên mỗi trình duyệt Edge và Chrome. Cột người thật chỉ đổi khi có kết quả do người dùng hoặc thành viên nhóm ghi nhận.

**Ví dụ mua xe (Chặng 2):** mục tiêu 30.000.000 đ, đã dành 6.000.000 đ, còn thiếu 24.000.000 đ, hạn 8 tháng: cần 3.000.000 đ/tháng, hơn mức hiện tại 1.000.000 đ/tháng.

| Phương án | Dành mỗi tháng | Đủ sau | So với hạn 8 tháng | Tự động (A, B) | Người thật |
|---|---:|---:|---|---|---|
| Giữ mức chi hiện tại | 2.000.000 đ | **12 tháng** | Muộn 4, thiếu 8.000.000 đ | Đạt | Chưa chạy |
| Giảm 400.000 đ ăn ngoài | 2.400.000 đ | **10 tháng** | Muộn 2, thiếu 4.800.000 đ | Đạt | Chưa chạy |
| Giảm tổng 1.000.000 đ | 3.000.000 đ | **8 tháng** | Đúng hạn; mốc 9, 18, 30 triệu | Đạt | Chưa chạy |
| Chốt 8 tháng rồi tải lại | – | – | Lộ trình còn; số dư 4.000.000 đ, đã dành 6.000.000 đ không đổi | Đạt | Chưa chạy |
| Số dư 5.000.000, dự phòng 500.000 | – | – | 150.000 đ/ngày, còn sau khi tải lại; lộ trình không đổi | Đạt | Chưa chạy |
| Mở bản lưu Chặng 1 | – | – | 3.800.000 đ, 3 khoản, không cảnh báo | Đạt | Chưa chạy |

## 5. Việc tiếp theo

**Thứ tự cho người tiếp tục Chặng 3**

1. **Kiểm tra tay bước 18–20** ở bảng dưới, ghi kết quả thật.
2. **Kiểm tra nâng cấp bằng bản lưu v2 do app cũ tạo.** Chạy app ở `35c6f42` trong thư mục riêng (`git worktree add ../Fishstream-v2 35c6f42`), chốt khoản 400.000 đ rồi dừng máy chủ. Chạy app hiện tại ở **cùng địa chỉ và cổng, cùng hồ sơ trình duyệt**. Cần thấy: không cảnh báo dữ liệu hỏng, số dư 4.000.000, còn phải trả 3.400.000, Lịch sử trống; ghi nhận thanh toán rồi tải lại ra 3.600.000 và 3.000.000 với một giao dịch. Kết quả: **Chưa chạy.**
3. **G7:** khoản quá hạn chưa trả vẫn được tính vào tổng còn phải trả cho đến khi ghi nhận thanh toán. Sửa `sumExpected` trong `src/core/budget.js` và test đang đòi báo lỗi trong `tests/budget.test.js`; xem quy tắc 6 và [roadmap.md](roadmap.md).

**Đề xuất chen trước G7** (chưa được nhóm chốt): sửa test không ổn định ở mục 2, vì G7 sửa bộ tính và cần bộ test đáng tin.

### Danh sách kiểm tra tay: Chặng 2, các phần thêm và thanh toán

**Chuẩn bị**

1. Người giữ bản làm việc push `ad520d9` và commit tài liệu này. Người khác kéo nhánh: `git fetch`, `git switch feature/spending-simulation`, `git pull`.
2. Làm theo [README.md](../README.md): `python -B tools/run_tests.py` (cần 427 đạt, 0 sai; nếu có test giao diện sai, xem sự cố ở mục 2), rồi `python tools/serve.py`.
3. Mở `http://127.0.0.1:8000/`, mở DevTools. Xóa dữ liệu trang, **trừ bước 1** nếu trình duyệt đang có bản lưu Chặng 1.

| # | Thao tác | Cần thấy | Kết quả | Ghi chú |
|---|---|---|---|---|
| 1 | Mở app khi còn bản lưu Chặng 1 | Khoản đã chốt còn nguyên, không cảnh báo dữ liệu hỏng | Chưa chạy | |
| 2 | Xóa dữ liệu trang, tải lại; bấm Tạo mục tiêu | Còn cần 24.000.000; cần 3.000.000/tháng; hiện 2.000.000; thêm 1.000.000 | Chưa chạy | |
| 3 | Mô phỏng lộ trình | 12, 10, 8 tháng; mức dành; khoản cần giảm; màn mở từ đầu | Chưa chạy | |
| 4 | Quay lại, để trống rồi nhập sai từng ô | Có lỗi, nút Mô phỏng bị khóa | Chưa chạy | |
| 5 | Nhập lại đúng, xem kế hoạch 8 tháng | Chênh lệch, hạn mức 500.000/300.000/200.000, mốc 9/18/30 triệu | Chưa chạy | |
| 6 | Escape từng lớp tới khi thoát | Mỗi lần lùi một bước; thoát hẳn thì không lưu | Chưa chạy | |
| 7 | Làm lại và chốt 8 tháng; tải lại; đóng hẳn rồi mở lại | Lộ trình còn; số dư 4.000.000, đã dành 6.000.000 | Chưa chạy | |
| 8 | Thiết lập: 5.000.000 và 500.000, lưu, tải lại | 150.000 đ/ngày; lộ trình không đổi | Chưa chạy | |
| 9 | Đưa về 4.000.000 và 300.000; thử giá 800.000, hủy; thử lại, chốt, tải lại; sửa thành 1.200.000 | 3.000.000, rồi 3.800.000, rồi 4.200.000 với 3 khoản | Chưa chạy | |
| 10 | Hai tab: chốt lộ trình khác nhau | Tab sau báo kế hoạch đã thay đổi, tải được bản mới | Chưa chạy | |
| 11 | Chỉ dùng bàn phím; rộng khoảng 360 px | Đi hết luồng; không cuộn ngang; menu dưới không che nút | Chưa chạy | |
| 12 | So với ảnh [07](design/07-muc-tieu-va-lo-trinh.png) | Ghi chỗ lệch cần sửa | Chưa chạy | |
| 13 | Thử khoản mới, xóa trắng ô tên rồi nhập vài dấu cách, chốt, tải lại | Không báo lỗi tên; khoản mang tên tự động, còn sau khi tải lại | Chưa chạy | |
| 14 | Sửa khoản đã chốt, xóa trắng tên; rồi nhập tên mới và chốt | Tên trống báo lỗi, khóa Chốt; tên mới lưu, không cảnh báo | Chưa chạy | |
| 15 | Bấm Xóa, bấm Hủy; bấm Xóa, nhấn Escape; tải lại | Hộp hiện đúng tên và số tiền; khoản còn | Chưa chạy | |
| 16 | Bấm Xóa, xác nhận, Hoàn tác; xóa lại rồi tải lại | Hoàn tác trả đúng khoản; sau khi tải lại khoản mất và không còn Hoàn tác | Chưa chạy | |
| 17 | So sánh khi gửi tiết kiệm ở một lộ trình | Ba cách tính hiện cạnh nhau; đóng lại không lưu gì | Chưa chạy | |
| 18 | Chốt khoản 400.000; bấm Ghi nhận đã thanh toán, Hủy; làm lại, Escape | Hộp hiện tên và số tiền; số dư vẫn 4.000.000, Lịch sử trống | Chưa chạy | |
| 19 | Ghi nhận và xác nhận, bấm đúp nút xác nhận | Số dư 3.600.000, dự kiến giảm 400.000, Lịch sử một dòng | Chưa chạy | |
| 20 | Tải lại; đóng hẳn rồi mở lại; mở Lịch sử | Các số như bước 19, khoản ở nhóm Đã thanh toán, không có nút | Chưa chạy | |

| Ngày kiểm | Hệ điều hành | Trình duyệt, phiên bản | Commit | Người kiểm |
|---|---|---|---|---|
| | | | | |

**Điều kiện làm tiếp Chặng 3** (hạng mục đầu đã làm trước theo yêu cầu): bước 1–11 và 13–20 đạt, có thành viên khác chạy được theo README, nhóm đã xem bước 12 và các quyết định cần trước Chặng 3.

### Kết quả kiểm tra tay Chặng 1

Chủ bản làm việc **tự kiểm** và báo kết quả từng bước. **Thành viên khác chạy lại theo README: chưa có kết quả.**

| Ngày kiểm | Hệ điều hành | Trình duyệt, phiên bản | Commit | Người kiểm |
|---|---|---|---|---|
| 30/11/2026 | Windows 11 | Chrome, người kiểm chưa báo phiên bản | `b430102` | Chủ bản làm việc, tự kiểm |

| # | Nội dung | Kết quả |
|---|---|---|
| 0 | Chạy 122 test, mở app theo README | Đạt |
| 1 | Mở app, số của kế hoạch gốc | Đạt |
| 2 | Giá trống và sai | Đạt |
| 3 | Thử 800.000 | Đạt |
| 4 | So sánh và thử 1.200.000 | Đạt |
| 5 | Hủy bằng nút và Escape | Đạt |
| 6 | Từ chối cảnh báo | Đạt |
| 7 | Cảnh báo mới, chốt 800.000 | Đạt |
| 8 | Tải lại, đóng hẳn rồi mở lại | Đạt |
| 9 | Tải lại khi đang thử | Đạt |
| 10 | Sửa khoản thành 1.200.000 | Đạt |
| 11 | Hai tab | Đạt |
| 12 | Chỉ bàn phím | Đạt |
| 13 | Rộng 360 px | Đạt |
| 14 | So với ảnh 04 và 05 | Đạt; chấp nhận các chỗ lệch đã biết |

Các bước này chạy **trước** khi có Chặng 2. Không gặp trang trống.

### Cách xử lý chỗ ảnh và đặc tả lệch nhau

Đã áp dụng; nhóm đổi được.

- Vào mô phỏng từ nút "Thử khoản chi", không thêm mục menu. Menu chỉ hiện mục đã chạy: Tổng quan, Mục tiêu, Lịch sử, Thiết lập.
- Ảnh 06 có nút "Ghi khoản đã chi" và danh mục. Hiện chỉ ghi từ khoản mua đã chốt, nên trang Lịch sử chưa có hai phần này.
- Một nhãn "Chốt kế hoạch" thay cho "Áp dụng vào kế hoạch". Thêm nút "Hủy, giữ kế hoạch hiện tại" mà ảnh 05 không có.
- Màn So sánh quay về màn thử để chốt. Thanh kéo giá và bằng chứng để Chặng 4.
- Điện thoại: nội dung một cột, thanh dưới cho bốn mục chính.
- Ảnh 07 tô màu các lộ trình và ghi "9 triệu đ". App dùng nền trung tính kèm chữ "Đúng hạn"/"Muộn 2 tháng", và ghi đủ `9.000.000 đ`.
- Ảnh 05 có màn Thiết lập kế hoạch với hồ sơ và "Mục tiêu: Giữ tiền cho chi phí tháng". Chặng 2 chỉ làm số dư và dự phòng.

### Việc sau đó, theo thứ tự

Bảng từng việc kèm tệp, phụ thuộc và nghiệm thu: [project-plan.md](project-plan.md) (bản lịch sử, có ghi phần chưa khôi phục được).

1. **Chặng 3 · Giao dịch:** đã có ghi nhận trả đủ và Lịch sử. Tiếp theo là khoản quá hạn (G7). Sau đó: trả một phần, sửa hoặc đảo giao dịch, ghi khoản phát sinh, xác nhận tiết kiệm, khoản mua làm lùi mốc mục tiêu. FS-04, FS-06. Xong chặng này là đủ hai luồng lõi.
2. **Chặng 4 · Mô phỏng đầy đủ:** dòng tiền theo ngày, hoãn mua, giảm chi, thu nhập trễ, khoản lặp và bằng chứng, Minh/Lan, làm quen. FS-01, FS-02, FS-03, FS-05, FS-12.
3. **Chặng 5 · Cá nhân:** thực đơn, thử ngân sách 7 ngày, tái tính. FS-07, FS-11, FS-12.
4. **Chặng 6 · Nhóm trên một máy:** kho, danh sách mua, chia chi phí, vai trò. FS-08, FS-09, FS-10. Vai trò ở chặng này chưa phải bảo mật.
5. **Chặng 7 · Nhiều máy:** tài khoản, quyền thật, đồng bộ. Lần đầu cần backend.
6. **Chặng 8 · Mở rộng:** xuất báo cáo (FR-14), thông báo, quét hóa đơn, nguồn giá, nghiên cứu MPC, hướng kết nối MoMo.
7. **Song song từ khi có định dạng giao dịch ở Chặng 3 · ML:** trung vị 4 tuần và FNN/MLP. Lịch sử mẫu theo đặc tả cho tối đa 8 mẫu và là dữ liệu giả, chưa đủ để kết luận.

### Quyết định còn mở

| ☐ | Quyết định | Hiện trạng hoặc mặc định tạm | Cần trước |
|---|---|---|---|
| ☐ | Màn So sánh hiện những giá nào | Đã làm: kế hoạch đang dùng và các giá đã bấm "So sánh phương án" trong lần thử đó | Nhóm xác nhận |
| ☐ | Có cho nhập tên khoản muốn mua không (ảnh 05 không có ô này) | Đã làm theo yêu cầu: có ô tên, khoản mới để trống thì tự đặt | Nhóm xác nhận |
| ☐ | Có cho thử giá tiền trọ, tiền ăn không | Đã làm: không có nút sửa và xóa ở hai khoản này | Nhóm xác nhận |
| ☐ | Ngày nhận thu nhập: docs chưa có nên "Tháng 1" là kỳ thu nhập đầu tiên sau khi chốt, không gắn ngày lịch | Giữ kỳ tương đối | Chặng 3 |
| ☐ | Có cho sửa thu nhập, chi thiết yếu, khoản tùy chọn và mức giảm không. Nếu có, cần quy tắc chia phần giảm khi hạn khác 8 tháng | Chỉ dùng ba phương án của ví dụ mua xe | Chặng 3 |
| ☐ | Ví dụ mua xe (thu nhập 12.000.000) nằm chung hồ sơ demo 4.000.000, lưu riêng trong `plan.goal` | Giữ chung; hai bộ số không cộng vào nhau | Trước khi demo |
| ☐ | Ghi nhận thanh toán khi số dư trong app thấp hơn số tiền | Đã làm: từ chối, hướng dẫn cập nhật số dư | Nhóm xác nhận |
| ☐ | Ghi nhận thanh toán cho tiền trọ, tiền ăn; hoàn tác lần ghi nhầm | Chưa có | Hạng mục sau của Chặng 3 |
| ☐ | Điều chỉnh số dư trong Thiết lập khi đã có sổ giao dịch: ghi đè hay tạo bút toán điều chỉnh | Đang ghi đè, không tạo giao dịch | Khi mở rộng sổ giao dịch |
| ☐ | G6: trả vượt dự kiến | Còn phải trả = 0, số dư giảm đủ số thật | Chặng 3 |
| ☐ | G8: "tiền ăn" để dự báo gồm những gì | Ăn cơ bản và ăn ngoài | ML |
| ☐ | Ngưỡng "giảm sai số ổn định" của FNN | MAE giảm ≥ 10%, thắng ≥ 4/5 đoạn thời gian, giữ với 5 seed; chốt trước khi xem kết quả | ML |
| ☐ | Ngưỡng vàng của thử ngân sách 7 ngày (ảnh 06 tô vàng dù đúng nhịp) | Xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức | Chặng 5 |
| ☐ | Ngưỡng "sắp cần mua"; quỹ nhóm 5.000.000 và phần góp 2.000.000 có cùng phạm vi không | Coi là hai quỹ; ngưỡng chưa có | Chặng 6 |
| ☐ | Hạn nộp chính thức | Chưa có. Nếu gấp, cắt từ Chặng 4 và giữ Chặng 1–3 | Sớm nhất có thể |
