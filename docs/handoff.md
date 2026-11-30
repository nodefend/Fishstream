# Bàn giao Fishstream

Đối chiếu ngày 30/11/2026 với mã ở commit `a942348`. Nếu code đã đổi sau mốc đó, tin code và test, rồi cập nhật tệp này.

Fishstream cho người dùng thấy hậu quả của một khoản chi **trước khi** chi và tìm lộ trình đạt mục tiêu tiết kiệm. Đặc tả: [product-spec.md](product-spec.md). Giao diện: [ui-reference.md](design/ui-reference.md).

## 1. Mốc bàn giao

| | |
|---|---|
| Remote | `https://github.com/nodefend/Fishstream.git` |
| Nhánh | `feature/spending-simulation` |
| Mã đã kiểm chứng | `a942348` Complete Fishstream stage 1 simulation flow (đã có trên remote) |
| `main` | `f6dd076`, chỉ có tài liệu |
| Sau `a942348` | Cập nhật `docs/handoff.md` và thêm `.gitignore`; cần commit và push để người khác thấy |

**Đang ở:** Chặng 1 (thử giá). Bộ tính, store, lưu `localStorage` và giao diện đã triển khai. **Còn thiếu kiểm tra tay do người thật làm** (mục 5).

| Phần | Tệp | Trạng thái |
|---|---|---|
| Bộ tính | `src/core/` | Đã triển khai; có test tự động |
| Mô phỏng (nháp) | `src/simulation/draft.js` | Đã triển khai; có test tự động |
| Store: thử, hủy, xác nhận, chốt | `src/app/store.js` | Đã triển khai; có test tự động |
| Lưu `localStorage` | `src/storage/localStore.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động |
| Giao diện: Tổng quan, Thử khoản chi, So sánh, xác nhận Chốt | `index.html`, `src/main.js`, `src/styles.css`, `src/ui/` | Đã triển khai; test tự động và thao tác trình duyệt tự động. Chưa có người kiểm tra tay |
| Mẫu câu giải thích | `src/explain/templates.js` | Đã triển khai; kiểm qua test giao diện |
| Mục tiêu, giao dịch, thực đơn, kho, nhóm, ML | – | **Chưa làm** |

**Chỉ thấy trong code, chưa có test riêng**

- `startEditTrial` mở được cả khoản có sẵn (tiền trọ, tiền ăn). Giao diện chỉ hiện nút "Sửa giá" ở khoản thêm từ thử giá.
- `startNewTrial` không kiểm tra tên rỗng; store chưa có hàm đổi tên. Giao diện tự đặt "Khoản muốn mua", "Khoản muốn mua 2"…
- Mã khoản dùng `crypto.randomUUID()`: có trên `127.0.0.1` và HTTPS, không có khi mở bằng địa chỉ LAN qua HTTP (ví dụ thử bằng điện thoại cùng mạng).
- Kiểm tra xung đột giữa hai tab là đọc rồi ghi liền nhau, không có khóa.

**Lỗi hiển thị đã thấy, chưa sửa:** ở màn hẹp, chữ "đ" đôi khi rớt xuống dòng sau số.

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
| `src/simulation/draft.js` | Tạo/sửa nháp, kế hoạch ứng viên, so mức chênh |
| `src/app/store.js` | Cửa duy nhất để giao diện đọc trạng thái và gọi hành động |
| `src/storage/localStore.js` | Khóa `fishstream:v1:<hồ sơ>:<ngày mốc>`, `schemaVersion: 1` |
| `src/data/sample-student.js` | Hồ sơ demo |
| `index.html`, `src/main.js`, `src/styles.css` | Trang app |
| `src/ui/app.js` | Nối các màn hình với store |
| `src/ui/overview.js`, `simulator.js`, `compare.js`, `confirm.js`, `dom.js` | Màn hình và hàm dựng DOM |
| `src/explain/templates.js` | Câu chữ điền số từ bộ tính và store |
| `tests/run.js`, `tests/*.test.js` | Bộ test; tệp test mới phải thêm vào `run.js` |
| `tools/serve.py`, `tools/run_tests.py` | Máy chủ cục bộ, chạy test |

### Kết quả đã kiểm chứng

Môi trường: Windows, Python 3.11.3, Edge 157, Chrome 158, đều chạy ẩn.

**A. Test tự động** (`python tools/run_tests.py`, trong kho): **122 đạt, 0 sai**, mã thoát 0.

- 54 test tiền, ngày, bộ tính, nháp.
- 42 test store với bộ lưu giả.
- 2 test tải lại trang thật (iframe, `localStorage` thật, gọi thẳng hàm store).
- 24 test giao diện: DOM thật với bộ lưu giả, thao tác bằng `click()`, sự kiện `input` và `close()` từ mã. Không phải chuột và phím thật.

**B. Thao tác trình duyệt tự động** (app thật, chuột và phím do trình duyệt phát ra qua DevTools Protocol): **45/45 bước đạt trên Edge và 45/45 trên Chrome**, chạy lại trên `a942348`. Edge chạy với tiện ích tắt. Script nằm ngoài kho (thư mục tạm của phiên làm việc), nên thành viên khác **không chạy lại được**.

Các bước gồm: Tổng quan; giá sai khóa Chốt; thử 800.000 và 1.200.000; So sánh; cảnh báo, từ chối, đồng ý; Hủy và Escape; chốt chỉ bằng bàn phím; tải lại; đóng hẳn trình duyệt rồi mở lại; sửa khoản đã chốt; hai tab thật gây conflict; rộng 1280, 768, 360, 320 px không cuộn ngang; không gọi ra ngoài máy chủ cục bộ; Console không có lỗi.

**C. Ca giả lập** (nằm trong B, nhưng lỗi được tạo bằng cách sửa hành vi trình duyệt)

| Ca | Cách giả lập |
|---|---|
| Ghi lỗi giữa chừng (`persisted: false`) | Cho `Storage.prototype.setItem` ném lỗi |
| `localStorage` bị chặn từ đầu | Cho thuộc tính `window.localStorage` ném lỗi |

Dữ liệu lưu bị hỏng và dữ liệu của bản mới hơn chỉ được kiểm ở A, bằng bộ lưu giả.

**D. Người thật kiểm tra:** **chưa có ghi nhận nào.** Chưa có thành viên nào được ghi nhận là đã chạy lại theo README.

**Chưa kiểm tra:** Firefox, Safari, điện thoại thật, trình đọc màn hình; `localStorage` bị chặn bằng cài đặt thật của trình duyệt.

**Thử chèn lỗi** (phiên trước, không chạy lại, script ngoài kho): 12 lỗi ở bộ tính/nháp và 17 lỗi ở store/lưu đều bị bắt. Với giao diện, 13 lỗi: lần đầu lọt 1 lỗi ở nút "Tải bản mới", sau khi thêm test thì lỗi đó bị bắt.

### Sự cố: trang trống trên Edge (quan sát một lần, chưa rõ nguyên nhân)

- **Đã thấy:** trong một lượt thao tác tự động trên Edge (tiện ích tắt), HTML đã tới nhưng `#app` rỗng. Chỉ quan sát **một lần**.
- **Đã thử:** 280 lần tải (bốn lượt 40 lần và hai lượt 60 lần) không gặp lại.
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

| Ca | Tổng dự kiến | Mỗi ngày | Kết quả phải giữ | Tự động (A, B) | Người thật |
|---|---:|---:|---|---|---|
| Kế hoạch gốc | 3.000.000 đ | **70.000 đ** | Đủ dự phòng, 2 khoản | Đạt | Chưa chạy |
| Thử 800.000 đ | 3.800.000 đ (nháp) | 0 đ | **Thiếu 100.000 đ** để giữ đủ dự phòng; chi phí vẫn đủ | Đạt | Chưa chạy |
| Thử 1.200.000 đ | 4.200.000 đ (nháp) | 0 đ | **Thiếu 200.000 đ** để trả chi phí; cần **tổng cộng 500.000 đ** để vừa trả chi phí vừa giữ dự phòng | Đạt | Chưa chạy |
| Hủy khi đang thử | Như trước khi thử | Như trước | Không ghi gì vào bộ lưu | Đạt | Chưa chạy |
| Từ chối cảnh báo | Như trước khi thử | Như trước | Còn nháp, chưa lưu | Đạt | Chưa chạy |
| Chốt 800.000 đ rồi tải lại | **3.800.000 đ** | 0 đ | 3 khoản, `source: 'saved'` | Đạt | Chưa chạy |
| Sửa khoản đã chốt 800.000 → 1.200.000 đ | **4.200.000 đ** | 0 đ | **Vẫn 3 khoản**, không phải 5.000.000 đ | Đạt | Chưa chạy |

## 5. Việc tiếp theo

### Hạng mục duy nhất làm ngay: kiểm tra tay Chặng 1 và ghi kết quả

**Người làm:** một thành viên không viết phần giao diện.

**Đọc:** [README.md](../README.md), mục 3 và 4 của tệp này, ảnh [04](design/04-tong-quan-desktop.png) và [05](design/05-thiet-lap-va-thu-gia.png).

**Chuẩn bị**

1. Kéo nhánh: `git fetch`, `git switch feature/spending-simulation`, `git pull`.
2. Làm theo README: `python tools/run_tests.py` (cần 122 đạt, 0 sai).
3. `python tools/serve.py`, mở `http://127.0.0.1:8000/` bằng Edge hoặc Chrome, mở DevTools. Nếu trang có dữ liệu cũ thì xóa dữ liệu trang.

Vướng bước nào trong README thì ghi lại bước đó.

**Các bước kiểm tra** (ghi Đạt / Sai / Chưa chạy)

| # | Thao tác | Cần thấy | Kết quả | Ghi chú |
|---|---|---|---|---|
| 1 | Mở app | 4.000.000 đ, 3.000.000 đ, dự phòng 300.000 đ, 70.000 đ/ngày | Chưa chạy | |
| 2 | Thử khoản chi: để trống, rồi nhập `abc` | Có lỗi, nút Chốt bị khóa, không còn kết quả cũ | Chưa chạy | |
| 3 | Nhập 800.000 | Hai kế hoạch cạnh nhau; thiếu 100.000 đ dự phòng | Chưa chạy | |
| 4 | So sánh, quay lại, nhập 1.200.000, So sánh lần nữa | Thiếu 200.000 đ chi phí, tổng cộng 500.000 đ | Chưa chạy | |
| 5 | Hủy; thử lại 800.000 rồi nhấn Escape | Cả hai lần về 3.000.000 đ, 70.000 đ/ngày | Chưa chạy | |
| 6 | Thử 800.000, Chốt, từ chối cảnh báo | Còn nháp, chưa lưu | Chưa chạy | |
| 7 | Đổi 1.200.000, Chốt; từ chối; đổi lại 800.000, Chốt, đồng ý | Mỗi giá có cảnh báo đúng; chốt 800.000 | Chưa chạy | |
| 8 | Tải lại, rồi đóng hẳn trình duyệt và mở lại | Dự kiến 3.800.000 đ, số dư 4.000.000 đ | Chưa chạy | |
| 9 | Đang thử một giá thì tải lại | Mất nháp, giữ kế hoạch đã lưu | Chưa chạy | |
| 10 | Sửa giá khoản đã chốt thành 1.200.000, đồng ý | 4.200.000 đ, vẫn 3 khoản | Chưa chạy | |
| 11 | Mở hai tab; chốt ở một tab rồi chốt ở tab kia | Tab sau báo kế hoạch đã thay đổi, tải được bản mới | Chưa chạy | |
| 12 | Làm lại luồng chỉ bằng bàn phím | Thấy rõ tiêu điểm, không lọt khỏi hộp thoại | Chưa chạy | |
| 13 | Thu màn hình còn khoảng 360 px (chế độ thiết bị) | Không cuộn ngang; màu trạng thái có chữ đi kèm | Chưa chạy | |
| 14 | So bố cục với ảnh 04 và 05 | Ghi các chỗ lệch cần sửa | Chưa chạy | |

**Ghi kết quả:** điền bảng trên và cột "Người thật" ở mục 4, rồi commit tệp này. Với mỗi lỗi, ghi bước tái hiện.

| Ngày kiểm | Hệ điều hành | Trình duyệt, phiên bản | Commit | Người kiểm |
|---|---|---|---|---|
| | | | | |

**Điều kiện sang Chặng 2:** bước 1–13 đạt (lỗi tìm được đã sửa và chạy lại), người kiểm chạy được theo README, và nhóm đã xem các chỗ lệch ở bước 14.

### Cách xử lý chỗ ảnh và đặc tả lệch nhau

Đã áp dụng ở giao diện Chặng 1; nhóm đổi được.

- Vào mô phỏng từ nút "Thử khoản chi", không thêm mục menu. Menu chỉ hiện mục đã chạy; chưa có "Tạo mục tiêu".
- Một nhãn "Chốt kế hoạch" thay cho "Áp dụng vào kế hoạch". Thêm nút "Hủy, giữ kế hoạch hiện tại" mà ảnh 05 không có.
- Màn So sánh quay về màn thử để chốt. Thanh kéo giá và bằng chứng để Chặng 4.
- Điện thoại: nội dung một cột, menu ở đầu màn hình. Thanh dưới cho mục chính làm khi có từ hai mục trở lên.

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

| ☐ | Quyết định | Hiện trạng hoặc mặc định tạm | Cần trước |
|---|---|---|---|
| ☐ | Màn So sánh hiện những giá nào | Đã làm: kế hoạch đang dùng và các giá đã bấm "So sánh phương án" trong lần thử đó | Kết thúc Chặng 1 |
| ☐ | Có cho nhập tên khoản muốn mua không (ảnh 05 không có ô này) | Đã làm: không nhập, tự đặt "Khoản muốn mua" kèm số | Kết thúc Chặng 1 |
| ☐ | Có cho thử giá tiền trọ, tiền ăn không | Đã làm: không có nút sửa ở hai khoản này | Kết thúc Chặng 1 |
| ☐ | G5: tiền đã dành nằm ngoài số dư; khoản dành vào dự kiến sau khi nhận thu nhập | Đồng ý cả hai | Chặng 2–3 |
| ☐ | G6: trả vượt dự kiến | Còn phải trả = 0, số dư giảm đủ số thật | Chặng 3 |
| ☐ | G8: "tiền ăn" để dự báo gồm những gì | Ăn cơ bản và ăn ngoài | ML |
| ☐ | Ngưỡng "giảm sai số ổn định" của FNN | MAE giảm ≥ 10%, thắng ≥ 4/5 đoạn thời gian, giữ với 5 seed; chốt trước khi xem kết quả | ML |
| ☐ | Ngưỡng vàng của thử ngân sách 7 ngày (ảnh 06 tô vàng dù đúng nhịp) | Xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức | Chặng 5 |
| ☐ | Ngưỡng "sắp cần mua"; quỹ nhóm 5.000.000 và phần góp 2.000.000 có cùng phạm vi không | Coi là hai quỹ; ngưỡng chưa có | Chặng 6 |
| ☐ | Hạn nộp chính thức | Chưa có. Nếu gấp, cắt từ Chặng 4 và giữ Chặng 1–3 | Sớm nhất có thể |
