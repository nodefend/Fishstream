# Kế hoạch tổng thể và bảng công việc (khôi phục)

> Phần khôi phục ghi lại kế hoạch lịch sử, có cập nhật phạm vi triển khai ở mục 2 và thứ tự công việc ở mục 4. Áp dụng các quyết định này cùng [đặc tả](product-spec.md#trợ-lý-ai-tài-chính) và đối chiếu tiến độ theo [handoff.md](handoff.md), mã và kết quả kiểm thử.

## Cập nhật phạm vi trợ lý AI

- **FS-03 và FS-12.** Bản demo dùng Naive Bayes chạy trong trình duyệt để nhận diện yêu cầu mô phỏng khoản mua bằng tiếng Việt và mở bản nháp. Bộ tính JavaScript kiểm tra số tiền và ràng buộc ngân sách. Người dùng xác nhận trước khi lưu kế hoạch hoặc ghi giao dịch. **Trạng thái 02/12/2026:** mã trợ lý chưa có trong kho, chờ ghép bản vá riêng.
- **Việc 5.1 và 5.3.** Lập thực đơn theo ngân sách tháng, sở thích và món cần tránh. Cho xem trước đề xuất đổi món và xếp lại các bữa chưa thực hiện. Dùng ca 3.000.000 đ cho 30 ngày và ca đã chi 1.200.000 đ, còn 1.800.000 đ trong đặc tả.
- **ML.1–ML.3.** Kiểm thử dự báo tiền ăn tuần tới trước. Dự báo chi tháng tới là hạng mục mở rộng có kỳ và MAE riêng, kết hợp khoản cố định đã khai báo với dự báo chi biến động đủ lịch sử.

## Nguồn khôi phục

- Lấy từ lịch sử chat ngày 30/11/2026: bản kế hoạch nhóm đã duyệt, cộng lần sửa duy nhất sau đó (dòng G7 trong bảng giả định).
- Đã đối chiếu: bản gốc có nguyên văn trong bản được duyệt, và bản ghép với lần sửa G7 trùng từng ký tự với nội dung cuối cùng còn ghi trong lịch sử chat trước khi tệp kế hoạch bị ghi đè ngày 01/12/2026.
- Phần dưới mốc khôi phục ghi lại kế hoạch ở thời điểm lập, có cập nhật quyết định về trợ lý AI và phạm vi bản nộp ngày 03/12/2026.

## Phần chưa khôi phục được hoặc chưa từng có

| Phần | Tình trạng |
|---|---|
| Nội dung kế hoạch tổng thể, gồm bảng công việc 0.1–8.1 và ML.1–ML.3 | Khôi phục đủ, không thiếu đoạn nào so với bản cuối trong lịch sử chat |
| Các lần sửa tệp kế hoạch bằng tay, ngoài chat (nếu có, sau bản cuối nêu trên) | **Không khôi phục được**, và không xác minh được là có hay không |
| Trạng thái từng việc, ngày bắt đầu và hoàn thành | **Chưa từng được ghi**. Bảng trạng thái dưới đây lập lại từ code và test, không phải khôi phục |
| Ai là người A, ai là người B | **Chưa từng được ghi** |
| Câu dở "Nếu tài liệu và hình có điểm khác nhau," trong yêu cầu gốc | Phần còn lại của câu **không có** trong lịch sử chat |
| Mã việc và nghiệm thu cho gửi tiết kiệm, đặt tên và xóa khoản | **Không có** trong kế hoạch tổng thể, vì nhóm yêu cầu sau. Ghi ở handoff |

## Trạng thái đối chiếu ngày 01/12/2026

Lập từ code và test hiện có. "Đã có" nghĩa là đã triển khai và có test tự động, không có nghĩa là nhóm đã nghiệm thu. Các dòng 3.1–3.3 được cập nhật ngày 02–03/12/2026 theo nhánh `feature/stage3-ledger-completion` (877 test đạt, nghiệm thu web tự động; chưa kiểm tay, chưa merge); các dòng khác giữ theo mốc 01/12/2026.

| Việc | Trạng thái |
|---|---|
| 0.1, 1.1, 1.2, 1.3, 1.5 | Đã có |
| 1.4 | Đã có mẫu câu. Câu không mang `planRevision`/`draftVersion`; hai số này nằm trong kết quả thử và cảnh báo |
| 2.1, 2.2 | Đã có |
| 2.3 | Một phần: số dư và dự phòng. Chưa có ưu tiên kỳ và nút xóa dữ liệu |
| 3.1 | Đã có (02/12/2026, nhánh `feature/stage3-ledger-completion`): trả đủ, trả một phần, khoản quá hạn (G7), chống ghi trùng; khoản thu; thanh toán tiền trọ và tiền ăn; sửa và đảo giao dịch có xem lại, giữ giao dịch gốc làm dấu vết. Số dư vẫn lưu trực tiếp và được cập nhật trong cùng lần lưu với giao dịch |
| 3.2 | Đã có (02/12/2026): Lịch sử ghi khoản thu và khoản chi phát sinh có danh mục, nút Sửa và Đảo, nhãn Đã sửa, Đã đảo, Bản sửa. Ghi chi ăn uống cho Thực đơn giữ nguyên |
| 3.3 | Đã có: ghi nhận tiền đã để riêng, tiến độ, khoản mua làm lùi mốc, so sánh khi chốt lại lộ trình (`f587341`, `9860045`); sửa số tiền và xóa lần ghi có xác nhận (02/12/2026). Luồng chuyển tiền từ số dư sang mục tiêu chưa làm |
| 4.1, 4.3 | Chưa làm |
| 4.2 | Một phần nhỏ: xóa khoản và Hoàn tác. Chưa có khoản lặp, bằng chứng, Minh/Lan, làm quen |
| 5.1, 5.3 | Một phần (02/12/2026): bộ lập, đổi món, xếp lại bữa ở `src/core/menu.js`. Chưa có giao diện, lưu, giao dịch, nguyên liệu |
| 5.2, 7.1, 8.1, ML.1–ML.3 | Chưa làm tại mốc đối chiếu này |
| Ngoài kế hoạch, nhóm thêm sau | So sánh khi gửi tiết kiệm; đặt tên khoản; xác nhận trước khi xóa: đã có |

Các giả định G1–G5 và G7 đã được chốt; nội dung chốt ở mục 3 của [handoff.md](handoff.md). G6, G8, G9, G10 còn mở.

---

<!-- Bản khôi phục có cập nhật phạm vi triển khai bắt đầu từ đây -->

# Kế hoạch triển khai Fishstream

## Context

Dự án mới, có tài liệu nhưng chưa có mã nguồn. Bản này thống nhất cách hiểu, phạm vi, kiến trúc và thứ tự làm cho nhóm hai người. Duyệt bản này chưa có nghĩa là bắt đầu code: nhóm yêu cầu dừng sau khi có kế hoạch.

**Nhãn nguồn:** **[Docs]** đã có trong docs · **[Nhóm]** nhóm chốt trong yêu cầu lượt này · **[Đề xuất]** lựa chọn kỹ thuật của tôi · **[Giả định]** docs chưa rõ, cần nhóm xác nhận.
Khi mâu thuẫn, kế hoạch ưu tiên [Nhóm], rồi phần chính của đặc tả, phụ lục, và cuối cùng là ảnh.

### Tệp đã đọc

| Tệp | Kết quả |
|---|---|
| `docs/product-spec.md` | Đọc toàn bộ phần chính và phụ lục A, B, C |
| `docs/design/ui-reference.md` | Đọc toàn bộ, gồm 5 phác thảo dạng chữ |
| `01-luong-tong-the.png`, `02-luong-mo-phong.png`, `03-so-do-dieu-huong.png` | Mở được, đã xem |
| `04-tong-quan-desktop.png`, `05-thiet-lap-va-thu-gia.png` | Mở được, đã xem |
| `06-lich-su-thuc-don-va-ngan-sach.png`, `07-muc-tieu-va-lo-trinh.png` | Mở được, đã xem |

Bản `docs/design` trong `Fishstream_Giao_Dien_Va_So_Do` trùng từng byte (so mã băm 8 tệp). Các tệp `.docx` ở Downloads chưa đọc. Máy có Python 3.11 và Git; không có Node/npm trên PATH; thư mục chưa phải kho Git.

### Điểm khác nhau giữa tài liệu và hình

Câu "Nếu tài liệu và hình có điểm khác nhau," trong yêu cầu bị dở. Tôi hiểu là cần nêu rõ và đề xuất cách xử lý.

| # | Khác nhau | Cách xử lý đề xuất |
|---|---|---|
| K1 | Đặc tả nói có prototype; thực tế chưa có mã | Xem mô tả prototype là yêu cầu thiết kế |
| K2 | Vai trò của AI trong bản demo và hướng mở rộng | AI nhận diện yêu cầu, khởi chạy tác vụ và hỗ trợ dự báo. Bộ tính JavaScript kiểm tra số tiền và ràng buộc ngân sách. Bản demo dùng mô hình chạy cục bộ. Người dùng xác nhận trước khi lưu kế hoạch hoặc ghi giao dịch. |
| K3 | Phụ lục C cố định ngày 01/12/2026 (còn 31 ngày); ví dụ và ảnh 04 ghi còn 10 ngày | Mỗi hồ sơ có ngày riêng. Hồ sơ thử giá dùng 22/12–31/12/2026. Minh, Lan giữ 01/12 |
| K4 | Ảnh 03 có mục Mô phỏng ngang hàng; menu ảnh 04 không có | Theo ảnh 04: vào từ nút "Thử khoản chi" |
| K5 | Ảnh 02 có Thử lại / Giữ / Chốt; ảnh 05 không có nút hủy, màn So sánh chỉ có Quay lại | Thêm "Hủy, giữ kế hoạch hiện tại" ở màn thử. So sánh quay về màn thử để chốt |
| K6 | Nút "Áp dụng vào kế hoạch" (05) và "Chốt kế hoạch" (02, 07) | Dùng một nhãn "Chốt kế hoạch", kèm chữ "chưa trừ số dư" |
| K7 | Đặc tả: màn thử có bằng chứng, slider, mức chênh; ảnh 05 không có | Có mức chênh ngay; slider và bằng chứng ở Chặng 4 |
| K8 | Phụ lục C: 4 câu làm quen; ảnh 05: một biểu mẫu | Biểu mẫu ở Chặng 2, 4 câu ở Chặng 4 |
| K9 | Ảnh 05 có "Mục tiêu: Giữ tiền cho chi phí tháng"; ảnh 07 "Mục tiêu" là tiết kiệm | Đổi nhãn ở thiết lập thành "Ưu tiên của kỳ" |
| K10 | Cần VND đầy đủ; ảnh 07 ghi "9 triệu đ", phác thảo chữ ghi "5.000k" | Hiển thị `9.000.000 đ`, `5.000.000 đ` |
| K11 | Xanh/vàng/đỏ chỉ cho trạng thái; ảnh 07 tô vàng phương án 10 tháng, để trung tính phương án 12 tháng dù cả hai lỡ hạn 8 tháng | Nền trung tính, kèm chữ "Đúng hạn" / "Muộn 2 tháng" / "Muộn 4 tháng" |
| K12 | Ảnh 06: "Ngày 5 trên 7, còn 2 ngày" (không tính hôm nay); D của bộ tính có tính hôm nay (sẽ là 3) | Ghi rõ "còn 2 ngày sau hôm nay" để không trộn hai cách đếm |
| K13 | Ảnh 06 tô vàng khi chi 450.000/630.000 sau 5/7 ngày, tức đúng nhịp 90.000/ngày | Docs chưa có ngưỡng vàng. Tạm: xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức |
| K16 | Điện thoại: phụ lục B thanh dưới, phụ lục C điều hướng đầu màn hình | Theo phần chính: thanh dưới cho mục chính, đầu màn hình cho tác vụ con |

---

## 1. HIỂU Ý TƯỞNG

**Giá trị:** cho thấy hậu quả của một quyết định chi tiêu *trước khi* chi, và chỉ ra con đường đến mục tiêu tiết kiệm.

### Tình huống

Ngày 22/12, một sinh viên có 4.000.000 đ. Đến hết tháng cần 2.000.000 đ tiền trọ và 1.000.000 đ ăn, sinh hoạt; muốn giữ 300.000 đ dự phòng. Fishstream cho thấy còn **70.000 đ/ngày trong 10 ngày**. Người này muốn mua một món đồ học tập.

1. **Thử 800.000 đ.** Bản nháp tính lại: tiền trọ và tiền ăn vẫn đủ, nhưng chỉ còn 200.000 đ, **thiếu 100.000 đ** để giữ đủ dự phòng.
2. **Thử 1.200.000 đ.** **Thiếu 200.000 đ** để trả chi phí. Muốn vừa trả chi phí vừa giữ dự phòng thì cần thêm **tổng cộng 500.000 đ** (đã gồm 200.000 đ).
3. **So sánh** ba phương án cạnh nhau, rồi chọn một trong ba hướng:
   - **Thử lại:** đổi giá, vẫn trong bản nháp.
   - **Hủy:** bỏ bản nháp, kế hoạch gốc vẫn còn 70.000 đ/ngày.
   - **Chốt 800.000 đ:** khoản mua vào kế hoạch, dự kiến thành 3.800.000 đ. Số dư vẫn 4.000.000 đ vì chưa trả tiền.
4. **Khi mua thật,** người này ghi giao dịch 800.000 đ. Số dư còn 3.200.000 đ, khoản dự kiến tương ứng về 0, dự kiến còn lại 3.000.000 đ. Phần còn trước dự phòng vẫn là 200.000 đ: không bị trừ hai lần.

### Liên hệ với mục tiêu tiết kiệm

Hai luồng dùng chung một kế hoạch và cùng vòng nháp → so sánh → chốt. Tiền tiêu thêm hôm nay làm giảm khả năng dành tiền kỳ này.

Ví dụ mua xe [Docs]: cần 30.000.000 đ, đã có 6.000.000 đ, dành 3.000.000 đ/tháng thì đạt ở tháng 8. Minh họa thêm [Đề xuất]: nếu khoản mua 800.000 đ làm tháng 1 chỉ dành được 2.200.000 đ và không bù lại, cuối tháng 8 có 29.200.000 đ, nên mốc đạt lùi sang **tháng 9**. Hai ví dụ thuộc hai hồ sơ khác nhau; bản demo không được trộn số.

---

## 2. PHẠM VI

**Thứ tự thực thi đã chốt (03/12/2026):** hoàn thiện và nghiệm thu Chặng 3–5 → tích hợp và kiểm thử bản chung trên `main` → triển khai Chặng 7 (Tài khoản và đồng bộ) → đóng gói bàn giao ở Chặng 8.

**Mốc demo trọn luồng đầu tiên là cuối Chặng 1:** Tổng quan → thử giá → so sánh → hủy hoặc chốt → tải lại. **Mốc demo đủ hai luồng lõi là cuối Chặng 3.**

| Chặng | Phạm vi | Kết quả chạy được | Vì sao ở vị trí này |
|---|---|---|---|
| 0 | Khung dự án, chạy test | Trang trống và trang test chạy | Chốt hợp đồng để hai người tách việc |
| **1 (bản đầu)** | Thử giá, hủy/chốt, lưu, mẫu câu | Demo 4.000.000 đ | Chứng minh giá trị chính với ít phần phụ thuộc nhất |
| **2 (bản đầu)** | Mục tiêu 12/10/8 tháng, thiết lập số dư và dự phòng | Tạo mục tiêu, so sánh, chốt lộ trình | Luồng lõi thứ hai, dùng lại vòng nháp/chốt |
| **3 (bản đầu)** | Ghi giao dịch, trả một phần, xác nhận tiết kiệm, tác động của khoản mua lên mục tiêu | Khép kín kế hoạch → thực tế → tiến độ | Cần cả khoản dự kiến và mục tiêu có sẵn |
| 4 | Hoãn mua, giảm chi, thu nhập trễ theo ngày; khoản lặp, bằng chứng; Minh/Lan; làm quen | Mô phỏng đầy đủ | Cần lịch theo ngày; không chặn demo lõi |
| 5 | Thực đơn cá nhân, thử ngân sách 7 ngày, tái tính | Hạn mức thành bữa ăn | Dùng hạn mức (C2) và giao dịch (C3) |
| 7 | Backend, CSDL, tài khoản, mời thành viên, quyền truy cập và đồng bộ | Các luồng đã hoàn thiện ở Chặng 3–5 dùng được trên nhiều thiết bị | Bắt đầu sau khi bản Chặng 3–5 đã tích hợp vào `main` |
| 8 | Đóng gói demo và bàn giao | Bản chạy được, hướng dẫn chạy và tài liệu nộp phản ánh đúng phạm vi đã làm | Bắt đầu sau khi nghiệm thu Chặng 7 |
| ML (song song từ C3) | Trung vị 4 tuần và FNN/MLP | Báo cáo MAE, quyết định có tích hợp hay không | Thử nghiệm riêng, không chặn chặng nào |

Bản demo dùng mô hình cục bộ để nhận diện yêu cầu và mẫu câu để giải thích số do bộ tính trả về. Các tính năng mở rộng được trình bày trong mục dưới.

### Lộ trình mở rộng tương lai

- **Phase 2 / Future Work — Chặng 6 · Kho và mua sắm nhóm** (việc 6.1–6.3, FS-08–FS-10). Gồm quản lý tồn kho và lượng mua theo gói, gom danh sách mua, phân công và chia chi phí. Giữ nội dung ở mức ý tưởng trong tài liệu nộp và bài thuyết trình. Trên giao diện, nếu có phần giới thiệu lộ trình, chỉ nêu dưới mục này bằng văn bản. Không lập trình tính năng, thêm mục điều hướng, nút bấm hay màn hình chờ trong đợt hiện tại.
- Các quyết định để lại khi triển khai Phase 2 gồm ngưỡng “sắp cần mua” (K14) và cách phân biệt quỹ sinh hoạt với quỹ nhu yếu phẩm (K15).
- Các hướng mở rộng khác gồm xuất báo cáo (FR-14), thông báo, tối ưu nâng cao, quét hóa đơn, nguồn giá, nghiên cứu MPC và kết nối MoMo.

---

## 3. KIẾN TRÚC

### Công nghệ

| Phần | Chọn | Nguồn và lý do |
|---|---|---|
| Ứng dụng | HTML, CSS, JavaScript ES module, không thư viện ngoài, hosting tĩnh | [Docs] phụ lục C |
| Kiểu dữ liệu | JSDoc, không cần bước build | [Đề xuất] |
| Lưu trước Chặng 7 | `localStorage` | [Docs] |
| Chạy cục bộ | `tools/serve.py` (thư viện chuẩn Python) | [Đề xuất] ES module không chạy qua `file://`; trên Windows, `http.server` mặc định có thể gửi `.js` sai MIME nên script đặt MIME và tắt cache |
| Kiểm thử | Trang test tự viết, chạy trong trình duyệt | [Đề xuất] Máy chưa có Node; kiểm thử đúng môi trường chạy thật |
| ML | Notebook Python, scikit-learn, tách khỏi app | [Docs] Chỉ cài khi đến nhánh ML |
| Backend + CSDL | Chưa có đến C7 | Chỉ cần khi có tài khoản, quyền và đồng bộ. Chọn công nghệ đầu C7 |

### Thư mục [Đề xuất]

```text
index.html
src/
  main.js        nối các phần
  core/          bộ tính thuần: money, dates, budget, plan, goal, ledger, cashflow...
  simulation/    draft.js: tạo/sửa kịch bản từ kế hoạch, gọi core
  app/           store.js: trạng thái; hủy, chốt, ghi giao dịch
  storage/       localStore.js: đọc, kiểm tra, ghi
  explain/       templates.js: kết quả bộ tính → câu tiếng Việt
  data/          hồ sơ mẫu
  ui/            màn hình và thành phần
  styles.css
tests/           index.html, harness.js, *.test.js
tools/serve.py
ml/              notebook, dữ liệu, báo cáo MAE
```

### Ranh giới và kết nối

```text
UI ──hành động──> app/store ──> simulation/draft ──> core (hàm thuần)
 ^                   │                                  │
 │                   └──> storage (chỉ khi chốt/ghi)    │
 └── explain/templates <────── kết quả số ──────────────┘
```

| Phần | Đầu vào | Đầu ra | Không được làm |
|---|---|---|---|
| `core` | Dữ liệu VND nguyên, ngày ISO | Số liệu và trạng thái | Đụng DOM, lưu trữ, `Date.now()`; sửa đầu vào |
| `simulation` | Kế hoạch đang dùng + thay đổi thử | Kế hoạch ứng viên + kết quả | Ghi lưu trữ, tạo giao dịch |
| `app/store` | Hành động người dùng | Trạng thái mới | Tự viết công thức tiền |
| `explain` | Kết quả bộ tính | Câu chữ + `planRevision`, `draftVersion` | Tự tính số tiền |
| `storage` | Ảnh chụp trạng thái | Dữ liệu hợp lệ hoặc lỗi có phân loại | Lưu số dẫn xuất |
| `ui` | Trạng thái, kết quả, câu chữ | Màn hình, hành động | Tính tiền, gọi `localStorage` |

### Dữ liệu và nơi lưu

| Dữ liệu | Nội dung chính | Nơi lưu | Thay đổi khi |
|---|---|---|---|
| Kế hoạch gốc | Số dư đầu, dự phòng, kỳ, khoản dự kiến, `revision: 0` | Hồ sơ mẫu trong `src/data`; hồ sơ tự nhập ở `localStorage` | Không đổi trong lúc mô phỏng |
| Bản nháp | `baseRevision`, `draftVersion`, `targetItemId`, giá, các giá đem so sánh | Chỉ trong bộ nhớ; tải lại là mất | Mỗi lần thử; bị xóa khi hủy/chốt |
| Kế hoạch đã chốt | Khoản dự kiến, hạn mức, lộ trình, `revision` tăng dần | `localStorage` | Chỉ khi chốt |
| Giao dịch | `id`, loại (chi/thu/tiết kiệm/điều chỉnh), số tiền, ngày, danh mục, `plannedItemId?` | `localStorage`, danh sách chỉ thêm; sửa sai bằng bút toán đảo | Chỉ khi ghi thực tế (C3) |
| Lịch sử mẫu | Giao dịch làm bằng chứng trước ngày mốc | `src/data` | Không bao giờ trừ vào số dư |

Khóa lưu [Đề xuất]: `fishstream:v1:<profileId>:<stageId>`, theo hồ sơ + mốc như docs. Mỗi ảnh chụp có `schemaVersion`.

### Quy tắc chính

Công thức [Docs], với B số dư, E dự kiến, R dự phòng, D số ngày tính cả hôm nay:

```text
còn trước dự phòng  = B − E
có thể chia         = B − E − R
mức mỗi ngày        = max(0, ⌊(B − E − R) / D⌋)      khi D > 0
thiếu chi phí       = max(0, E − B)
thiếu tổng          = max(0, E + R − B)
xanh: B−E ≥ R   |   vàng: 0 ≤ B−E < R   |   đỏ: B−E < 0
```

- **Số dư và phần còn phải trả là số dẫn xuất** [Đề xuất]: `B = số dư đầu + thu − chi − tiết kiệm ± điều chỉnh`; `còn phải trả = max(0, dự kiến − tổng đã trả khớp khoản)`. Ghi một giao dịch là một lần ghi duy nhất, B và E luôn đổi cùng nhau; đọc lại không trừ lần nữa.
- **Tiền đã dành cho mục tiêu nằm ngoài B** [Giả định].
- **Khoản dành dự kiến chỉ vào E sau khi thu nhập tương ứng đã nhận** [Giả định]. Nếu không, kế hoạch báo thiếu giả vì lương tương lai không được cộng vào B.
- **"Giữ 1.000.000 đ dự phòng mỗi tháng"** ở ví dụ mua xe là dòng tiền theo kỳ, khác R là mức tồn. Dùng hai trường riêng [Đề xuất].

---

## 4. KẾ HOẠCH TRIỂN KHAI

Người **A**: bộ tính, dữ liệu, lưu. Người **B**: giao diện, câu chữ, khả năng tiếp cận. Việc cùng chữ số "Song song" trong một chặng làm đồng thời được.

| Việc | Mã yêu cầu | Cần làm | Tệp dự kiến | Phụ thuộc | Màn hình | Nghiệm thu | Ai / Song song |
|---|---|---|---|---|---|---|---|
| 0.1 | Nền | Git, server, trang test, hợp đồng JSDoc, kết quả mẫu cho UI | `tools/serve.py`, `tests/*`, `src/core/types.js` | – | – | Trang và test mở được; test cố ý sai phải báo đỏ | A+B cùng chốt |
| 1.1 | FS-02, FS-03 | Tiền, ngày, công thức | `core/money, dates, budget` | 0.1 | – | Bảng số ở phần 5 đúng | A / 1 |
| 1.2 | FS-03 | Giao diện tổng quan, thử, so sánh | `ui/*`, `styles.css` | 0.1 | Ảnh 04, 05 | Chạy với kết quả mẫu | B / 1 |
| 1.3 | FS-03 | Nháp, hủy, chốt, lưu | `simulation/draft`, `app/store`, `storage/localStore` | 1.1 | – | Hủy/chốt/tải lại đúng | A / 2 |
| 1.4 | FS-12 | Mẫu câu theo kết quả | `explain/templates` | 0.1 | Ảnh 05 | Câu khớp số, đúng phiên bản | B / 2 |
| 1.5 | FS-01..03, FS-12 (phần) | Ghép và kiểm thử giao diện | `main.js`, `tests/ui.test.js` | 1.1–1.4 | Ảnh 04, 05 | Demo 4.000.000 đ trọn luồng | A+B |
| 2.1 | FS-04 | Tính lộ trình, kỳ đạt, lý do không khả thi | `core/goal` | 1.1 | – | Ra 12, 10, 8 tháng; mốc 9/18/30 triệu; mức dành 0 không lặp vô hạn | A / 1 |
| 2.2 | FS-04 | Tạo, so sánh, xem trước, chốt mục tiêu | `ui/goal*`, `simulation/draft` | 1.3; tích hợp sau 2.1 | Ảnh 07 | Hủy không lưu; chốt lưu hạn mức 500/300/200 nghìn và mốc | B / 1 |
| 2.3 | FS-01, FS-02, FR-03 | Thiết lập số dư, dự phòng, ưu tiên kỳ, xóa dữ liệu | `ui/settings`, `app/store` | 1.3 | Ảnh 05 trái | Sai định dạng báo lỗi; 0 hợp lệ | A / 2 |
| 3.1 | FS-06, FR-06 | Sổ giao dịch, trả một phần, chống ghi trùng | `core/ledger`, `app/store`, `storage` | 1.3 | – | Ghi 800.000 → B=3.200.000, E=3.000.000; ghi lại cùng `id` không đổi gì | A / 1 |
| 3.2 | FS-06 | Lịch sử và ghi khoản đã chi | `ui/history` | 0.1; tích hợp sau 3.1 | Ảnh 06 trái | Trả một phần: giữ đúng phần còn phải trả | B / 1 |
| 3.3 | FS-04, FS-03 | Xác nhận tiết kiệm, tiến độ, khoản mua làm lùi mốc | `core/goal, ledger`, `ui/goal*` | 2.1, 3.1 | Ảnh 07 | Dành 2.200.000 tháng 1 → tháng 9; hạn mức chốt không tự tăng tiến độ | A (tính), B (UI) |
| 4.1 | FS-02, FS-03 | Dòng tiền theo ngày, hoãn, giảm, thu nhập trễ | `core/cashflow`, `simulation/draft` | 3.1 | – | Tìm được ngày thiếu khi hóa đơn đến trước lương | A / 1 |
| 4.2 | FS-05, FS-01 | Khoản lặp, bằng chứng, bỏ/khôi phục; Minh/Lan; làm quen | `core/recurring`, `data/*`, `ui/evidence, onboarding` | 1.3 | Ảnh 05, 06 | Trùng khóa+ngày tính một lần; Minh và Lan độc lập | B / 1 |
| 4.3 | FS-03, FS-12 | Giao diện mọi kịch bản, slider, gợi ý cân đối | `ui/simulator`, `explain` | 4.1 | Ảnh 02, 05 | Gợi ý chỉ giảm khoản tùy chọn có thật, nêu phần còn thiếu | B / 2 |
| 5.1 | FS-07, FR-04, FR-05 | Thực đơn theo hạn mức, đổi món, nguyên liệu | `core/menu`, `data/recipes`, `ui/menu` | 2.1, 3.1 | Ảnh 06 giữa | Đổi món cập nhật giá và nguyên liệu; bữa đã ăn giữ nguyên | A / 1 |
| 5.2 | FS-11 | Thử ngân sách 7 ngày | `core/trial7`, `ui/trial7` | 3.1 | Ảnh 06 phải | 450/630 → còn 180.000; giao dịch ăn chỉ trừ B một lần | B / 1 |
| 5.3 | FS-12, FR-13 | Tái tính phần chưa thực hiện | `core/replan`, `explain` | 5.1, 5.2 | Ảnh 01 | Giữ, sửa hoặc từ chối được | A+B |
| 7.1 | FR-01, FR-02, FS-01 | Backend, CSDL, tài khoản, mời thành viên, quyền truy cập, đồng bộ dữ liệu các luồng hiện có | Chốt ở đầu Chặng 7 | Bản Chặng 3–5 đã tích hợp trên `main` | Tài khoản và đồng bộ | Hai thiết bị dùng được cùng dữ liệu theo quyền. Người ngoài phạm vi không đọc hoặc sửa được. Ghi đồng thời không làm mất dữ liệu | A (server), B (UI) |
| 8.1 | Bàn giao | Đóng gói bản demo, hướng dẫn chạy, tài liệu và slide nộp | `README.md`, `docs/` | 7.1 đã nghiệm thu | – | Thành viên khác chạy lại được theo hướng dẫn. Bản nộp phản ánh đúng tính năng thực tế | A+B |
| ML.1 | Dự báo ML | Nhãn tuần đầy đủ, trung vị, cách chia thời gian | `ml/`, `core/forecast` | Định dạng giao dịch 3.1 | – | Tuần thiếu không thành tuần chi 0; dưới 4 tuần dùng mức khai báo | A / song song C4–C5 |
| ML.2 | Dự báo ML | MLPRegressor so với trung vị | `ml/food_forecast.ipynb` | ML.1 | – | Cùng mốc kiểm thử; MAE VND/tuần; scaler chỉ học từ tập huấn luyện | A |
| ML.3 | Dự báo ML | Chỉ khi đạt: xuất trọng số JSON, suy luận bằng JS | `core/forecast`, `data/model.json` | ML.2 đạt | – | JS khớp Python; tắt được về trung vị | A |

**Ngưỡng tích hợp FNN** [Đề xuất, chốt trước khi xem kết quả]: MAE trung bình giảm ≥ 10%, thắng trung vị ở ≥ 4/5 đoạn thời gian, giữ với 5 seed; phần dữ liệu mới nhất chỉ dùng đánh giá một lần. Lịch sử mẫu 02/09–30/11/2026 chỉ có 12 tuần thứ Hai–Chủ nhật trọn vẹn, tức **tối đa 8 mẫu** sau khi lấy 4 tuần đầu vào, và là dữ liệu giả. Vì vậy chưa đủ để kết luận; mặc định dự kiến là trung vị. "Bài Q2" không có trong docs, nên tôi giả định là kiểm thử cuốn chiếu theo thời gian.

---

## 5. HẠNG MỤC ĐẦU TIÊN: luồng thử giá

### Phạm vi

Có: hồ sơ mẫu, Tổng quan, Xem cách tính, thử giá, so sánh, hủy, chốt, lưu, tải lại, mẫu câu.
Chưa có: ghi giao dịch, mục tiêu, sửa số dư, slider. Menu chỉ hiện mục đã chạy được; nút "Tạo mục tiêu" ẩn đến C2.

Dữ liệu mẫu: ngày mốc 22/12/2026, hết kỳ 31/12/2026 (D=10), B=4.000.000, R=300.000, tiền trọ 2.000.000, ăn và sinh hoạt 1.000.000. Ngày đến hạn từng khoản là [Giả định] trong kỳ; không ảnh hưởng kết quả vì C1 chưa tính theo ngày.

### Tệp dự kiến tạo

| Tệp | Trách nhiệm |
|---|---|
| `index.html`, `src/main.js`, `src/styles.css` | Khung, nối phần, màu hồng mận, bố cục máy tính/điện thoại |
| `src/core/types.js` | Kiểu JSDoc dùng chung |
| `src/core/money.js` | `parseVnd`, `formatVnd`: nguyên, 0–1.000.000.000, dấu chấm đúng nhóm nghìn |
| `src/core/dates.js` | `daysRemaining` theo ISO/UTC, tính cả hôm nay |
| `src/core/budget.js` | `calculateBudget({balance, plannedItems, reserve, asOf, periodEnd})` → `{expected, beforeReserve, available, perDay, shortCost, shortTotal, status}` |
| `src/simulation/draft.js` | `startDraft`, `setPrice`, `applyDraft`: thuần, không sửa kế hoạch |
| `src/app/store.js` | `startTrial`, `changePrice`, `cancelTrial`, `commitTrial`; nhận `storage` từ ngoài |
| `src/storage/localStore.js` | Đọc/ghi, kiểm tra schema, xử lý dữ liệu hỏng và bị chặn |
| `src/explain/templates.js` | Ba mẫu câu theo trạng thái |
| `src/data/sample-student.js` | Hồ sơ mẫu ở trên, có nhãn "Dữ liệu minh họa" |
| `src/ui/overview.js`, `simulator.js`, `compare.js`, `dialog.js` | Màn hình và hộp thoại |
| `tests/index.html`, `harness.js`, `budget.test.js`, `money.test.js`, `store.test.js`, `ui.test.js` | Kiểm thử |
| `tools/serve.py`, `README.md` | Chạy cục bộ và hướng dẫn |

### Thứ tự làm

1. **Cùng nhau:** 0.1, chốt hình dạng kết quả `calculateBudget` và danh sách hành động của store.
2. **A:** viết test tiền/ngày/bộ tính trước, rồi cài đặt. **B, cùng lúc:** Tổng quan và màn thử với kết quả mẫu cố định.
3. **A:** nháp, store, lưu và test. **B, cùng lúc:** So sánh, mẫu câu, hộp thoại và bàn phím.
4. **Cùng nhau:** nối store thật, bỏ kết quả mẫu, viết test giao diện, đi hết danh sách kiểm tra tay.

### Kiểm tra bộ tính

| Giá thử | E | B−E | Có thể chia | Mỗi ngày | Thiếu chi phí | Thiếu tổng | Trạng thái |
|---|---|---|---|---|---|---|---|
| Không thử / 0 | 3.000.000 | 1.000.000 | 700.000 | **70.000** | 0 | 0 | Xanh |
| 5 | 3.000.005 | 999.995 | 699.995 | 69.999 (làm tròn xuống) | 0 | 0 | Xanh |
| 700.000 | 3.700.000 | 300.000 | 0 | 0 | 0 | 0 | Xanh (biên) |
| 700.001 | 3.700.001 | 299.999 | −1 | 0 | 0 | 1 | Vàng |
| **800.000** | 3.800.000 | 200.000 | −100.000 | 0 | 0 | **100.000** | Vàng |
| 1.000.000 | 4.000.000 | 0 | −300.000 | 0 | 0 | 300.000 | Vàng (biên) |
| 1.000.001 | 4.000.001 | −1 | −300.001 | 0 | 1 | 300.001 | Đỏ |
| **1.200.000** | 4.200.000 | −200.000 | −500.000 | 0 | **200.000** | **500.000** | Đỏ |

Thêm:
- Ngày: 22→31/12 cho D=10; 31→31/12 cho D=1; ngày sau hết kỳ không chia cho 0.
- Nhập: nhận `0`, `800000`, `800.000`; từ chối rỗng, `-1`, `1,5`, `80.00`, chữ, `1.000.000.001`.
- Tính chất: tăng giá không bao giờ làm tăng mức mỗi ngày; đầu vào bị đóng băng vẫn tính được.

### Kiểm tra trạng thái và lưu

- Thử rồi hủy: kế hoạch giống hệt trước, không có lần ghi nào vào `storage`.
- Chốt 800.000: B=4.000.000, E=3.800.000, khoản `confirmed`, 0 giao dịch, `revision` tăng 1.
- Bấm chốt hai lần: vẫn một khoản.
- Đã chốt 800.000, mở lại **chính khoản đó** thử 1.200.000: E=4.200.000 (thay giá), không phải 5.000.000. Hủy thì về 3.800.000.
- Tạo store mới với cùng `storage`: mở lại đúng kế hoạch đã chốt; nháp dở không còn.
- Dữ liệu hỏng: mở kế hoạch gốc, giữ bản hỏng ở khóa sao lưu, có thông báo. Lưu bị chặn: vẫn dùng được, báo "chỉ giữ trong phiên".
- Tab khác đã chốt bản mới hơn: từ chối ghi đè và yêu cầu tải lại.

### Kiểm tra giao diện

**Tự động** (`ui.test.js`, gắn app vào vùng test với bộ lưu giả):
1. Tổng quan hiện 4.000.000 / 3.000.000 / 300.000 / 70.000 đ/ngày.
2. Nhập 800.000: "Thiếu 100.000 đ dự phòng", "Các chi phí trong kỳ vẫn được đáp ứng".
3. Nhập 1.200.000: hiện cả 200.000 và 500.000, ghi rõ 500.000 là tổng.
4. Hủy → 70.000 đ/ngày. Chốt 800.000 → số dư vẫn 4.000.000.
5. Nhập sai: báo lỗi, ẩn kết quả cũ, khóa nút chốt.

**Bằng tay**, trên Edge/Chrome:
1. Chạy `python tools/serve.py`, mở `/tests/` (tất cả xanh), rồi mở `/`.
2. Đi luồng thử 800.000 → 1.200.000 → so sánh → hủy; đối chiếu ảnh 04, 05.
3. Thử 800.000 → chốt → F5 → đóng và mở lại trình duyệt: vẫn thấy khoản 800.000.
4. Chỉ dùng bàn phím: Tab giữ trong hộp thoại, Escape hủy nháp và trả tiêu điểm, kết quả đọc qua `aria-live`.
5. Rộng 360 px và 1280 px: không cuộn ngang; mỗi màu có chữ đi kèm.
6. Tab Network: không có yêu cầu ra ngoài máy chủ cục bộ.

**Xong khi** toàn bộ test xanh, danh sách tay đạt và người không viết phần đó chạy lại được theo README.

---

## Giả định cần nhóm xác nhận

| # | Giả định | Nếu khác thì ảnh hưởng | Cần trước |
|---|---|---|---|
| G1 | Cho phép chốt phương án đang thiếu tiền, kèm cảnh báo | Thêm chặn ở `commitTrial` | C1 |
| G2 | Tải lại khi đang thử thì mất nháp | Phải lưu nháp riêng | C1 |
| G3 | "Thử khoản chi" tạo khoản mới; muốn đổi giá thì mở khoản cũ | Đổi luồng UI | C1 |
| G4 | Hồ sơ thử giá là hồ sơ thứ ba, không phải Minh/Lan | Đổi dữ liệu mẫu | C1 |
| G5 | Tiền đã dành nằm ngoài B; khoản dành vào E sau khi nhận thu nhập | Đổi `ledger`, `goal` | C2–C3 |
| G6 | Trả vượt dự kiến: phần còn phải trả = 0, B giảm đủ số thật | Đổi `ledger` | C3 |
| G7 | **Nhóm đã chốt:** khoản quá hạn chưa trả vẫn tính phần còn phải trả trong E | Làm ở việc 3.1, xem `docs/roadmap.md` | C3 |
| G8 | "Tiền ăn" của dự báo gồm ăn cơ bản và ăn ngoài | Đổi nhãn dữ liệu ML | ML.1 |
| G9 | Ngưỡng cảnh báo vàng của kỳ thử 7 ngày theo K13 | Đổi cách hiển thị trạng thái kỳ thử | C5 |
| G10 | Docs không nêu hạn nộp chính thức nên kế hoạch không gắn ngày | Có hạn thì cắt từ C4 trở đi trước, giữ C1–C3 | Sớm nhất có thể |

Không giả định nào chặn việc lập C1. G1–G4 đã có mặc định để bắt đầu.
