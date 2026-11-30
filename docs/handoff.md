# Bàn giao Fishstream

Đối chiếu ngày 30/11/2026 với bản làm việc trên nền commit `b430102`. Nếu code đã đổi sau mốc đó, tin code và test, rồi cập nhật tệp này.

Fishstream cho người dùng thấy hậu quả của một khoản chi **trước khi** chi và tìm lộ trình đạt mục tiêu tiết kiệm. Đặc tả: [product-spec.md](product-spec.md). Giao diện: [ui-reference.md](design/ui-reference.md).

## 1. Mốc bàn giao

> **Đọc trước:** toàn bộ Chặng 2 **chưa được commit**. Clone từ remote lúc này chỉ có Chặng 1 (122 test). Bản làm việc có Chặng 2 chạy 221 test.

| | |
|---|---|
| Remote | `https://github.com/nodefend/Fishstream.git` |
| Nhánh | `feature/spending-simulation` |
| Commit nền | `b430102`, trùng remote; mã ứng dụng giống `a942348` (Chặng 1) |
| `main` | `f6dd076`, chỉ có tài liệu |
| Chưa commit | Các tệp Chặng 2 trong `src/`, `tests/`, cùng `README.md` và tệp này |

**Đang ở:** Chặng 2 (mục tiêu và thiết lập), đã triển khai, **chưa có người kiểm tra tay**. Chặng 1 đã được một người tự kiểm đủ 14 bước (mục 5); thành viên khác chưa chạy lại, và trong kho không có ghi nhận nghiệm thu của cả nhóm.

| Phần | Tệp | Trạng thái |
|---|---|---|
| Chặng 1: bộ tính, nháp, store, lưu, giao diện thử giá | `src/core/budget.js`, `src/simulation/draft.js`, `src/ui/` | Đã triển khai; test tự động, thao tác trình duyệt tự động, một người tự kiểm tay trước khi có Chặng 2 |
| Bộ tính lộ trình | `src/core/goal.js` | Đã triển khai; có test tự động |
| Nháp mục tiêu | `src/simulation/goal-draft.js` | Đã triển khai; có test tự động |
| Store: mục tiêu, thiết lập | `src/app/store.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động |
| Bản lưu phiên bản 2, đọc được bản lưu Chặng 1 | `src/storage/localStore.js` | Đã triển khai; kiểm bằng bản lưu thật của Chặng 1 |
| Giao diện Mục tiêu và Thiết lập | `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js`, `shell.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Giao dịch, tiết kiệm thực tế, G7, thực đơn, kho, nhóm, ML | – | **Chưa làm** |

**Chỉ thấy trong code, chưa có test riêng**

- `startEditTrial` mở được cả khoản có sẵn (tiền trọ, tiền ăn). Giao diện chỉ hiện nút "Sửa giá" ở khoản thêm từ thử giá.
- Thu chi mỗi tháng và mức giảm của từng phương án lấy từ `src/data/sample-car-goal.js`; giao diện chỉ cho xem, chưa cho sửa.
- `startNewTrial` không kiểm tra tên rỗng; store chưa có hàm đổi tên. Giao diện tự đặt "Khoản muốn mua", "Khoản muốn mua 2"…
- Mã khoản dùng `crypto.randomUUID()`: có trên `127.0.0.1` và HTTPS, không có khi mở bằng địa chỉ LAN qua HTTP (ví dụ thử bằng điện thoại cùng mạng).
- Khi số chi đã khai báo vượt thu nhập, "cần dành thêm" vẫn so với mức hiện tại là 0 đ; phần vượt hiện riêng ở từng phương án.
- Kiểm tra xung đột giữa hai tab là đọc rồi ghi liền nhau, không có khóa.

**Lỗi hiển thị đã thấy, chưa sửa:** ở màn hẹp, chữ "đ" hoặc "đ/tháng" đôi khi rớt xuống dòng sau số.

**Tệp cache đã lỡ commit:** `tools/__pycache__/serve.cpython-311.pyc` đang được Git theo dõi. `.gitignore` không bỏ theo dõi tệp đã commit; muốn bỏ thì chạy `git rm -r --cached tools/__pycache__` rồi commit (chưa thực hiện).

## 2. Cách chạy và kiểm tra

Cần Python 3 và Edge hoặc Chrome. Không cần Node hay cài thư viện. Chạy ở thư mục gốc của kho. Xem thêm [README.md](../README.md).

```powershell
python tools/serve.py        # chạy app, cổng 8000; thêm số để đổi cổng
python tools/run_tests.py    # test tự động; mã thoát 0 đạt, 1 có test sai, 2 không chạy được
```

- **App:** `http://127.0.0.1:8000/`
- **Trang test:** `http://127.0.0.1:8000/tests/`
- Không mở `index.html` bằng `file://`, vì ES module không chạy ở đó.
- Về hồ sơ mẫu: xóa dữ liệu trang của `127.0.0.1` trong trình duyệt.

| Tệp chính | Vai trò |
|---|---|
| `src/core/budget.js`, `money.js`, `dates.js`, `types.js` | Công thức, đọc/ghi VND, ngày UTC, kiểu dữ liệu |
| `src/core/goal.js` | Lộ trình: còn thiếu, cần dành mỗi kỳ, số kỳ, phần thiếu theo hạn, mốc dự kiến |
| `src/simulation/draft.js` | Tạo/sửa nháp, kế hoạch ứng viên, so mức chênh |
| `src/simulation/goal-draft.js` | Nháp mục tiêu: đọc ô nhập, chọn phương án, kế hoạch ứng viên |
| `src/app/store.js` | Cửa duy nhất để giao diện đọc trạng thái và gọi hành động |
| `src/storage/localStore.js` | Khóa `fishstream:v1:<hồ sơ>:<ngày mốc>`. Ghi `schemaVersion: 2` (thêm `plan.goal`), đọc được 1 và 2 |
| `src/data/sample-student.js`, `sample-car-goal.js` | Hồ sơ demo; ví dụ mua xe (thu chi và mức giảm, không ghi số tháng) |
| `index.html`, `src/main.js`, `src/styles.css` | Trang app |
| `src/ui/app.js` | Nối các màn hình với store |
| `src/ui/shell.js` | Menu, thông báo chung, chuyển trang |
| `src/ui/overview.js`, `simulator.js`, `compare.js`, `confirm.js`, `dom.js` | Màn hình Chặng 1 và hàm dựng DOM |
| `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js` | Màn hình Chặng 2 |
| `src/explain/templates.js`, `goal-templates.js` | Câu chữ điền số từ bộ tính và store |
| `tests/run.js`, `tests/*.test.js` | Bộ test; tệp test mới phải thêm vào `run.js` |
| `tools/serve.py`, `tools/run_tests.py` | Máy chủ cục bộ, chạy test |

### Kết quả đã kiểm chứng

Môi trường: Windows, Python 3.11.3, Edge 157, Chrome 158, chạy ẩn. Mốc trước khi làm Chặng 2: 122 đạt, 0 sai.

**A. Test tự động** (`python tools/run_tests.py`, trong kho): **221 đạt, 0 sai**, mã thoát 0.

| Nhóm | Số test |
|---|---:|
| Chặng 1: tiền, ngày, bộ tính, nháp | 54 |
| Chặng 1: store | 42 |
| Chặng 1: giao diện | 24 |
| Chặng 2: bộ tính lộ trình | 22 |
| Chặng 2: store mục tiêu và thiết lập, bản lưu, bản lưu Chặng 1 | 55 |
| Chặng 2: giao diện | 21 |
| Tải lại trang thật (2 của Chặng 1, 1 của Chặng 2) | 3 |

Test Chặng 1 được giữ. Ba chỗ phải đổi theo cấu trúc lưu mới: bản lưu mong đợi là phiên bản 2 có `goal: null`, và "dữ liệu bản mới hơn" trong hai test là phiên bản 3. Phần dựng app của `ui.test.js` chuyển sang `ui-helper.js` để dùng chung.

**B. Thao tác trình duyệt tự động** (app thật, chuột và phím qua DevTools Protocol). Script nằm ngoài kho, thành viên khác **không chạy lại được**.

| Kịch bản | Edge | Chrome |
|---|---|---|
| Chặng 1, chạy lại sau khi có Chặng 2 | 45/45 | 45/45 |
| Chặng 2 | 68/68, ba lượt liền | 68/68 |

Edge chạy với tiện ích tắt. Một lượt Edge Chặng 2 trước đó dừng giữa chừng vì tiến trình Edge không thoát trong 20 giây khi script đóng trình duyệt; không tính là đạt. Nới thời gian chờ lên 90 giây thì ba lượt sau chạy hết.

Kịch bản Chặng 2 gồm: mở bản lưu do **app Chặng 1 thật** ghi, trên cùng địa chỉ và hồ sơ trình duyệt; ba mốc 12, 10, 8 tháng; đổi mục tiêu và hạn; ô nhập sai; xem trước, chốt, tải lại, đóng hẳn rồi mở lại; chỉnh số dư và dự phòng; thử giá khi đã có lộ trình; hai tab; chỉ dùng bàn phím; rộng 1280, 768, 360, 320 px; không gọi ra ngoài; Console không lỗi.

**C. Ca giả lập** (nằm trong B)

| Ca | Cách giả lập |
|---|---|
| Ghi lỗi giữa chừng (thử giá, lộ trình, thiết lập) | Cho `Storage.prototype.setItem` ném lỗi |
| `localStorage` bị chặn từ đầu (Chặng 1) | Cho thuộc tính `window.localStorage` ném lỗi |

Bản lưu hỏng và bản lưu của phiên bản mới hơn chỉ được kiểm ở A, bằng bộ lưu giả.

**D. Người thật kiểm tra**

- **Chặng 1:** một người tự kiểm, 14/14 bước Đạt (mục 5).
- **Chặng 2:** **chưa có ghi nhận.**
- **Thành viên khác chạy lại theo README:** **chưa có kết quả.**

**Chưa kiểm tra:** Firefox, Safari, điện thoại thật, trình đọc màn hình; `localStorage` bị chặn bằng cài đặt thật của trình duyệt; mở lại bản lưu phiên bản 2 bằng app Chặng 1 (theo code Chặng 1, app cũ báo "phiên bản mới hơn" và không ghi đè).

**Thử chèn lỗi Chặng 2** (script ngoài kho): 47 lỗi khác nhau. Lần đầu lọt 1 lỗi (áp nháp cũ vào kế hoạch đã đổi), đã thêm test. Hai lỗi không bị bắt là thay đổi tương đương, không đổi hành vi (đặt tiêu điểm ban đầu).

**Lỗi tìm được khi xem ảnh chụp, đã sửa:** màn So sánh lộ trình mở ra ở cuối trang vì tiêu điểm nằm ở nút Quay lại. Nay tiêu điểm ở tiêu đề và có test.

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
2. **Chốt** cập nhật khoản dự kiến, **giữ nguyên số dư thực tế**. Chỉ ghi giao dịch mới đổi số dư (Chặng 3).
3. **Thiếu dự phòng hoặc thiếu chi phí** phải cảnh báo và được xác nhận. **Từ chối thì giữ nháp.** Đổi giá sau khi cảnh báo hiện thì phải xác nhận cảnh báo mới. Đủ dự phòng thì chốt ngay.
4. **Tải lại** bỏ nháp và mở kế hoạch đã lưu nếu có. Nếu chỉ lưu được trong phiên (`persisted: false`, `source: 'session'`), **giao diện phải báo rõ**.
5. **"Thử khoản chi" tạo khoản mới.** Sửa khoản đã chốt thì cập nhật chính khoản đó, tránh tính hai lần.
6. **Khoản quá hạn chưa trả (G7):**
   - Đã chốt: Chặng 3 sẽ tính **phần còn phải trả** vào dự kiến. Chi tiết ở [roadmap.md](roadmap.md).
   - Hiện tại: `calculateBudget` **báo lỗi** khi gặp khoản chưa bỏ có ngày đến hạn trước `asOf`, và `budget.test.js` đang kiểm tra lỗi này. Bản lưu chứa khoản như vậy bị coi là hỏng và được sao lưu.
   - Chưa triển khai: giao dịch, trả một phần, phần còn phải trả.
7. **Không cần API LLM.** Lời giải thích là mẫu câu điền số do bộ tính trả về. Đặc tả còn nhắc "Giải thích bằng AI"; quyết định này thay cho phần đó.
8. **FNN/MLP** là thử nghiệm riêng để dự báo tổng tiền ăn tuần tới. So với trung vị 4 tuần ghi nhận đầy đủ bằng MAE (VND/tuần), kiểm thử theo thứ tự thời gian, chỉ tích hợp nếu cải thiện ổn định. Tiền trọ, hóa đơn, ngày nhận lương lấy từ dữ liệu đã khai báo.
9. Tiền là **VND nguyên**, mỗi ô nhập từ 0 đến 1.000.000.000, hiển thị đủ chữ số. Ngày lấy từ hồ sơ, không đọc đồng hồ máy.
10. Hồ sơ demo là **hồ sơ riêng**, ngoài Minh và Lan; từ 22/12 đến 31/12/2026, tính cả hai đầu là 10 ngày.
11. **G5:** tiền đã dành cho mục tiêu nằm ngoài số dư, không trừ lần nữa. Khoản dành được lập sau khi nhận thu nhập nên không vào dự kiến kỳ này.
12. **Chốt lộ trình** chỉ lưu phương án dự kiến: không ghi giao dịch, không đổi số dư, không tăng số đã dành.
13. **Dự phòng giữ lại (300.000 đ, so với số dư) và dự phòng mỗi tháng (1.000.000 đ, trừ vào thu nhập) là hai trường riêng.** Sửa quỹ dự phòng trong Thiết lập không đổi lộ trình.
14. **Thiếu tiền ở kỳ hiện tại không trừ vào lộ trình** ở Chặng 2. Khoản mua làm lùi mốc thuộc Chặng 3.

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

### Hạng mục duy nhất làm ngay: kiểm tra tay Chặng 2

**Chuẩn bị**

1. Người giữ bản làm việc commit và push Chặng 2. Người khác kéo nhánh: `git fetch`, `git switch feature/spending-simulation`, `git pull`.
2. Làm theo [README.md](../README.md): `python tools/run_tests.py` (cần 221 đạt, 0 sai), rồi `python tools/serve.py`.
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

| Ngày kiểm | Hệ điều hành | Trình duyệt, phiên bản | Commit | Người kiểm |
|---|---|---|---|---|
| | | | | |

**Điều kiện sang Chặng 3:** bước 1–11 đạt, có thành viên khác chạy được theo README, nhóm đã xem bước 12 và các quyết định cần trước Chặng 3.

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

- Vào mô phỏng từ nút "Thử khoản chi", không thêm mục menu. Menu chỉ hiện mục đã chạy: Tổng quan, Mục tiêu, Thiết lập.
- Một nhãn "Chốt kế hoạch" thay cho "Áp dụng vào kế hoạch". Thêm nút "Hủy, giữ kế hoạch hiện tại" mà ảnh 05 không có.
- Màn So sánh quay về màn thử để chốt. Thanh kéo giá và bằng chứng để Chặng 4.
- Điện thoại: nội dung một cột, thanh dưới cho ba mục chính.
- Ảnh 07 tô màu các lộ trình và ghi "9 triệu đ". App dùng nền trung tính kèm chữ "Đúng hạn"/"Muộn 2 tháng", và ghi đủ `9.000.000 đ`.
- Ảnh 05 có màn Thiết lập kế hoạch với hồ sơ và "Mục tiêu: Giữ tiền cho chi phí tháng". Chặng 2 chỉ làm số dư và dự phòng.

### Việc sau đó, theo thứ tự

1. **Chặng 3 · Giao dịch:** sổ giao dịch, trả một phần, khoản quá hạn (G7), xác nhận tiết kiệm, khoản mua làm lùi mốc mục tiêu. FS-04, FS-06. Xong chặng này là đủ hai luồng lõi.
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
| ☐ | Có cho nhập tên khoản muốn mua không (ảnh 05 không có ô này) | Đã làm: không nhập, tự đặt "Khoản muốn mua" kèm số | Nhóm xác nhận |
| ☐ | Có cho thử giá tiền trọ, tiền ăn không | Đã làm: không có nút sửa ở hai khoản này | Nhóm xác nhận |
| ☐ | Ngày nhận thu nhập: docs chưa có nên "Tháng 1" là kỳ thu nhập đầu tiên sau khi chốt, không gắn ngày lịch | Giữ kỳ tương đối | Chặng 3 |
| ☐ | Có cho sửa thu nhập, chi thiết yếu, khoản tùy chọn và mức giảm không. Nếu có, cần quy tắc chia phần giảm khi hạn khác 8 tháng | Chỉ dùng ba phương án của ví dụ mua xe | Chặng 3 |
| ☐ | Ví dụ mua xe (thu nhập 12.000.000) nằm chung hồ sơ demo 4.000.000, lưu riêng trong `plan.goal` | Giữ chung; hai bộ số không cộng vào nhau | Trước khi demo |
| ☐ | G6: trả vượt dự kiến | Còn phải trả = 0, số dư giảm đủ số thật | Chặng 3 |
| ☐ | G8: "tiền ăn" để dự báo gồm những gì | Ăn cơ bản và ăn ngoài | ML |
| ☐ | Ngưỡng "giảm sai số ổn định" của FNN | MAE giảm ≥ 10%, thắng ≥ 4/5 đoạn thời gian, giữ với 5 seed; chốt trước khi xem kết quả | ML |
| ☐ | Ngưỡng vàng của thử ngân sách 7 ngày (ảnh 06 tô vàng dù đúng nhịp) | Xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức | Chặng 5 |
| ☐ | Ngưỡng "sắp cần mua"; quỹ nhóm 5.000.000 và phần góp 2.000.000 có cùng phạm vi không | Coi là hai quỹ; ngưỡng chưa có | Chặng 6 |
| ☐ | Hạn nộp chính thức | Chưa có. Nếu gấp, cắt từ Chặng 4 và giữ Chặng 1–3 | Sớm nhất có thể |
