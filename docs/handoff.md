# Bàn giao Fishstream

Đối chiếu với code và test ngày 30/11/2026. Nếu code đã đổi sau mốc ở mục 1, tin code và test, rồi cập nhật tệp này.

Fishstream cho người dùng thấy hậu quả của một khoản chi **trước khi** chi và tìm lộ trình đạt mục tiêu tiết kiệm. Đặc tả: [product-spec.md](product-spec.md). Giao diện: [ui-reference.md](design/ui-reference.md).

## 1. Mốc bàn giao

> **Đọc trước:** store, lưu trữ và test của chúng **chưa được commit**. Clone từ remote lúc này chỉ có bộ tính, chạy ra 54 test thay vì 98. Người đang giữ bản làm việc cần commit và push các tệp dưới đây trước khi người khác tiếp tục.

| | |
|---|---|
| Remote | `https://github.com/nodefend/Fishstream.git` |
| Nhánh | `feature/spending-simulation`, trùng với remote |
| Commit đang kiểm tra | `0f25908` Implement spending simulation engine and tests |
| `main` | `f6dd076`, chỉ có tài liệu |
| Bản đã kiểm chứng | `0f25908` **cộng** các thay đổi chưa commit dưới đây |

**Thay đổi chưa commit**

- Sửa: `src/core/budget.js` (một chú thích và câu báo lỗi, không đổi công thức), `tests/run.js`
- Mới: `src/app/store.js`, `src/storage/localStore.js`, `tests/store.test.js`, `tests/reload.test.js`, `tests/reload-page.html`, `tests/fake-storage.js`, `tests/acceptance-cases.js`, `docs/roadmap.md`, `docs/handoff.md`
- **Không commit:** `tools/__pycache__/` (tệp sinh tự động; kho chưa có `.gitignore`)

**Đang ở:** Chặng 1 (thử giá). Bộ tính, store và lưu trữ đã xong; còn giao diện.

| Phần | Tệp | Trạng thái |
|---|---|---|
| Bộ tính | `src/core/` | **Đã kiểm chứng** bằng test trong Edge |
| Mô phỏng (nháp) | `src/simulation/draft.js` | **Đã kiểm chứng** bằng test trong Edge |
| Store: thử, hủy, xác nhận, chốt | `src/app/store.js` | **Đã kiểm chứng** bằng test, trừ các điểm bên dưới |
| Lưu trữ | `src/storage/localStore.js` | **Đã kiểm chứng:** bộ lưu giả, và `localStorage` thật khi tải lại trang |
| Giao diện | – | **Chưa làm.** Chưa có `index.html`, `src/main.js`, `src/styles.css`, `src/ui/` |
| Mẫu câu giải thích | – | **Chưa làm.** Chưa có `src/explain/` |
| Mục tiêu, giao dịch, thực đơn, kho, nhóm, ML | – | **Chưa làm** |

**Chỉ thấy trong code, chưa có test riêng**

- `startEditTrial` mở được cả khoản có sẵn (tiền trọ, tiền ăn), không chỉ khoản đã chốt từ thử giá.
- `startNewTrial` không kiểm tra tên rỗng; store chưa có hàm đổi tên khoản đang thử.
- `reload()` khi kế hoạch chỉ ở trong phiên sẽ bỏ kế hoạch đó và đọc lại bản đã lưu.
- Mã khoản dùng `crypto.randomUUID()`: có trên `127.0.0.1` và HTTPS, không có khi mở bằng địa chỉ LAN qua HTTP.
- Kiểm tra xung đột giữa hai tab là đọc rồi ghi liền nhau, không có khóa.

## 2. Cách chạy và kiểm tra

Cần Python 3 và Edge hoặc Chrome. Không cần Node hay cài thư viện. Chạy ở thư mục gốc của kho.

```powershell
python tools/run_tests.py    # chạy toàn bộ test; mã thoát 0 đạt, 1 có test sai, 2 không chạy được
python tools/serve.py        # máy chủ cục bộ, cổng 8000; thêm số để đổi cổng
```

- **Trang test:** `http://127.0.0.1:8000/tests/`
- **Trang app:** chưa có. `/` hiện chỉ liệt kê thư mục; `/index.html` và `/src/main.js` trả 404.
- Không mở bằng `file://`, vì ES module không chạy ở đó.

| Tệp chính | Vai trò |
|---|---|
| `src/core/budget.js`, `money.js`, `dates.js`, `types.js` | Công thức, đọc/ghi VND, ngày UTC, kiểu dữ liệu |
| `src/simulation/draft.js` | Tạo/sửa nháp, kế hoạch ứng viên, so mức chênh. Không sửa kế hoạch |
| `src/app/store.js` | Cửa duy nhất để giao diện đọc trạng thái và gọi hành động |
| `src/storage/localStore.js` | Khóa `fishstream:v1:<hồ sơ>:<ngày mốc>`, `schemaVersion: 1` |
| `src/data/sample-student.js` | Hồ sơ demo |
| `tests/run.js` | Danh sách tệp test; tệp test mới phải thêm vào đây |

### Kết quả thực tế, 30/11/2026, Python 3.11.3, Windows, Edge ẩn

| Kiểm tra | Kết quả |
|---|---|
| `python tools/run_tests.py` trên bản làm việc | **98 đạt, 0 sai**, mã thoát 0 |
| Cùng lệnh trên bản xuất từ commit `0f25908` | 54 đạt, 0 sai |
| Máy chủ trả `/tests/` và `store.js` đúng kiểu nội dung | Đạt |
| Chèn lỗi vào bản sao để thử bộ test (phiên trước, không chạy lại) | 12 lỗi ở bộ tính/nháp/tiền và 17 lỗi ở store/lưu đều bị bắt. Script không nằm trong kho |

**Test bộ tính và store:** 54 test tiền/ngày/bộ tính/nháp, 42 test store với bộ lưu giả, 2 test tải lại trang thật (iframe, `localStorage` thật, gọi thẳng hàm store).

**Thao tác trên giao diện thật: chưa có, vì chưa có giao diện.** Hai test tải lại không thay cho việc này.

**Chưa kiểm tra:** đóng hẳn rồi mở lại trình duyệt; Chrome, Firefox, Safari, điện thoại; hai tab thật (mới giả lập bằng hai store chung bộ lưu); bàn phím và trình đọc màn hình.

## 3. Quy tắc nghiệp vụ đã chốt

1. **Thử** chỉ đổi bản nháp trong bộ nhớ. **Hủy** quay về kế hoạch đang dùng: bản đã lưu, hoặc bản chỉ có trong phiên, hoặc hồ sơ mẫu. Nếu tab khác đã lưu bản mới thì hủy sẽ mở bản đó, trừ khi kế hoạch đang dùng chỉ ở trong phiên.
2. **Chốt** cập nhật khoản dự kiến, **giữ nguyên số dư thực tế**. Chỉ ghi giao dịch mới đổi số dư (Chặng 3).
3. **Thiếu dự phòng hoặc thiếu chi phí** phải cảnh báo và được xác nhận. **Từ chối thì giữ nháp.** Đổi giá sau khi cảnh báo hiện thì phải xác nhận cảnh báo mới. Đủ dự phòng thì chốt ngay.
4. **Tải lại** bỏ nháp và mở kế hoạch đã lưu nếu có. Nếu chỉ lưu được trong phiên (`persisted: false`, `source: 'session'`, thường kèm `notice: 'session_only'`, riêng dữ liệu bản mới hơn là `newer_data`), **giao diện phải báo rõ**.
5. **"Thử khoản chi" tạo khoản mới.** Sửa khoản đã chốt thì cập nhật chính khoản đó, tránh tính hai lần.
6. **Khoản quá hạn chưa trả (G7):**
   - Đã chốt: Chặng 3 sẽ tính **phần còn phải trả** vào dự kiến. Chi tiết ở [roadmap.md](roadmap.md).
   - Hiện tại: `calculateBudget` **báo lỗi** khi gặp khoản chưa bỏ có ngày đến hạn trước `asOf`, và `budget.test.js` đang kiểm tra lỗi này. Bản lưu chứa khoản như vậy bị coi là hỏng và được sao lưu.
   - Chưa triển khai: giao dịch, trả một phần, phần còn phải trả.
7. **Không cần API LLM.** Lời giải thích là mẫu câu điền số do bộ tính trả về. Đặc tả còn nhắc "Giải thích bằng AI"; quyết định này thay cho phần đó.
8. **FNN/MLP** là thử nghiệm riêng để dự báo tổng tiền ăn tuần tới. So với trung vị 4 tuần ghi nhận đầy đủ bằng MAE (VND/tuần), kiểm thử theo thứ tự thời gian, chỉ tích hợp nếu cải thiện ổn định. Tiền trọ, hóa đơn, ngày nhận lương lấy từ dữ liệu đã khai báo.
9. Tiền là **VND nguyên**, mỗi ô nhập từ 0 đến 1.000.000.000, hiển thị đủ chữ số. Ngày lấy từ hồ sơ, không đọc đồng hồ máy.
10. Hồ sơ demo là **hồ sơ riêng**, ngoài Minh và Lan; từ 22/12 đến 31/12/2026, tính cả hai đầu là 10 ngày.

Công thức (B số dư, E dự kiến, R dự phòng, D số ngày):

```text
mức mỗi ngày  = max(0, ⌊(B − E − R) / D⌋)
thiếu chi phí = max(0, E − B)
thiếu tổng    = max(0, E + R − B)      đã gồm thiếu chi phí
ok: B−E ≥ R   |   short_reserve: 0 ≤ B−E < R   |   short_cost: B−E < 0
```

**Ranh giới code:** `core` không đụng DOM, lưu trữ hay đồng hồ. Giao diện không tự tính tiền và không gọi `localStorage`; mọi thao tác đi qua store.

## 4. Ca nghiệm thu cần giữ

Hồ sơ mẫu: số dư 4.000.000 đ, dự kiến 3.000.000 đ (tiền trọ 2.000.000, ăn và sinh hoạt 1.000.000), dự phòng 300.000 đ, còn 10 ngày. **Số dư thực tế là 4.000.000 đ ở mọi ca.**

| Ca | Tổng dự kiến | Mỗi ngày | Kết quả phải giữ | Test |
|---|---:|---:|---|---|
| Kế hoạch gốc | 3.000.000 đ | **70.000 đ** | Đủ dự phòng, 2 khoản | Đạt |
| Thử 800.000 đ | 3.800.000 đ (nháp) | 0 đ | **Thiếu 100.000 đ** để giữ đủ dự phòng; chi phí vẫn đủ | Đạt |
| Thử 1.200.000 đ | 4.200.000 đ (nháp) | 0 đ | **Thiếu 200.000 đ** để trả chi phí; cần **tổng cộng 500.000 đ** để vừa trả chi phí vừa giữ dự phòng | Đạt |
| Hủy khi đang thử | Như trước khi thử | Như trước | Không ghi gì vào bộ lưu | Đạt |
| Từ chối cảnh báo | Như trước khi thử | Như trước | Còn nháp, chưa lưu | Đạt |
| Chốt 800.000 đ rồi tải lại | **3.800.000 đ** | 0 đ | 3 khoản, `source: 'saved'` | Đạt |
| Sửa khoản đã chốt 800.000 → 1.200.000 đ | **4.200.000 đ** | 0 đ | **Vẫn 3 khoản**, không phải 5.000.000 đ | Đạt |

"Đạt" là ở test bộ tính/store. Chưa ca nào được xác nhận trên giao diện.

## 5. Việc tiếp theo

### Hạng mục duy nhất làm ngay: dựng giao diện thử giá và nối với store

**Điều kiện bắt đầu:** có đủ thay đổi ở mục 1 và `python tools/run_tests.py` báo 98 đạt.

**Đọc:** `src/app/store.js`, `src/core/types.js`, `src/core/money.js` (`formatVnd`), `tests/store.test.js`, `tests/acceptance-cases.js`, ảnh `docs/design/04-tong-quan-desktop.png` và `05-thiet-lap-va-thu-gia.png`.

**Tạo:** `index.html`, `src/main.js`, `src/styles.css`, `src/ui/` (overview, simulator, compare, dialog), `src/explain/templates.js`, `tests/ui.test.js` (thêm vào `tests/run.js`), `README.md`.

**Màn hình và hành vi cần nối**

| Màn hình | Nối với store | Cần có |
|---|---|---|
| Tổng quan (ảnh 04) | `getState()`, `subscribe()` | Số dư, dự kiến, dự phòng, mức mỗi ngày, danh sách khoản, "Xem cách tính", nhãn "Dữ liệu minh họa" |
| Nút "Thử khoản chi" | `startNewTrial({name})` | Mở màn thử |
| Nút sửa ở khoản đã chốt | `startEditTrial(itemId)` | Mở đúng khoản đó; xử lý `draft_in_progress`, `item_unavailable` |
| Thử phương án (ảnh 05 giữa) | `changePrice(chuỗi)` | Kết quả `trial.evaluation`, mức chênh, câu giải thích. Khi có `trial.priceError` (`empty`, `format`, `too_large`): ẩn kết quả cũ, khóa nút chốt |
| Chốt | `requestCommit()` | `committed` thì về Tổng quan; `needs_confirmation` thì mở hộp xác nhận. Ghi rõ "chưa trừ số dư" |
| Hộp xác nhận | `confirmCommit(cảnh báo)`, `rejectCommit()` | Truyền lại đúng đối tượng cảnh báo đã hiện. Nói rõ 500.000 là tổng, đã gồm 200.000 |
| Hủy, Escape, đóng bảng | `cancelTrial()` | Ở hộp xác nhận, Escape là từ chối và giữ nháp |
| So sánh (ảnh 05 phải) | **Store chưa có hàm** | Cần thêm hàm chỉ đọc, dùng `setPrice` + `evaluateDraft`, không đổi nháp |
| Thông báo | `notice`, `persisted` | `session_only`, `corrupt_data`, `newer_data`, `changed_elsewhere` |
| Xung đột | `conflict` → `reload()` | Báo rằng tải lại sẽ bỏ nháp |

**Điều kiện nghiệm thu**

1. 98 test cũ vẫn đạt, và `ui.test.js` đi qua đủ các ca ở mục 4 bằng thao tác trên màn hình.
2. Mọi số và câu chữ lấy từ kết quả bộ tính. Giá sai không để lại kết quả cũ.
3. Chỉ dùng bàn phím vẫn đi hết luồng; hộp thoại giữ tiêu điểm và trả lại khi đóng; kết quả có `aria-live`.
4. Rộng 360 px và 1280 px không cuộn ngang; mỗi màu trạng thái có chữ đi kèm. Đối chiếu ảnh 04, 05.
5. Không có yêu cầu mạng ra ngoài máy chủ cục bộ.

**Điều kiện sang Chặng 2:** đạt đủ 5 điểm trên; một người thao tác tay trọn luồng thử → so sánh → hủy, rồi thử → cảnh báo → từ chối → đồng ý → tải lại → sửa khoản trên Edge hoặc Chrome, gồm cả đóng hẳn và mở lại trình duyệt; người không viết phần này chạy lại được theo README.

### Cách xử lý chỗ ảnh và đặc tả lệch nhau

Đây là đề xuất đã dùng khi lập kế hoạch; nhóm đổi được.

- Vào mô phỏng từ nút "Thử khoản chi", không thêm mục menu. Menu chỉ hiện mục đã chạy; ẩn "Tạo mục tiêu" đến Chặng 2.
- Một nhãn "Chốt kế hoạch" thay cho "Áp dụng vào kế hoạch". Thêm nút "Hủy, giữ kế hoạch hiện tại" mà ảnh 05 không có.
- Màn So sánh quay về màn thử để chốt. Thanh kéo giá và bằng chứng để Chặng 4.
- Điện thoại: thanh dưới cho mục chính, đầu màn hình cho tác vụ con.

### Việc sau đó, theo thứ tự

1. **Chặng 2 · Mục tiêu:** lộ trình 12/10/8 tháng (ví dụ mua xe 30.000.000 đ), chốt lộ trình, thiết lập số dư và dự phòng. FS-01, FS-02, FS-04.
2. **Chặng 3 · Giao dịch:** sổ giao dịch, trả một phần, khoản quá hạn (G7), xác nhận tiết kiệm, khoản mua làm lùi mốc mục tiêu. FS-04, FS-06. Xong chặng này là đủ hai luồng lõi.
3. **Chặng 4 · Mô phỏng đầy đủ:** dòng tiền theo ngày, hoãn mua, giảm chi, thu nhập trễ, khoản lặp và bằng chứng, Minh/Lan, làm quen. FS-01, FS-02, FS-03, FS-05, FS-12.
4. **Chặng 5 · Cá nhân:** thực đơn, thử ngân sách 7 ngày, tái tính. FS-07, FS-11, FS-12.
5. **Chặng 6 · Nhóm trên một máy:** kho, danh sách mua, chia chi phí, vai trò. FS-08, FS-09, FS-10. Vai trò ở chặng này chưa phải bảo mật.
6. **Chặng 7 · Nhiều máy:** tài khoản, quyền thật, đồng bộ. Lần đầu cần backend.
7. **Chặng 8 · Mở rộng:** xuất báo cáo (FR-14), thông báo, quét hóa đơn, nguồn giá, nghiên cứu MPC, hướng kết nối MoMo.
8. **Song song từ khi có định dạng giao dịch ở Chặng 3 · ML:** trung vị 4 tuần và FNN/MLP. Lịch sử mẫu theo đặc tả cho tối đa 8 mẫu và là dữ liệu giả, chưa đủ để kết luận.

### Quyết định còn mở

| ☐ | Quyết định | Mặc định tạm | Cần trước |
|---|---|---|---|
| ☐ | Màn So sánh hiện những giá nào | Kế hoạch hiện tại, giá đang thử, 800.000 và 1.200.000 | Giao diện Chặng 1 |
| ☐ | Có cho nhập tên khoản muốn mua không (ảnh 05 không có ô này) | Nhập khi mở, mặc định "Khoản muốn mua" | Giao diện Chặng 1 |
| ☐ | Có cho thử giá tiền trọ, tiền ăn không | Giao diện chỉ hiện nút sửa ở khoản thêm từ thử giá | Giao diện Chặng 1 |
| ☐ | G5: tiền đã dành nằm ngoài số dư; khoản dành vào dự kiến sau khi nhận thu nhập | Đồng ý cả hai | Chặng 2–3 |
| ☐ | G6: trả vượt dự kiến | Còn phải trả = 0, số dư giảm đủ số thật | Chặng 3 |
| ☐ | G8: "tiền ăn" để dự báo gồm những gì | Ăn cơ bản và ăn ngoài | ML |
| ☐ | Ngưỡng "giảm sai số ổn định" của FNN | MAE giảm ≥ 10%, thắng ≥ 4/5 đoạn thời gian, giữ với 5 seed; chốt trước khi xem kết quả | ML |
| ☐ | Ngưỡng vàng của thử ngân sách 7 ngày (ảnh 06 tô vàng dù đúng nhịp) | Xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức | Chặng 5 |
| ☐ | Ngưỡng "sắp cần mua"; quỹ nhóm 5.000.000 và phần góp 2.000.000 có cùng phạm vi không | Coi là hai quỹ; ngưỡng chưa có | Chặng 6 |
| ☐ | Hạn nộp chính thức | Chưa có. Nếu gấp, cắt từ Chặng 4 và giữ Chặng 1–3 | Sớm nhất có thể |
