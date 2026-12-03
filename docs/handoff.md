# Bàn giao Fishstream

Đối chiếu ngày 02/12/2026 với bản làm việc trên nhánh `feature/ai-chat-integration`, nền commit `e261443`. Nếu code đã đổi sau mốc đó, tin code và test, rồi cập nhật tệp này.

Fishstream cho người dùng thấy hậu quả của một khoản chi **trước khi** chi và tìm lộ trình đạt mục tiêu tiết kiệm. Đặc tả: [product-spec.md](product-spec.md). Giao diện: [ui-reference.md](design/ui-reference.md). Bảng công việc tổng thể (bản khôi phục): [project-plan.md](project-plan.md).

**Thứ tự thực thi đã chốt (03/12/2026):** hoàn thiện và nghiệm thu Chặng 3–5 → tích hợp và kiểm thử bản chung trên `main` → triển khai Chặng 7 (Tài khoản và đồng bộ) → đóng gói bàn giao ở Chặng 8.
Xem [phạm vi giao việc cho Claude](#phạm-vi-giao-việc-cho-claude) trước khi dùng các ghi chú lịch sử bên dưới.

## 03/12/2026 · Nghiệm thu demo Claymorphism và chốt bản dự thi

Mốc giao diện demo là `69234109e46d9c853516245ce11f7a3f111e8646`.
Lượt chốt bản dự thi bắt đầu từ `1cdb695543bf7245f6b145b3d8b1a6130ffe2441`,
trùng HEAD của `origin/feature/fishstream-clay-ui` sau khi fetch. Nhánh
nguồn mang toàn bộ lịch sử app đã tích hợp. App web tĩnh hiện tại là màn
chính của bản nộp. Dashboard React nằm ngoài phạm vi PR.

### Chế độ khách

Lượt chốt PR chạy lại app bằng `python tools/serve.py` trên Chromium 156
headless ở desktop 1440 × 960 và mobile 390 × 844. Kết quả **4/4** ca chế
độ khách đạt.

| Ca | Kết quả | Đối chiếu |
| --- | --- | --- |
| Tổng quan | Đạt trên desktop và mobile | Demo có số dư 4.000.000 đ, dự kiến 3.206.000 đ, dự phòng 300.000 đ và có thể chi thêm 49.400 đ/ngày. Ảnh cục bộ tải đủ, trang không cuộn ngang. |
| Linh vật cá mở chat | Đạt trên desktop và mobile | Bấm trực tiếp vào hình cá mở khung chat và đặt tiêu điểm ở ô nhập. |
| Thử khoản chi → Hủy | Đạt trên desktop và mobile | Nhập 250.000 đ rồi bấm Hủy. Số dư vẫn 4.000.000 đ và bản lưu khớp trước và sau. |
| Chat đổi một bữa → Áp dụng → tải lại | Đạt trên desktop và mobile | Chỉ món của bữa tối 23/12 thay đổi. Tải lại giữ đúng bản lưu, số dư và Lịch sử khớp trước và sau. |

Để chạy lại phần đổi món trên hồ sơ khách mới, chọn demo 4.000.000 đ.
Trong chat, lập thực đơn 30 ngày cho 2 người, ngân sách 3.000.000 đ, ăn
trưa và tối, tránh tôm. Áp dụng bản xem trước 60 bữa. Gửi “Đổi bữa tối
ngày 23/12 giúp mình”, xem đề xuất, áp dụng rồi tải lại. Với cùng thực đơn
ban đầu, bữa tối 24/12 có thể báo cần đổi thêm bữa khác để vừa ngân sách.
Nút Áp dụng được ẩn đúng theo điều kiện này.

Bộ test `python -B tools/run_tests.py` đạt **967/967**. Các ca đồng bộ trong
bộ test dùng Supabase giả. Bộ test ML `python -B -m unittest discover -s ml`
đạt **9/9**. Dự báo chi ăn uống tuần tới là thực nghiệm riêng. Chưa phát
hiện lỗi cản trở kịch bản khách đã kiểm.

### Rà lại PR #1

Khi bắt đầu lượt rà này, HEAD của PR #1, `origin/feature/fishstream-clay-ui`
và checkout đều là `1a70da1d2b803b7d20ff33148075ac376183ddd1`. Chạy lại
trên Cloud Linux ở mốc đó, bộ test app đạt **967/967** và demo khách đạt
**4/4** trên Chromium 156 headless ở desktop 1440 × 960 và mobile
390 × 844. Bộ test ML **9/9** là kết quả đã ghi ở lượt chốt trước tại
cùng mốc. Lượt rà này chỉ cập nhật tài liệu.

### Supabase thật

Biên bản cho bốn ca trên Windows chưa có trong PR #1 hoặc workspace hiện
tại. Cấu hình thử ở Windows chưa được cấp cho worktree Cloud Linux.
Các kết quả chạy cục bộ với Supabase giả được giữ làm kiểm thử hồi quy.

| Ca | Kết quả | Môi trường, SHA và quan sát |
| --- | --- | --- |
| RLS tách Minh/Lan | **Đạt** | Kết quả Claude báo qua API Supabase thật tại `69234109e46d9c853516245ce11f7a3f111e8646`. Minh đọc được bản lưu của mình, không đọc hoặc sửa được bản lưu Lan. Bản lưu Lan giữ nguyên sau ca kiểm. |
| Giữ phiên đăng nhập sau tải lại | **Chưa kiểm** | Chưa có biên bản hoặc SHA nghiệm thu Windows. Ca cần xác nhận app vẫn hiển thị phiên Minh và dữ liệu cloud sau tải lại. |
| Đăng xuất A, B tiếp tục làm mới phiên và lưu được | **Chưa kiểm** | Chưa có biên bản hoặc SHA nghiệm thu Windows cho hai hồ sơ trình duyệt độc lập. Ca cần xác nhận B làm mới phiên và đọc lại bản lưu cloud sau khi A đăng xuất. |
| Từ chối bản cũ của B ghi đè bản mới của A | **Chưa kiểm** | Chưa có biên bản hoặc SHA nghiệm thu Windows. Ca cần xác nhận B báo xung đột và bản mới của A giữ nguyên trên máy chủ. |
| Mất phiên hiển thị yêu cầu đăng nhập lại và giữ dữ liệu khách | **Chưa kiểm** | Chưa có biên bản hoặc SHA nghiệm thu Windows. Ca cần đối chiếu thông báo và bản lưu khách trước, sau khi phiên thử mất hiệu lực. |

Tại lượt rà này, GitHub báo PR #1 là Draft, có thể ghép về mặt kỹ thuật
và chưa có lượt duyệt. Chưa có quyết định của nhóm về việc chỉ nộp demo
khách và chưa thấy môi trường triển khai dự thi được chọn. Giữ Draft
trong khi còn chờ kết quả cloud hoặc quyết định phạm vi của nhóm.

## 03/12/2026 · ML.1–ML.2: Dự báo chi ăn uống tuần tới

Nhánh `feature/weekly-food-forecast`, nền `26d9178e89df9df86c09670f6987b14e0fc2d925`.
Thực nghiệm bằng [ml/food_forecast.py](../ml/food_forecast.py).

### Dữ liệu và cách kiểm

- Repo và tài liệu đính kèm nêu kỳ mẫu 02/09–30/11/2026. Không tìm thấy
  sổ giao dịch đầy đủ cho kỳ đó. Lịch sử khoản lặp là bằng chứng minh họa.
  Hai hồ sơ trong `supabase/demo-states.json` có 1 và 3 giao dịch Ăn uống,
  đều thiếu xác nhận tuần ghi đủ. Kiểm riêng mỗi hồ sơ cho **0 tuần đủ,
  0 mẫu và 0 dự báo được chấm**.
- Lượt chạy bên dưới dùng **dữ liệu giả do script sinh**. Có **12 tuần
  ghi đủ** từ 07/09 đến 29/11/2026, gồm tuần 05/10 chi **0 đ**. Hai tuần
  lẻ ở đầu và cuối có giao dịch nhưng thiếu xác nhận. Có **8 mẫu** gồm
  4 tuần đầu vào liên tiếp và 1 tuần đích. Ba mốc đầu có ít hơn 3 mẫu
  huấn luyện nên cả hai phương pháp đều bỏ qua. Đặc tả dùng mức chi khai
  báo ở màn dự báo khi lịch sử có dưới 4 tuần ghi đủ. Các ngày mốc
  bên dưới là ngày thứ Hai của tuần đích.
- Mỗi mốc dự báo chỉ dùng giao dịch và xác nhận đã có tới hết Chủ nhật
  trước đó. Trung vị lấy trên đúng 4 giá trị đầu vào của MLP. Các mốc
  phát triển mở rộng tập huấn luyện từ 3 lên 5 mẫu. Hai tuần cuối (16/11
  và 23/11) dành để đánh giá cuối. MLP dùng 6 mẫu đã có tới 15/11 ở cả
  hai mốc cuối. Dữ liệu tuần 16/11 đã quan sát được dùng làm đầu vào
  dự báo tuần 23/11, còn tập huấn luyện giữ nguyên.
- Đặt trước một lớp ẩn 4 nút, solver `lbfgs`, `alpha=0.1` và 5 seed.
  Seed chính là 42. Mỗi lần huấn luyện, hai `StandardScaler` của đầu vào
  và đầu ra chỉ học từ mẫu huấn luyện. MAE dùng VND/tuần trên dự báo chưa
  làm tròn, với dự báo âm của MLP đưa về 0 đ.

### Kết quả trên dữ liệu giả

| Tập | Tuần đích huấn luyện | Tuần đích kiểm thử | Số dự báo mỗi phương pháp | MAE trung vị (đ/tuần) | MAE MLP seed 42 (đ/tuần) |
| --- | --- | --- | ---: | ---: | ---: |
| Cuốn chiếu phát triển | 05/10–02/11 | 26/10–09/11 | 3 | 31.666,67 | 406.077,53 |
| Đánh giá cuối | 05/10–09/11 | 16/11–23/11 | 2 | 23.750,00 | 233.404,02 |

Ở tập đánh giá cuối, MAE MLP qua 5 seed dao động từ **44.083,48** đến
**233.404,02 đ/tuần**. Kết quả chỉ kiểm chứng quy trình. Dữ liệu giả và
5 mốc chấm chưa đủ để chọn mô hình dự báo cho dữ liệu thật.

### Chạy lại

Dùng Python 3.12. Lượt chạy đã dùng scikit-learn 1.8.0, NumPy 2.3.5 và SciPy 1.17.0.

```sh
python -m pip install "scikit-learn==1.8.0" "numpy==2.3.5" "scipy==1.17.0"
python -B ml/food_forecast.py --demo
python -B -m unittest discover -s ml -v
python -B tools/run_tests.py
```

Khi có sổ của một hồ sơ, chạy:

```sh
python -B ml/food_forecast.py --ledger ledger.json --coverage coverage.json
```

`ledger.json` nhận một bản lưu Fishstream có `plan.transactions`, hoặc đối tượng
có `transactions` trực tiếp. `coverage.json` ghi ngày chốt quan sát (bao gồm
ngày đó) và ánh xạ **thứ Hai của tuần → ngày xác nhận ghi đủ**, ví dụ:

```json
{
  "observed_through": "2026-11-30",
  "confirmed_weeks": {
    "2026-11-16": "2026-11-22",
    "2026-11-23": "2026-11-29"
  }
}
```

Chỉ giao dịch chi có mã `food` và còn hiệu lực được cộng vào tuần của
`date`. Khoản đã đảo cùng dòng đảo bị loại, bản sửa còn hiệu lực được tính
theo `date` của giao dịch thay thế. Báo cáo JSON để `null` cho tuần chưa
xác nhận và `0` cho tuần được xác nhận chi 0 đ. Mặc định giữ 2 tuần lịch
trọn vẹn mới nhất. Nếu tuần cuối thiếu nhãn, mốc đó bị bỏ qua.

Bản lưu hiện tại thiếu ngày ghi nhận riêng. Với dữ liệu thật, bổ sung
`available_on` ở từng dòng nếu giao dịch được nhập hoặc sửa sau ngày ghi
trên sổ. Nếu trường này vắng, script giả định giao dịch hoặc dòng đảo
có sẵn vào `date`. Bản sửa chỉ có sẵn từ ngày của dòng đảo trở đi. Việc
đánh giá lại từ bản lưu thiếu ngày ghi nhận có thể sai về thông tin thực
sự có sẵn ở từng mốc.

**Kiểm thử**. Bộ test ML đạt **9/9**. Bộ test app đạt **967/967**. Hai lần chạy
`--demo` trên cùng môi trường cho báo cáo JSON giống nhau.

## 03/12/2026 · Chat lập thực đơn tháng và đổi một bữa (FS-07)

Nhánh `feature/ai-meal-chat-completion` tách từ
`ef563a284b35c2c3947872f10eb5c2ee6fa5950c`. Hai luồng chạy cục bộ trong trình duyệt.

- **Lập thực đơn.** Chat hỏi lần lượt phần còn thiếu và giữ các câu trả lời đã đủ.
  Ngân sách tính cho cả kỳ và mọi người ăn. Khi thiếu ngày bắt đầu, dùng ngày tham
  chiếu của hồ sơ. Ngày bắt đầu viết `dd/mm` dùng năm của mốc tham chiếu. Món và
  nguyên liệu được đối chiếu theo tên trong danh mục đang dùng. Nếu không nhận diện
  được, chat hỏi lại tên chưa rõ và giữ các mục đã nhận diện.
- **Đổi một bữa.** Chat tìm theo ngày và buổi trong thực đơn đã lưu. Ngày `dd/mm`
  được đối chiếu với các ngày trong kỳ. Khi có nhiều bữa khớp, chat yêu cầu xác định
  rõ ngày. Hộp Đổi món dùng bộ tính hiện có. Nếu cần đổi thêm bữa khác để vừa ngân
  sách, hộp nêu lý do và ẩn Áp dụng.
- **Xem trước và lưu.** Hộp lập thực đơn báo trước khi thay toàn bộ thực đơn và
  chặn thay nếu có bữa đã ăn hoặc đã bỏ. Khi đó dùng **Công cụ → Thực đơn → Xem đề
  xuất xếp lại** để chỉnh các bữa chưa thực hiện. Hai luồng chỉ lưu khi bấm
  **Áp dụng**. Nút chat gắn với câu trả lời và phiên bản kế hoạch. Nếu kế hoạch
  thay đổi hoặc tab khác đã lưu, cần tải bản mới khi có thông báo rồi tính lại.
  Đổi hồ sơ kết thúc cuộc trò chuyện và hủy đề xuất đang mở.

### Cách kiểm lại trên web

1. Mở **Demo 4.000.000 đ** với bản lưu chưa có thực đơn. Bấm **Hỏi Fishstream** và
   gửi “Lập thực đơn 30 ngày cho 2 người, ngân sách 3 triệu, mỗi ngày ăn trưa và tối,
   tránh tôm.” Bấm **Xem trước thực đơn**. Kiểm **22/12/2026–20/01/2027**, 60 bữa
   trưa và tối, tổng **3.000.000 đ**, không có tôm. Bấm **Escape** hoặc **Hủy**,
   mở lại đề xuất rồi bấm **Áp dụng**. Tải lại và mở Thực đơn. Kỳ của hồ sơ Minh
   với cùng câu là **01/12–30/12/2026**.
2. Gửi “Lập thực đơn cho 2 người, bắt đầu 22/12, tránh tôm”, rồi lần lượt trả lời
   “30 ngày”, “3 triệu”, “trưa và tối”. Chat chỉ mở xem trước sau khi đủ dữ liệu.
   Thử lại với hạn mức **1.000 đ** để thấy lý do thiếu ngân sách.
3. Gửi “Đổi bữa tối ngày 23/12 giúp mình” rồi bấm **Xem trước đổi món**. So món cũ,
   món thay thế, chênh lệch và tổng mới. Áp dụng rồi tải lại. Chỉ bữa tối 23/12 đổi.
   Thử “Đổi một bữa giúp mình” rồi trả lời “23/12”, “tối” để kiểm hỏi bổ sung.
4. Tạo nút xem trước đổi bữa tối 23/12, đóng chat rồi ghi bữa đó đã ăn với
   **25.000 đ** trong Thực đơn. Mở chat và thử nút cũ. Gửi lại yêu cầu đổi bữa và
   yêu cầu lập thực đơn mới. Nút cũ phải hết hiệu lực, bữa đã ăn được giải thích
   và thay thực đơn bị chặn. Lịch sử có một giao dịch và số dư là **3.975.000 đ**.

### Kết quả

- **Bộ test** `python -B tools/run_tests.py` đạt **967/967**, từ nền **953** và
  **14** test mới. Có ca lưu từ store khác khi đang xem trước, nút cũ, bữa đã bỏ,
  ngày trùng, đầu vào mơ hồ và đọc lại bản lưu.
- **Web tự động** trên Chromium 156 headless đạt **10/10** ca mới. Đã kiểm gửi
  chat bằng Enter, Hủy, Escape, Áp dụng hai lần, tải lại, đổi hồ sơ, Lịch sử,
  số dư và hộp xem trước ở 320 px. Hồi quy chat Thử khoản chi và đề xuất 7 ngày
  đều đạt. Đề xuất 7 ngày **159.000 đ** nằm trong trần **160.000 đ**, giữ
  **2** giao dịch và số dư **3.500.000 đ** sau áp dụng.
- **Chưa kiểm** bằng tay, với trình đọc màn hình hoặc trên thiết bị cảm ứng.
  Ca lưu từ tab khác được kiểm bằng hai store dùng chung kho trong bộ test.

## 03/12/2026 · Mục 4.3: Thanh kéo giá và gợi ý cân đối

Nhánh `feature/budget-balance-suggestions` tách từ
`dde87a443eed29cdd3a167ac678559cf280ebded` trên `feature/meal-planner-preferences`.

- **Tổng quan → Thử khoản chi** có ô giá và thanh kéo dùng chung giá của bản nháp.
  Thanh kéo mở ở khoảng **0–2.000.000 đ**, mở rộng khi nhập giá cao hơn. Giá lẻ đến
  từng đồng giữ đúng giữa hai ô. Giá sai ẩn kết quả và gợi ý cho đến khi có giá hợp lệ.
- Khi còn thiếu trong kỳ, **Gợi ý cân đối** liệt kê từng lượt chi tùy chọn có thật,
  với số tiền có thể giảm nếu bỏ cả lượt đó. Gợi ý chỉ xét khoản đang tính trong
  kỳ từ ngày tham chiếu trở đi. Các khoản cố định của hồ sơ, khoản đã bỏ, khoản
  đã ghi thanh toán và khoản đang thử được loại ra. Khoản lặp đang tính trong dự
  kiến được xét từng lượt đã có. Tổng giảm được đối chiếu riêng với phần thiếu để
  trả chi phí và phần thiếu để vừa trả chi phí vừa giữ dự phòng.
- Kéo giá, nhập giá và xem gợi ý chỉ thay đổi bản nháp. Hủy giữ nguyên bản lưu,
  Lịch sử và số dư thực tế.

### Cách chạy lại và kết quả

Dùng hồ sơ thử **Demo 4.000.000 đ** với bản lưu mẫu có kỳ **22–23/12/2026**, số dư
**600.000 đ** và dự phòng **50.000 đ**. Đặt tiền trọ **200.000 đ**, tiền ăn cơ bản
**100.000 đ**, cà phê **100.000 đ** đến hạn ngày 22/12 và sách **60.000 đ** đến hạn
ngày 23/12. Kỳ ngắn giữ ca thử độc lập với các khoản lặp ở những ngày sau.

1. Kéo thanh giá, rồi gõ lại đúng giá đó. Trên Chromium đã kéo tới **61.157 đ**,
   cả hai thao tác cho **14.421 đ/ngày**. Nhập **2.500.001 đ** để thử mở rộng thanh.
2. Nhập **220.000 đ**. Hai gợi ý **100.000 đ** và **60.000 đ** bù đủ phần thiếu.
   Đổi giá thành **320.000 đ**. Vẫn giảm được **160.000 đ**, còn thiếu **20.000 đ**
   để trả chi phí và **70.000 đ** để vừa trả chi phí vừa giữ dự phòng.
3. Với cà phê và sách đã bỏ, thử giá **360.000 đ**. App báo chưa có khoản tùy chọn
   phù hợp, còn thiếu **60.000 đ** chi phí và **110.000 đ** tính cả dự phòng.
   Bấm Hủy và tải lại để đối chiếu bản lưu cùng số dư **600.000 đ**.

`python -B tools/run_tests.py` đạt **929/929**, gồm 5 test mới. Các bước trên đạt
trên **Chromium headless**. Đã kiểm thêm giá sai, loại khoản đang sửa khỏi gợi ý
và hộp thử ở **320/360 px**.

## 03/12/2026 · FS-07: Số người và sở thích khi lập thực đơn

Nhánh `feature/meal-planner-preferences` tách từ
`663604f4983b79d3ab90439500375b1d415aa50b` trên `integration/onboarding-and-ingredients`.

- Form **Thực đơn** nhận **1–20 người**, mặc định **1**. Ngân sách là tổng cho cả kỳ và
  tất cả người ăn. Mục **Sở thích ăn uống** cho chọn nhiều món thích, món cần tránh
  và nguyên liệu cần tránh. Bộ tính ưu tiên món thích khi phù hợp và loại món khớp
  điều kiện cần tránh khi lập, đổi món hoặc xếp lại bữa.
- Danh sách lựa chọn dùng cùng danh mục với bộ tính, kể cả món giá thấp theo ngân sách,
  số ngày và số người. Nếu đổi đầu vào khiến một lựa chọn nằm ngoài danh mục hiện tại,
  form giữ và đánh dấu lựa chọn đó để người dùng tự bỏ trước khi lưu.
- Số người và sở thích lưu bằng `people`, `likes`, `avoid` trong thực đơn của từng hồ sơ.
  Màn Thực đơn hiện lại lựa chọn đã lưu. Giá bữa và định lượng dùng giá, lượng mỗi
  khẩu phần nhân số người. Tồn kho và danh sách mua vẫn thuộc lượt riêng.

### Cách chạy lại và kết quả

1. Ở Minh, lập thực đơn ngày **02/12/2026**, hai người, hai bữa trưa và tối, tổng
   **240.000 đ**. Chọn thích **Cơm bò xào rau**, tránh **Phở bò** và **tôm**. Bữa trưa
   Cơm bò xào rau có giá **100.000 đ**, định lượng **200 g** cho mỗi loại gạo, rau và
   thịt bò. Tổng hai bữa **184.000 đ**.
2. Đổi bữa trưa sang **Bún thịt nướng**, **80.000 đ**. Ghi chi ăn uống **130.000 đ**
   ngày **02/12**, rồi xếp lại. Hai bữa dự kiến đổi thành **Cơm chay** và **Cơm khổ qua
   xào trứng**, tổng **108.000 đ**. Cả lúc lập, đổi và xếp lại đều giữ bộ lọc cần tránh.
3. Đổi sang Lan. Lập kỳ **30 ngày**, **1 người**, **3 bữa/ngày**, tổng **300.000 đ**.
   Chọn thích **Cháo gói**, tránh **Mì gói**. Danh mục giá thấp lập đủ **90 bữa** với
   tổng **300.000 đ**. Tải lại rồi quay về Minh, đối chiếu các lựa chọn và hai bản lưu.

`python -B tools/run_tests.py` đạt **924/924**, gồm 3 test mới. Các bước trên đạt trên
**Chromium headless**. Đã kiểm số người **0** bị từ chối và form ở **320/360 px**.

## 03/12/2026 · Mục 4.2: Hồ sơ Minh, Lan và làm quen

Nhánh `feature/demo-profiles-onboarding` tách từ
`c9da6c21be6b4c69b05425aec804474fc2b138f0`, commit Khẩu phần vừa ngân sách trên
`feature/affordable-meal-catalog`. SHA trong yêu cầu thiếu đoạn `804`.

- Hồ sơ mới trả lời bốn câu một chạm, có thể quay lại sửa đáp án, rồi chọn Minh hoặc Lan.
  Câu cuối chọn cách giải thích ngân sách ngắn gọn hoặc từng bước. Câu hỏi trực tiếp về cách
  tính vẫn hiện các bước. Các câu trả lời là sở thích giao tiếp của phiên chọn hồ sơ.
- Minh dùng số dư mẫu **10.800.000 đ**, Lan **4.500.000 đ**. Kỳ mẫu của cả hai là
  **01–31/12/2026**. Thu nhập **12.000.000 đ/tháng** của Minh là số tham khảo.
  Với số dư tự nhập, chi phí dự kiến vẫn là dữ liệu mẫu. Tổng quan, Lịch sử và các trang
  khác đều có nhãn hồ sơ và **Dữ liệu mẫu**. Lịch sử mẫu của mỗi hồ sơ chỉ phục vụ
  nhận diện và giải thích khoản lặp. Sổ giao dịch mới bắt đầu trống.
- **Thiết lập → Đổi hồ sơ**. Hồ sơ đã có bản lưu mở lại kế hoạch đang dùng và giữ
  số dư đã lưu. `fishstream:active-demo:v1` lưu hồ sơ chọn gần nhất, mốc và bốn câu
  trả lời. Bản lưu kế hoạch, giao dịch, thực đơn và phản hồi khoản lặp dùng khóa
  `fishstream:v1:<hồ sơ>:<mốc>`. Khi trình duyệt chặn ghi, app báo chỉ giữ trong phiên
  và giữ riêng dữ liệu từng hồ sơ khi đổi qua lại.
- **Mở demo 4.000.000 đ** ở đầu làm quen hoặc bước chọn hồ sơ để chạy lại ca cũ.
  Demo giữ mốc **22/12/2026** và khóa cũ. Nếu trình duyệt đã có bản lưu demo cũ
  và chưa chọn hồ sơ mới, app mở lại kế hoạch đó.

### Chạy lại trên web

1. Chạy `python -B tools/serve.py`, mở app bằng hồ sơ thử mới. Trả lời hai câu,
   bấm **Quay lại**, sửa câu 2 rồi trả lời đủ bốn câu. Chọn **Minh**. Thử ô trống,
   số âm, số lẻ, ký tự và **1.000.000.001 đ**. App báo lỗi và chưa ghi bản lưu.
   Nhập **0**; sau tải lại vẫn thấy **0 đ**.
2. Trong **Thiết lập**, lưu **9.000.000 đ**. Ở Tổng quan, bỏ khoản **Chợ cuối tuần**
   đến hạn **07/12**. Lập thực đơn 3 ngày, hai bữa mỗi ngày, từ **01/12**, rồi ghi
   một khoản chi ăn uống **100.000 đ** ở Lịch sử. Minh còn **8.900.000 đ**.
3. Đổi sang Lan, dùng số dư mẫu **4.500.000 đ** và tải lại. Lan giữ số dư mẫu, sổ
   trống, chưa lập thực đơn và khoản Chợ cuối tuần của Lan vẫn là đề xuất **155.000 đ**.
   Đổi lại Minh bằng **Mở kế hoạch**. Số dư **8.900.000 đ**, một giao dịch, sáu bữa và
   phản hồi **Đã bỏ** của Minh đều khôi phục. Hai bản lưu giữ nguyên khi chuyển hồ sơ.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` đạt **914/914**, gồm 5 test mới cho làm quen và hồ sơ.
- **Chromium headless** đã chạy đủ ba bước, kiểm sở thích trả lời ngắn và cách tính
  theo yêu cầu, mở lại demo **4.000.000 đ** sau tải lại và kiểm form ở **320/360 px**.
- **Hồi quy trên web** FS-05 bỏ, tải lại, khôi phục giữ đúng dự kiến, số dư và Lịch sử.
  Đổi món Hủy giữ bản lưu, Áp dụng rồi tải lại chỉ đổi bữa đã chọn. Đề xuất cũ vẫn bị
  chặn khi tab khác bỏ một khoản lặp. Chưa kiểm tay hoặc trên thiết bị thật.

## 03/12/2026 · Chặng 5: Nguyên liệu ước tính (FS-07)

Nhánh `feature/meal-ingredient-quantities` tạo từ `c9da6c21be6b4c69b05425aec804474fc2b138f0`.

- Màn **Thực đơn** có mục **Nguyên liệu ước tính**, ghi rõ là số liệu ước tính cho demo. Cộng định lượng mẫu
  một khẩu phần (`src/data/sample-portions.js`) nhân số người, chỉ cho bữa **tự nấu chưa thực hiện**; chỉ cộng các
  dòng cùng tên và cùng đơn vị. Bữa mua ngoài không tính. Danh sách tính lại khi đổi món, xếp lại hoặc ghi bữa.
- Danh sách tên `ingredients` của món giữ nguyên nên bộ lọc sở thích và món cần tránh không đổi. Định lượng nằm
  trong trường riêng. **Cháo gói, Mì gói, Hủ tiếu gói** chưa khai báo định lượng, nên được liệt kê riêng và không cộng.
- Chỉ để xem: không lưu thêm vào bản lưu, không có tồn kho, không có danh sách mua, không trừ nguyên liệu sẵn có.
  Định lượng là số minh họa, không phải công thức đã kiểm chứng.
- Kết quả: `python -B tools/run_tests.py` **916/916** (909 test nền, thêm 7 test trong `tests/ingredients.test.js`), kiểm đột biến
  **7/7**. Web tự động trên Edge 158 headless: nguyên liệu **13/13** (gạo **400 g** cho 2 người; đổi món và ghi bữa
  cập nhật; tải lại giữ đúng; 320 px). Hồi quy: đổi món **19/19**, lập thực đơn và ghi chi ăn **26/26** (kịch bản cũ
  đòi bản lưu phiên bản 5, nay kế hoạch mẫu có khoản lặp FS-05 nên ghi phiên bản 8; commit nền cũng vậy). Chưa kiểm tay.

## 03/12/2026 · Tích hợp Chặng 7 với hồ sơ mẫu Minh/Lan (`integration/stage7-auth-sync`)

Nhánh `integration/stage7-auth-sync` tạo từ `2fe6434c5635db2f4f7ea1d7685527931a6a45b0` (Chặng 3–5 đầy đủ, có
onboarding và hồ sơ Minh/Lan, 929 test), rồi merge `7cab4f218cd849032d9e19ae56ec1882bfd6daf5` (Chặng 7 cơ bản).
Chưa merge vào `main`.

### Đã làm

- **Xung đột merge** ở `main.js`, `app.js`, `shell.js`, `styles.css`, `handoff.md`: giữ cả hai phía. Header vừa có
  nhãn hồ sơ (*Minh · Dữ liệu mẫu*) vừa có góc tài khoản; `mountApp` nhận cả `onSwitchProfile` lẫn `account`.
- **Tách dữ liệu khách và cloud:**
  - `main.js` tạo adapter đồng bộ rồi gọi `mountDemo` (không còn mở store trực tiếp). Mỗi lần đăng nhập, đăng xuất
    hoặc tải lại bản cloud, `main.js` gỡ app và dựng lại `mountDemo` từ đầu, nên không có store nào dùng chung giữa
    khách và tài khoản.
  - *Chế độ khách*: đi đúng luồng cũ của `demo.js` (onboarding, khóa hồ sơ đang dùng
    `fishstream:active-demo:v1`, bản lưu `fishstream:v1:<hồ sơ>:<mốc>` trong `localStorage`).
  - *Chế độ cloud*: mỗi tài khoản một bản lưu; hồ sơ được chọn theo `profileId` trong bản lưu cloud (chưa có bản
    lưu thì mở hồ sơ *Demo 4.000.000 đ*). Khi đăng nhập không có nút **Đổi hồ sơ**, vì đổi hồ sơ sẽ ghi một bản lưu
    thứ hai vào cùng dòng cloud.
  - Adapter nhận `isPlanKey`/`keyOf` từ `demo.js` thay cho một khóa cố định, nên đẩy và nạp đúng khóa của hồ sơ
    đang mở. Ở chế độ cloud, `localStorage` của khách không bị ghi.
- **Dữ liệu mẫu cloud** (`supabase/demo-states.json`): sinh lại bằng store của app trên đúng hồ sơ Minh (mốc
  01/12/2026, số dư **7.755.000 đ**, có thu *Thưởng dự án*, thực đơn 01–07/12) và Lan (**5.025.000 đ**, có thu
  *Học bổng*, thực đơn 01–07/12), schema 8.
- **Test:** `tests/sync.test.js` chuyển sang hồ sơ Minh/Lan; thêm `tests/stage7-integration.test.js` (4 ca, đi đúng
  đường của `main.js`).

### Kết quả

- `python -B tools/run_tests.py`: **946/946**. Mốc trước khi thêm ca tích hợp là **942** (929 của `2fe6434` + 13 của
  Chặng 7), không phải 945: con số "thêm 16" báo trước đây là đếm sai, Chặng 7 thêm 13 test.
- **Kiểm đột biến** phần nối tích hợp (`main.js`, `demo.js`, adapter): 6 lỗi chèn, bắt cả 6.
- **Web tự động** (Edge headless, bấm và gõ thật qua CDP): **23/23**.
  - *Ca 1, app thật, không cấu hình Supabase:* làm quen → Minh 10.800.000 đ → sửa 9.000.000 đ → đổi Lan 4.500.000 đ
    → tải lại vẫn Lan → quay lại Minh, tải lại vẫn 9.000.000 đ.
  - *Ca 2–4 dùng **Supabase giả*** (bản sao app có cấu hình giả, SDK tải từ CDN bị chặn và thay bằng SDK giả lưu trong
    `localStorage`):
    - Khách Lan 3.333.000 đ → đăng nhập Minh: hồ sơ Minh 7.755.000 đ, Lịch sử có *Thưởng dự án*, Thực đơn 14 bữa,
      không có nút Đổi hồ sơ, Thử khoản chi rồi chốt 100.000 đ lên cloud version 2, `localStorage` khách không đổi.
    - Đăng xuất về khách Lan 3.333.000 đ → đăng nhập Lan 5.025.000 đ, tải lại trang vẫn Lan → đăng xuất về khách,
      dữ liệu khách giữ nguyên; bản cloud của Minh không bị phiên Lan đụng tới.
    - Hai tab cùng Minh: tab A lưu 8.000.000 đ (version 3); tab B đang giữ bản cũ lưu 1.000.000 đ thì nhận *Xung đột
      dữ liệu cloud*, cloud vẫn 8.000.000 đ version 3; bấm tải lại thì tab B thấy 8.000.000 đ. Rộng 320 px không cuộn
      ngang; console không lỗi (trừ 404 tệp cấu hình ở ca 1, là cách dò cấu hình).
  - Ca trong `tests/stage7-integration.test.js` cũng dùng Supabase giả (`tests/fake-cloud.js`).
- **Chưa kiểm với Supabase thật:** Auth thật (đăng nhập, đăng ký, phiên còn hạn khi tải lại), RLS và bốn policy
  thật, SDK `@supabase/supabase-js` thật từ CDN, điều kiện `version` trên PostgREST thật, script
  `tools/seed_supabase_demo.py` với một dự án thật, deploy. Chưa kiểm tay.

### Sửa quyền bảng và xử lý mất phiên

Thay đổi trên `integration/stage7-auth-sync`, nền `cb06af13f97c9f9c3dc52328141b27b7640390fd`.

- `supabase/schema.sql` thu hồi quyền mặc định trên `user_states` và cấp lại `SELECT`, `INSERT`,
  `UPDATE` cho `authenticated` và `service_role`. `anon` và `PUBLIC` không có quyền trên bảng.
  RLS tiếp tục dùng `auth.uid()` cho người dùng đã đăng nhập.
- **Đăng xuất** gọi SDK với `scope: 'local'`. Khi nhận `SIGNED_OUT` hoặc REST từ chối JWT,
  app dừng hàng đợi đồng bộ của phiên đó, quay về bản khách và báo **Cần đăng nhập lại**.
  Kết quả đọc hoặc ghi đến trễ không đổi bản lưu, phiên bản hay hàng đợi của phiên mới.
  Yêu cầu ghi đã tới máy chủ có thể hoàn tất trên tài khoản cũ. Dữ liệu khách giữ nguyên.
- `python -B tools/run_tests.py` đạt **953/953** trên Chromium headless, gồm 7 test hồi quy mới
  với Supabase giả. Đã kiểm tùy chọn đăng xuất, sự kiện mất phiên, phản hồi REST, phiên mới
  lưu khi phiên cũ còn chờ, và giao diện quay về đúng dữ liệu khách rồi đăng nhập lại.
- **PostgreSQL 16 cục bộ** chạy schema hai lần với các role và `auth.uid()` mô phỏng Supabase.
  Đã kiểm `anon` bị từ chối, `authenticated` đọc, chèn và cập nhật đúng dòng của mình,
  `service_role` đọc và ghi được, và bản ghi có sẵn còn nguyên sau khi chạy lại schema.
- **Còn chờ Supabase thật** chạy schema hai lần trên dự án thử, đăng nhập cùng tài khoản
  trong hai phiên trình duyệt độc lập, đăng xuất một phiên và xác nhận phiên kia vẫn đồng bộ.
  Kiểm một phiên bị thu hồi hoặc hết hạn và đối chiếu thông báo, quyền PostgREST cùng dữ liệu khách.

## 03/12/2026 · Chặng 7 (mức cơ bản): Tài khoản và đồng bộ qua Supabase

Nhánh `feature/stage7-supabase-auth-sync` tạo từ `c9da6c21be6b4c69b05425aec804474fc2b138f0`
(đầu `feature/affordable-meal-catalog`, 909 test ở mốc nền). Không đụng bộ tính và màn hình Chặng 1–5, ngoài
header (`shell.js` nhận thêm góc tài khoản) và `app.js` (gắn góc tài khoản, `reload` nhận câu báo).

### Đã làm

- **Hai chế độ lưu** (`src/sync/sync-adapter.js`): *chế độ khách / cục bộ* dùng `localStorage` như cũ khi không có
  cấu hình hoặc chưa đăng nhập; *chế độ cloud* dùng kho trong bộ nhớ của riêng tài khoản, nạp từ `user_states` khi
  đăng nhập hoặc khi mở app còn phiên. Store giữ nguyên, chỉ nhận `getStorage` từ adapter.
- **Đồng bộ và khóa lạc quan:** mỗi lần store lưu, adapter đẩy `state_json` lên Supabase với điều kiện
  `version = version đang giữ` rồi đặt `version + 1` (các lần lưu liền nhau được gom). Không dòng nào khớp thì báo
  xung đột, ngừng đẩy và hiện nút **Tải lại bản mới nhất từ cloud**; không ghi đè. Kết quả trễ của phiên cũ (đã
  đăng xuất) không ghi vào phiên mới.
- **Cấu hình:** `src/config/supabase-config.js` (gitignore; mẫu `supabase-config.example.js`) đọc bằng `import()`
  động. Thiếu tệp, thiếu khóa hoặc URL sai thì chế độ khách. SDK `@supabase/supabase-js@2.45.4` nạp từ jsDelivr ESM
  chỉ khi có cấu hình; tải lỗi cũng về chế độ khách. Ở chế độ khách, trình duyệt ghi một lỗi 404 cho tệp cấu hình
  thiếu: đây là cách dò cấu hình, không ảnh hưởng app.
- **Giao diện** (`src/ui/account.js`): huy hiệu *Chế độ khách / cục bộ*, *Đang tải từ cloud...*, *Đang lưu...*,
  *Đã đồng bộ cloud*, *Xung đột dữ liệu cloud*, *Chưa đồng bộ được cloud*; email; nút **Đăng nhập / Đăng ký**,
  **Đăng xuất**; hộp đăng nhập có **Điền tài khoản Minh / Lan**, **Đăng nhập**, **Đăng ký**, **Dùng thử chế độ khách**.
  Không có cấu hình thì chỉ hiện huy hiệu.
- **Supabase:** `supabase/schema.sql` (bảng `user_states`, trigger `updated_at`, RLS và bốn policy theo
  `auth.uid()`); `supabase/demo-states.json` (bản lưu mẫu của Minh và Lan, sinh bằng chính store của app);
  `tools/seed_supabase_demo.py` (thư viện chuẩn, Auth Admin API + PostgREST, chạy lại an toàn); `.env.example`;
  hướng dẫn [supabase-setup.md](supabase-setup.md).
- **Quyết định:** đăng nhập lần đầu (chưa có dòng cloud) mở hồ sơ mẫu, không chép dữ liệu khách lên cloud; đăng xuất
  quay về dữ liệu khách của trình duyệt. Thay đổi chưa đồng bộ của tab đang xung đột bị bỏ khi tải lại bản mới.
  Không có mời thành viên hay chia chi phí (Chặng 6, Phase 2).

### Cách chạy thử

- **Không có Supabase:** `python -B tools/serve.py`, mở `http://127.0.0.1:8000/`. Header ghi *Chế độ khách / cục bộ*;
  mọi luồng cũ chạy như trước.
- **Có Supabase:** làm theo [supabase-setup.md](supabase-setup.md): chạy `supabase/schema.sql`, tắt *Confirm email*,
  điền `src/config/supabase-config.js`, điền `.env` rồi `python -B tools/seed_supabase_demo.py`. Mở app, bấm
  **Đăng nhập / Đăng ký → Điền tài khoản Minh → Đăng nhập**: hồ sơ Minh, số dư **7.755.000 đ**. Tài khoản Lan: hồ
  sơ Lan, **5.025.000 đ** (dữ liệu mẫu đã sinh lại khi tích hợp, xem mục tích hợp ở trên).
  Mở hai tab cùng tài khoản, sửa Thiết lập ở cả hai: tab lưu sau thấy cảnh báo xung đột.

### Kết quả

- Trên `7cab4f2`, `python -B tools/run_tests.py` chạy **922/922** (909 cũ, thêm 13 trong `tests/sync.test.js` với Supabase giả
  `tests/fake-cloud.js`): cấu hình thiếu hoặc sai, chế độ khách, đăng nhập sai/đúng, đăng ký, đăng xuất, tách dữ liệu
  theo `user_id` (kể cả RLS giả), tải dữ liệu khi mở app còn phiên, gom lần lưu, xung đột `version` khi hai phiên
  cùng ghi rồi tải lại, đổi phiên khi lần đẩy cũ còn chạy, lỗi mạng, lớp SDK (lọc `user_id` + `version`, mã 23505),
  dữ liệu mẫu mở được bằng app, giao diện tài khoản.
- **Kiểm đột biến:** 10 lỗi chèn vào adapter, lớp SDK, cấu hình và header; bắt 9. Lỗi còn lại là đột biến tương
  đương (`cache ?? getLocal()` cho cùng kết quả vì `cache` chỉ khác null ở chế độ cloud).
- **Web tự động** (Edge 158 headless): **16/16**. Chế độ khách (không cấu hình, lưu và tải lại, 320 px) và chế độ cloud
  trên bản sao app có cấu hình giả, SDK tải từ CDN được chặn và thay bằng SDK giả lưu trong `localStorage`: đăng nhập
  sai/đúng bằng nút điền nhanh, lưu lên cloud (version 1 → 2), tải lại trang vẫn đăng nhập, hai tab xung đột rồi tải
  lại bản mới, đăng xuất, đăng nhập Lan thấy đúng dữ liệu của Lan.
- **Script nạp dữ liệu:** chạy hai lần với máy chủ Supabase giả dựng bằng thư viện chuẩn: lần đầu tạo hai tài khoản
  và dòng `version 1`, lần sau đặt lại mật khẩu và tăng `version`.
- **Chưa kiểm:** chưa chạy với một dự án Supabase thật (chưa có khóa trong môi trường làm việc), nên SDK thật, RLS
  thật và Auth thật chưa được nghiệm thu; chưa kiểm tay; chưa deploy lên Vercel, Netlify hoặc GitHub Pages.

## 03/12/2026 · Chặng 5: Đổi món cho một bữa (FS-07)

Nhánh `feature/swap-single-meal` tạo từ `667b8f81b59a971d52b67a9e0066a17a2f397927`.

- Màn **Thực đơn**: mỗi bữa chưa thực hiện có nút **Đổi món**; bữa đã ăn hoặc đã bỏ không có. Hộp xem trước
  (dùng chung hộp đề xuất xếp lại) nêu bữa, món cũ, món thay thế, chênh lệch và tổng dự kiến cả kỳ mới.
- Bộ tính là `swapMeal` có sẵn: giữ món các bữa khác, chọn món khác phù hợp loại bữa và món cần tránh trong phần
  ngân sách còn lại. Nếu chỉ tìm được phương án khi đổi thêm bữa khác, store trả `needs_other_changes` và hộp báo
  không có phương án đổi riêng; thiếu ngân sách cho cả phương án rẻ nhất thì nêu số thiếu. Hai trường hợp này ẩn Áp dụng.
- Chỉ lưu khi bấm **Áp dụng**, qua `applyMenuReplan` có sẵn: đề xuất gắn `revision` của kế hoạch và `scope` chỉ gồm
  bữa đã chọn, nên dữ liệu đổi sau khi xem trước hoặc tab khác đã lưu thì không áp dụng được.
- Kết quả: `python -B tools/run_tests.py` **898/898** (thêm 10 test trong `tests/meal-swap.test.js`). Web tự động
  trên Edge 158 headless **19/19**: Hủy, Escape, Áp dụng bấm đúp rồi tải lại (chỉ bữa đã chọn đổi, Lịch sử và số dư
  giữ nguyên), bữa đã ăn hoặc đã bỏ, cần đổi thêm bữa khác, thiếu ngân sách, tab khác đã lưu, 320 px. Hồi quy:
  FS-12 47/47, AI-2 42/42, Thực đơn 26/26. Chưa kiểm tay; chưa chọn được món cụ thể (bộ tính tự chọn món).

### Kiểm tích hợp với FS-05

Nhánh `integration/recurring-and-meal-swap` ghép Đổi món `8033e8d` vào FS-05 `54e75a0`.
`python -B tools/run_tests.py` đạt **906/906**. Đã kiểm trên Chromium headless với bản lưu thật.

- **FS-05** Bỏ khoản Chợ cuối tuần đưa dự kiến từ **3.206.000 đ** về **3.096.000 đ**.
  Tải lại giữ trạng thái đã bỏ, khôi phục đưa tổng về **3.206.000 đ**. Số dư thực tế
  **4.000.000 đ** và Lịch sử trống giữ nguyên.
- **Đổi món** Hủy giữ nguyên bản lưu. Áp dụng rồi tải lại chỉ đổi bữa trưa **23/12** từ
  Cơm bò xào rau sang Phở bò. Số dư **3.550.000 đ** và một giao dịch đã ghi giữ nguyên.
- **Hai tab** Mở xem trước đổi món ở tab A, rồi bỏ khoản Chợ cuối tuần ở tab B. Áp dụng
  tại tab A bị chặn và hiện nút **Tải bản mới**. Bản lưu của tab B giữ nguyên.
- **FS-12 và AI-2** Cả màn Thử ngân sách 7 ngày và chat mở đúng đề xuất **159.000 đ**
  trong trần **160.000 đ**.

## 02/12/2026 · Chặng 3: Sổ giao dịch, Lịch sử và Tiết kiệm thực tế (3.1–3.3)

Nhánh `feature/stage3-ledger-completion` tạo từ `4145a60c71ffa81aee8ec9e714757cb0c6ac827b`
(đầu `feature/ai-meal-replan`, 845 test ở mốc nền). Mã và tài liệu của chặng này nằm trong commit đầu tiên
của nhánh sau `4145a60`; chưa merge.

### Quyết định nghiệp vụ đã chọn

- **Sổ chỉ ghi thêm.** Đảo là một dòng `type: 'reversal'` có `reverses` trỏ tới giao dịch gốc. Sửa là đảo
  giao dịch gốc rồi ghi bản thay thế có `replaces`, trong cùng một lần lưu. Giao dịch gốc giữ nguyên làm dấu
  vết. Mọi tổng chỉ tính giao dịch còn hiệu lực (`effectiveTransactions` trong `src/core/ledger.js`).
- **Số dư** vẫn lưu trực tiếp như trước. Mỗi lần ghi, sửa hoặc đảo tính số dư mới trong cùng lần lưu và
  không cho số dư âm. Khai báo lại số dư trong Thiết lập vẫn ghi đè (quyết định còn mở).
- **Khoản thu** (`type: 'income'`) không có danh mục. **Khoản chi phát sinh** có một trong năm danh mục:
  Ăn uống (`food`), Nhà ở, Đi lại, Học tập, Khác. Đặc tả chưa liệt kê danh mục nên dùng bộ tối thiểu này.
- **Tiền trọ và tiền ăn** trả được như khoản mua đã chốt, kể cả trả một phần. Thanh toán tiền trọ mang danh mục
  Nhà ở; thanh toán tiền ăn mang danh mục Ăn uống, nên **một giao dịch** vừa trừ phần còn phải trả của khoản
  dự kiến, vừa vào Lịch sử, Thực đơn và Thử ngân sách 7 ngày. Hai khoản này vẫn không sửa, không xóa được.
- **Sửa giao dịch** chỉ đổi tên, số tiền, ngày và danh mục; loại và liên kết không đổi. Thanh toán khoản dự kiến
  không được làm phần đã trả vượt giá khoản. Giao dịch gắn với bữa phải giữ danh mục Ăn uống và ngày trong kỳ
  thực đơn. Thanh toán khoản mua từ bản cũ chưa có danh mục thì giữ không danh mục.
- **Đảo** giao dịch gắn với bữa đưa bữa về chưa thực hiện (phiên bản thực đơn tăng, đề xuất cũ hết hiệu lực).
  Đảo thanh toán làm khoản quay về `confirmed` nếu đã `paid`. Khoản đã từng có giao dịch vẫn khóa Sửa, Xóa.
- **Lần ghi tiền đã dành** sửa được số tiền (ngày ghi giữ nguyên nên vẫn thuộc tháng cũ) hoặc xóa, đều phải xác
  nhận. Vẫn theo G5: số dư và sổ giao dịch không đổi. Sửa, xóa vẫn làm được khi mục tiêu đã đủ tiền.
- **Bản lưu 7** chỉ dùng khi có khoản thu, dòng đảo, bản sửa, danh mục ngoài Ăn uống hoặc thanh toán có danh
  mục. Bản chỉ có dữ liệu cũ vẫn ghi phiên bản 4, 5 hoặc 6. App đọc phiên bản 1–7; bản 1–6 chứa sổ mở rộng
  bị coi là hỏng và được sao lưu.

### Cách thử lại trên web

Chạy `python -B tools/serve.py`, mở `http://127.0.0.1:8000/` bằng hồ sơ trình duyệt thử mới.

1. **Sổ:** Lịch sử → **Ghi khoản thu chi** → Khoản thu “Làm thêm” **500.000** → số dư **4.500.000 đ**.
   Ghi khoản chi “Sửa xe” **200.000**, danh mục Đi lại → **4.300.000 đ**. Bấm **Sửa** ở dòng đó, nhập
   **250.000**, **Xem lại** (thấy 200.000 → 250.000 và 4.300.000 → 4.250.000), **Xác nhận sửa** → **4.250.000 đ**.
   Bấm **Đảo** ở dòng “Bản sửa”, **Xác nhận đảo** → **4.500.000 đ**. Tải lại: Lịch sử 5 dòng, chỉ khoản thu còn Sửa, Đảo.
2. **Thanh toán:** chốt khoản **400.000**, Ghi nhận thanh toán **150.000** → còn phải trả **250.000**. Lịch sử →
   Đảo lần trả → còn phải trả **400.000**, số dư tăng lại **150.000**. Thử thêm trả đủ rồi đảo; trả tiền trọ
   **2.000.000** và tiền ăn **300.000** ở Tổng quan.
3. **Ăn uống:** Công cụ → Thực đơn từ **18/12/2026**, 7 ngày; ghi bữa đầu **200.000**. Trả tiền ăn **300.000**.
   Ở Lịch sử, sửa giao dịch của bữa và đổi danh mục một khoản chi ăn uống, rồi đối chiếu Thực đơn và Thử ngân
   sách 7 ngày (630.000 đ từ 18/12). Đảo giao dịch của bữa: bữa đầu về chưa thực hiện.
4. **Tiết kiệm:** chốt lộ trình Giảm tổng, chốt khoản **800.000**, ghi **2.200.000** (đã dành 8.200.000, tháng 9).
   Sửa lần ghi thành **3.000.000** → **9.000.000**, tháng 8. Xóa lần ghi → **6.000.000**, tháng 9.

### Kết quả

- `python -B tools/run_tests.py` chạy **877 test, 877 đạt, 0 sai** (845 ở mốc nền, thêm 32 test trong
  `tests/ledger-correction.test.js` và `tests/ledger-ui.test.js`). Bảy test cũ được sửa theo hành vi mới:
  tiền trọ, tiền ăn nay có nút và luồng thanh toán; dòng Lịch sử có thêm nút Sửa, Đảo; mã "bản lưu mới hơn"
  trong test đổi từ 7 sang 8.
- **Kiểm đột biến:** chèn 19 lỗi vào sổ, Thực đơn, store, lưu trữ, tiến độ mục tiêu và Lịch sử; bộ test bắt
  **19/19** (lần đầu lọt một lỗi ở kiểm tra loại của bản sửa khi đọc bản lưu, đã thêm test riêng).
- **Web, thao tác tự động** trên Microsoft Edge 158.0.4370.45 headless, hồ sơ thử mới, chuột và bàn phím thật
  qua DevTools: **43/43** bước đạt.
  - Sổ: 4.000.000 → thu 500.000 → chi 200.000 = **4.300.000**; sửa 250.000 qua Xem lại, Quay lại, bấm đúp
    xác nhận = **4.250.000**, ghi một lần; đảo = **4.500.000**; Hủy, Escape không ghi; tải lại giữ 5 dòng.
    Ở 320 px, Lịch sử và hộp Sửa không cuộn ngang.
  - Thanh toán: trả 150.000 còn **250.000**; đảo còn **400.000**, số dư 3.850.000 → **4.000.000**. Trả đủ rồi
    đảo về còn phải trả 400.000. Tiền trọ 2.000.000 (Nhà ở, Đã thanh toán), tiền ăn 300.000 (Ăn uống, Trả
    một phần); tải lại đúng.
  - Ăn uống: Thực đơn và kỳ thử 630.000 đ từ 18/12 cùng **600.000** (bữa 200.000, đi chợ 100.000, tiền ăn
    300.000); sửa bữa 250.000 → **650.000**, Vượt 20.000; đổi đi chợ sang Khác → **550.000**; ngày ngoài kỳ
    và đổi danh mục của bữa bị chặn; đảo bữa → **300.000**, bữa về chưa thực hiện, số dư 3.600.000; tải lại đúng.
  - Tiết kiệm: 2.200.000 → **8.200.000**, tháng 9; sửa 3.000.000 → **9.000.000**, tháng 8; Hủy, Escape không
    đổi; xóa → **6.000.000**, tháng 9; số dư 4.000.000 và sổ trống sau mỗi bước, kể cả sau tải lại.
- **Hồi quy trên web:** ghi chi ăn uống và Thực đơn **26/26**; Tiết kiệm thực tế **40/40**; FS-11 **57/57**;
  FS-12 **47/47**; AI-2 **42/42**; trả một phần **51/51** (chạy lại ngày 03/12/2026). Lượt đầu trả một phần
  là 49/50 do một kiểm tra tĩnh đòi mã nguồn ghi `SCHEMA_VERSION = 4` (đã là 6 từ mục 3.3). Kịch bản nay kiểm
  bản lưu thật của ca đó: sổ chỉ có thanh toán khoản mua nên ghi **phiên bản 4**, đúng một giao dịch
  150.000 đ, số dư 3.850.000 đ, còn phải trả 250.000 đ; tải lại hai lần không trừ tiền lần nữa. Kịch bản FS-11
  và trả một phần cũ bấm nút `[data-pay]` đầu tiên, nay là nút của tiền trọ, nên chạy bản sao chỉ rõ khoản
  mua thêm.
- **Hai tab cùng sửa một giao dịch:** **15/15** bước tự động đạt trên Edge headless tại commit
  `df763f4`. Tab giữ bản cũ bị chặn khi xác nhận. Chưa kiểm tay.
- **Chưa kiểm:** kiểm tay của người dùng; trình đọc màn hình; trình duyệt có giao diện; thiết bị cảm ứng;
  bàn phím trong các hộp Sửa, Đảo và Ghi khoản thu chi.

### Việc còn mở

- Điều chỉnh số dư trong Thiết lập vẫn ghi đè, chưa tạo bút toán điều chỉnh.
- Chưa có lọc Lịch sử theo danh mục, kỳ; chưa có hạn mức theo danh mục.
- Chưa có luồng chuyển tiền từ số dư sang mục tiêu (nằm ngoài phạm vi lượt này).
- Ghi “Ghi chi ăn uống” từ Lịch sử chưa gắn với khoản dự kiến tiền ăn; muốn trừ vào khoản tiền ăn thì dùng
  Ghi nhận thanh toán ở Tổng quan.

## 02/12/2026 · AI-2 — Nghiệm thu chat xếp lại bữa theo kỳ thử 7 ngày

Nhánh `feature/ai-meal-replan`, commit đã kiểm
`79b7e05c328b9e0327b772a4cb7978363ea3dd8a` (tách từ `f8082be`, FS-12).
Dữ liệu thử lấy từ mục 5.3 bên dưới.

### Kết quả

**Đạt nghiệm thu.**

- **Web:** lượt cuối đạt **42/42** bước kiểm tự động trên Microsoft Edge 158.0.4370.45
  headless, hồ sơ trình duyệt thử mới. Câu hỏi được gõ bằng bàn phím và bấm đúng nút
  trong từng tin nhắn. Chưa có người dùng kiểm tay.
- **Bộ test:** `python -B tools/run_tests.py` đạt **845/845**.

### Bốn ca đã đạt

1. **Thiếu dữ liệu.** Có Thực đơn nhưng chưa bấm Thử ở kỳ thử: chat nói cần kỳ thử 7 ngày
   và chỉ đưa nút **Mở Thử ngân sách 7 ngày**. Có kỳ thử nhưng chưa có Thực đơn: chat nói
   cần lập Thực đơn và chỉ đưa nút **Mở Thực đơn**. Cả hai ca không mở hộp xem trước và
   không ghi bản lưu.
2. **Câu mơ hồ.** “Đổi món giúp mình” nhận câu hỏi lại về phạm vi (một bữa cụ thể hay các
   bữa còn lại theo kỳ thử 7 ngày). Câu trả lời không có nút và chưa mở hộp xem trước.
3. **Nút cũ.** Sau khi đổi kỳ thử, nút trong tin nhắn cũ hết hiệu lực: không mở đề xuất cũ
   hay đề xuất của kỳ mới, bản lưu giữ nguyên. Gửi lại yêu cầu thì nút mới mở đúng kỳ
   hiện tại. Nút cũng hết hiệu lực khi bấm Thử lại cùng giá trị hoặc khi rời màn thử.
4. **Luồng chính.** “Xếp lại các bữa còn lại cho vừa ngân sách 7 ngày” mở đúng hộp FS-12:
   đề xuất **159.000 đ** trong trần **160.000 đ**. Hủy giữ nguyên bản lưu. Áp dụng chỉ đổi
   `menu` và `revision`. Sau khi tải lại, Lịch sử vẫn **2 dòng** và số dư **3.500.000 đ**.

### Phạm vi còn lại

- Chat chưa hỗ trợ tiếp yêu cầu đổi một bữa cụ thể, dù câu hỏi lại có nêu lựa chọn này.
- Chưa kiểm: kiểm tay; bàn phím trong chat và trong hộp xem trước; trình đọc màn hình;
  trình duyệt có giao diện; thiết bị cảm ứng; ca tab khác sửa dữ liệu khi hộp được mở
  từ chat.

## 02/12/2026 · Mục 5.3: Điều chỉnh bữa còn lại từ kỳ thử 7 ngày (FS-12)

Nhánh `feature/trial7-meal-replan` tách từ `b8bd5e8c1d63a08d9302f3b8ecef633ca95aed45`
trên `feature/budget-trial-7d-ui` (827 test ở mốc nền).

### Quy tắc

- Chỉ đổi bữa `planned` từ ngày sau `asOf` trong phần giao của hai kỳ. Các bữa hôm nay,
  quá ngày, đã ăn, đã bỏ hoặc ngoài phạm vi được giữ nguyên. Mỗi kỳ có trần riêng bằng
  hạn mức trừ thực chi và chi phí dự kiến của các bữa `planned` được giữ trong kỳ đó.
  Trần Thực đơn còn trừ cam kết chưa trả theo bộ tính Thực đơn, hiện bằng 0.
  Bộ xếp món dùng trần nhỏ hơn. Tổng thực chi đọc theo ngày giao dịch từ sổ Ăn uống.
- Hộp xem trước hiển thị thực chi, dự kiến giữ chỗ, trần của từng kỳ, giá món trước/sau
  và lý do. **Áp dụng** chỉ hiện khi có món đổi phù hợp cả hai trần. **Hủy** và **Escape**
  bỏ đề xuất. Áp dụng chỉ lưu kế hoạch món. Sửa đầu vào, thay đổi kế hoạch hoặc lưu từ
  tab khác làm đề xuất cũ hết hiệu lực và cần xem lại trước khi áp dụng.
- Bình quân dùng **hạn mức của cả kỳ thử / 7 ngày** và **ngân sách Thực đơn / số ngày
  của cả kỳ Thực đơn**, mỗi kết quả chia thêm cho số người. Hộp nêu giả định kỳ thử
  dùng cùng số người và phạm vi bữa với Thực đơn. So sánh ngân sách với
  `10.000 × số người × số ngày` trước khi làm tròn số hiển thị. Chỉ cảnh báo khi nhỏ hơn.
  Khi thiếu số người, ngày hoặc phạm vi bữa, cần xác định phạm vi trước khi kết luận.
- Cảnh báo cho phép xem phép tính và tiếp tục với phương án hợp lệ. Câu hỏi về thực phẩm
  có sẵn hoặc bữa được hỗ trợ giúp làm rõ chi phí. App hiện chưa có dữ liệu để đưa hai
  yếu tố này vào phép tính. Cảnh báo không dùng để đánh giá dinh dưỡng, đặt giá 0 đ
  hay bỏ bữa.

### Cách chạy lại trên web

Chạy `python -B tools/serve.py` từ thư mục gốc. Dùng hồ sơ trình duyệt thử mới.
Để tái tạo đúng dữ liệu ca chính, chạy đoạn sau trong DevTools Console trên app
rồi tải lại. Dữ liệu thử này thay bản lưu demo trong hồ sơ đang mở.

```js
const { createStudentPlan } = await import('/src/data/sample-student.js');
const { addDays } = await import('/src/core/dates.js');
const plan = createStudentPlan();
const slots = ['lunch', 'dinner'];
const startDate = '2026-12-21';
const days = 6;
plan.revision = 1;
plan.balance = 3_500_000;
plan.menu = {
  budget: 860_000, days, startDate, slots, people: 1, version: 1,
  likes: { dishes: [], ingredients: [] }, avoid: { dishes: [], ingredients: [] },
  meals: Array.from({ length: days }, (_, i) => addDays(startDate, i)).flatMap((date) =>
    slots.map((slot) => ({
      id: `${date}:${slot}`, date, slot, dishId: 'bo-xao', name: 'Cơm bò xào rau', cost: 50_000,
      status: date === startDate && slot === 'lunch' ? 'eaten' : date <= plan.asOf ? 'skipped' : 'planned',
    }))),
};
plan.transactions = [
  { id: 'shared', type: 'expense', category: 'food', name: 'Ghi từ bữa ăn', amount: 450_000,
    date: startDate, mealId: `${startDate}:lunch` },
  { id: 'menu-only', type: 'expense', category: 'food', name: 'Ngoài kỳ thử', amount: 50_000, date: '2026-12-25' },
];
localStorage.setItem(`fishstream:v1:${plan.profileId}:${plan.asOf}`, JSON.stringify({
  schemaVersion: 5, profileId: plan.profileId, stageId: plan.asOf, plan,
}));
```

1. Mở **Công cụ → Thử ngân sách 7 ngày**, nhập **630.000 đ** và **18/12/2026**.
   Bấm **Thử → Xem đề xuất điều chỉnh bữa còn lại**. Chỉ bữa ngày **23–24/12** được đổi.
   Kỳ thử đã chi **450.000 đ**, giữ chỗ **0 đ**, trần **180.000 đ**. Thực đơn đã chi
   **500.000 đ**, giữ chỗ **200.000 đ**, trần **160.000 đ**. Đề xuất giảm bốn bữa từ
   **200.000 đ** xuống **159.000 đ**.
2. Thử **Hủy** và **Escape**. Mở lại với hạn mức **400.000 đ**. Hộp báo đã vượt
   **50.000 đ**, số đã chi vẫn **450.000 đ**, không có nút Áp dụng.
3. Thử lại **630.000 đ** và **Áp dụng**. Tải lại. Kiểm các bữa ngoài phạm vi, hai
   dòng Lịch sử và số dư **3.500.000 đ** giữ nguyên.

### Kết quả

- `python -B tools/run_tests.py` chạy **838 test, 838 đạt, 0 sai**, gồm 11 test mới.
  Ca trần 7 ngày chặt hơn giữ chỗ **100.000 đ** cho bữa hôm nay và quá ngày, để lại
  **80.000 đ** cho bốn bữa. Đã kiểm món rẻ nhất vẫn vượt trần, kỳ giao một phần,
  thay đổi đầu vào, cập nhật từ tab khác và bản lưu sau khi áp dụng.
- **Web trên Chromium headless:** đã xác nhận ca chính **159.000/160.000 đ**, Hủy,
  Escape, vượt **50.000 đ**, Áp dụng và tải lại. Với dữ liệu ca cảnh báo 1 người trong
  30 ngày, **300.000 đ** cho **10.000 đ/người/ngày** và không cảnh báo,
  **270.000 đ** cho **9.000 đ/người/ngày** và vẫn cho áp dụng phương án hợp lệ.
- **Hồi quy trên web:** FS-11 vẫn đối chiếu đúng giao dịch và số dư ở **320/360 px**.
  Luồng xếp lại cả kỳ từ Thực đơn vẫn lưu đề xuất **1.799.000 đ** với một giao dịch.
  Chromium trên máy đám mây dùng wrapper tạm thêm `--no-sandbox`.
- Chưa kiểm trực tiếp trên thiết bị cảm ứng, trình đọc màn hình hoặc bằng trình duyệt
  có giao diện. Chưa có dữ liệu bữa được hỗ trợ hoặc thực phẩm sẵn để điều chỉnh giá.

### Nghiệm thu

**Đạt nghiệm thu** luồng xếp lại bữa từ kỳ thử 7 ngày tại commit
`f8082beefc2c683fa462982a2077503d7ea6c6e5`.

- **Web:** **47/47** bước đạt bằng thao tác tự động trên Microsoft Edge 158.0.4370.45
  headless, hồ sơ trình duyệt thử mới, dữ liệu nạp theo đoạn mã ở trên. Chưa có người
  dùng kiểm tay.
- **Bộ test:** `python -B tools/run_tests.py` đạt **838/838**.
- **Hồi quy trên web:** FS-11 đạt **57/57**. Xếp lại cả kỳ từ màn Thực đơn sau khi ghi
  chi ăn uống đạt **26/26**.
- **Ca chính:** trần áp dụng **160.000 đ**. Bốn bữa ngày **23–24/12** nằm trong phạm vi
  tính, gồm ba bữa đổi món và một bữa giữ nguyên (23/12 trưa, 50.000 đ). Tổng cả bốn
  bữa giảm từ **200.000 đ** xuống **159.000 đ**. Hộp xem trước hiện ba dòng, ứng với
  ba bữa đổi món, mỗi dòng có giá trước/sau.
- **Các ca khác đã đạt:** vượt hạn mức **50.000 đ** thì không có nút Áp dụng. Hủy và
  Escape giữ nguyên bản lưu. Bấm đúp Áp dụng chỉ lưu một lần. Tải lại giữ đúng đề xuất
  đã xem, hai giao dịch và số dư **3.500.000 đ**. Đề xuất cũ bị từ chối khi tab khác
  đổi dữ liệu, cả khi ghi thêm giao dịch và khi đổi trạng thái bữa.
- **Cảnh báo mềm:** với một người trong 30 ngày, **300.000 đ** không cảnh báo.
  **270.000 đ** có cảnh báo và vẫn áp dụng được đề xuất hợp lệ.
- **Chưa kiểm:** kiểm tay; điều hướng bằng bàn phím bên trong hộp xem trước, ngoài
  Escape; trình đọc màn hình; trình duyệt có giao diện; thiết bị cảm ứng.
- Chat nhận yêu cầu đổi món bằng tiếng Việt thuộc phạm vi **AI-2**, được theo dõi riêng.

## 02/12/2026 · Mục 5.2: Thử ngân sách 7 ngày (FS-11)

Nhánh `feature/budget-trial-7d-ui` tách từ `986c92d17937b83e0cc3d4873f9992927d263b43`
trên `integration/savings-and-budget-trial` (822 test ở mốc nền).

### Cách mở và dữ liệu demo

1. Chạy `python -B tools/serve.py` tại thư mục gốc và mở app bằng hồ sơ trình duyệt thử mới.
   Trong **Công cụ → Thực đơn**, lập thực đơn 7 ngày từ **18/12/2026**. Chọn bữa đầu,
   bấm **Ghi bữa đã ăn**, nhập **200.000 đ** và xác nhận.
2. Trong **Lịch sử → Ghi chi ăn uống**, ghi **250.000 đ** ngày **24/12/2026**. Để kiểm bộ lọc,
   ghi thêm **10.000 đ** ngày **17/12**, **15.000 đ** ngày **25/12**, và thanh toán một
   khoản mua đã chốt **100.000 đ**. Ca này có năm dòng Lịch sử và số dư **3.425.000 đ**.
3. Mở **Công cụ → Thử ngân sách 7 ngày**, nhập **630.000 đ** và **18/12/2026**, bấm **Thử**.
   Kỳ **18–24/12** có **450.000 đ** đã chi, **180.000 đ** còn lại và mức tham khảo
   **90.000 đ/ngày**. Ngày tham chiếu của app **22/12** là **Ngày 5 trên 7**, còn **2 ngày sau hôm nay**.
4. Mở **Xem giao dịch trong kỳ**. Danh sách có đúng hai dòng **200.000 đ** và **250.000 đ**.
   Đổi hạn mức xuống **400.000 đ** rồi bấm **Thử**. Kết quả vượt **50.000 đ**, tổng chi và hai
   giao dịch đối chiếu giữ nguyên. Rời màn hoặc tải lại rồi mở lại để thấy biểu mẫu trống.

Bộ tính cộng mọi giao dịch Ăn uống đã ghi từ ngày 1 đến hết ngày 7. Ngày tham chiếu chỉ tính
tiến độ, nên giao dịch đã ghi vào ngày 7 vẫn có mặt khi app đang ở ngày 5. Mức chi tham khảo
chia phần còn lại cho số ngày sau ngày tham chiếu, làm tròn xuống. Lượt thử giữ trong bộ nhớ
của màn hình và chỉ đọc kế hoạch cùng sổ giao dịch.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` chạy **827 test, 827 đạt, 0 sai**. Có thêm hai test bộ tính
  và ba test giao diện FS-11. Chromium trên máy đám mây dùng wrapper tạm thêm `--no-sandbox`.
- **Web trên Chromium headless:** đã chạy dữ liệu demo qua giao diện thật. Dùng Tab, Shift+Tab
  và Enter để chuyển từ Công cụ đến màn thử, gửi biểu mẫu, xem giao dịch và thử hạn mức khác.
  Tại **320 và 360 px**, không cuộn ngang và các nút chính nhận được thao tác. Đã kiểm đầu vào
  âm, ngày trống, ngày không lập đủ kỳ, hạn mức 0 đ hoặc vừa đủ, kỳ trống, kỳ chưa bắt đầu và
  kỳ kết thúc. Sau khi rời màn và tải lại, giá trị `localStorage`, Lịch sử, số dư và bữa đã ăn
  giữ nguyên.
- **Hồi quy trên web:** Tiết kiệm thực tế vẫn giữ **8.200.000 đ** và đạt **tháng 9** sau tải lại.
  Thực đơn vẫn áp dụng đề xuất **1.799.000 đ** sau khi ghi **1.200.000 đ**. Lịch lương trễ vẫn
  thiếu **300.000 đ** ngày 5 và về **1.700.000 đ** ngày 8.

### Quyết định còn mở và phần chưa kiểm

- Ngưỡng vàng theo nhịp chi (K13/G9) chưa chốt. Quy tắc đề xuất là xanh khi chi không vượt
  nhịp tương ứng với số ngày đã qua, vàng khi vượt nhịp nhưng còn trong hạn mức, đỏ khi vượt
  hạn mức. Hiện chỉ dùng xanh cho **Còn trong hạn mức** và đỏ cho **Vượt hạn mức**.
- Chưa kiểm bằng trình đọc màn hình, trình duyệt có giao diện hoặc thiết bị cảm ứng thật.
  Đề xuất đổi món và áp dụng sang Thực đơn thuộc FS-12.

## 02/12/2026 · Mục 3.3: Tiết kiệm thực tế

Nhánh `feature/savings-progress` tạo từ `677fffb79d8d1c0eb67457012995fb2a8832b029`
(`feature/salary-delay-simulation`). Trước khi sửa, bản này chạy 762 test, 0 sai. Phần ghi nhận và tiến độ đã vào
commit `f587341` (đã push). Phần so sánh khi chốt lại lộ trình (quy tắc 9) đã lưu ở commit `9860045`, nghiệm thu 816/816 test.

### Cách hiểu đặc tả

Đặc tả nói tiền đã dành nằm ngoài số dư (G5) và tiến độ "dựa trên khoản tiết kiệm người dùng xác nhận",
nhưng chưa quy định việc chuyển tiền từ số dư khả dụng vào mục tiêu. Lượt này hiểu **ghi nhận là "ghi nhận tiền đã
để riêng"**:

- Người dùng tự để riêng tiền, ví dụ chuyển sang tài khoản tiết kiệm, rồi ghi lại số đó.
- Lần ghi **không trừ số dư**, **không tạo giao dịch chi** và không hiện ở Lịch sử.
- App **không có luồng chuyển tiền** từ số dư vào mục tiêu.

Nếu nhóm muốn có luồng chuyển tiền, cần chốt thêm cách tính, vì số dư đã trừ thì không được trừ lần nữa (G5).

### Quy tắc ghi nhận

1. **Mục tiêu → Ghi nhận tiền đã dành** mở hộp: nhập số tiền, xem trước (đã dành, còn thiếu, mốc dự kiến), rồi bấm
   **Xác nhận đã để riêng**. **Hủy** hoặc Escape không ghi gì. Enter trong ô tiền không ghi.
2. Mỗi lần là `{id, amount, date}` trong `plan.goal.contributions`. `date` lấy theo `asOf`. Tháng của lần ghi tính
   từ `goal.startDate`: tháng 1 là từ ngày bắt đầu đến trước cùng ngày tháng sau.
3. **Chống ghi trùng:**
   - `startContribution` cấp mã cho mỗi lần mở hộp. Gửi lại cùng mã trả `already_recorded`, kể cả với số khác.
   - Kế hoạch đã đổi (`revision` khác) thì trả `plan_changed`.
   - Đang có nháp thì trả `draft_in_progress`. Đã đủ tiền thì trả `goal_reached`.
   - Ở giao diện, cú bấm nối tiếp (`event.detail > 1`) không tính.
4. Số tiền là số nguyên dương, tối đa 1.000.000.000 đ mỗi lần. Tổng đã dành được vượt số tiền cần.
5. **Đã dành thực tế** = số đã dành khi lập lộ trình (`goal.saved`) + tổng các lần ghi.
   Còn thiếu = max(0, mục tiêu − đã dành thực tế).
6. **Mốc dự kiến** (`trackGoal` trong `src/core/goal-progress.js`) cộng từng tháng:
   - Tháng đã có lần ghi dùng **số thực góp**. Khoản mua của tháng đó đã nằm trong số thực góp nên **không trừ lần nữa**.
   - Tháng hiện tại chưa ghi và các tháng sau dùng **mức dự kiến của phương án** trừ khoản mua thêm đến hạn trong
     tháng, không âm.
   - Tháng đã qua mà chưa ghi tính 0 đ.

   Mốc đạt là tháng đầu tiên lũy kế ≥ mục tiêu. Mốc hiển thị gồm tháng 1, hạn (nếu trước mốc đạt, ngược lại là
   giữa chặng) và tháng đạt.
7. **Khoản mua thêm** là khoản dự kiến không phải tiền trọ, tiền ăn của hồ sơ (hai khoản này đã nằm trong chi thiết
   yếu của lộ trình) và chưa bị bỏ. Khoản đã trả vẫn tính đúng một lần theo giá, nên ghi thanh toán không đổi mốc.
   Chi ăn uống ghi ở Lịch sử không tính.
8. **Thử khoản chi** hiện dòng "Mục tiêu …" trong bảng thử: tháng hiện tại dự kiến dành bao nhiêu và mốc chuyển ra
   sao. Tháng đó đã ghi nhận thì nói rõ khoản thử không đổi mốc. Thử, hủy, chốt khoản mua **không đổi số đã dành
   thực tế**.
9. **Chốt lại lộ trình** giữ nguyên `startDate` và các lần ghi. Chốt chỉ đổi phần dự kiến, không thêm, không bớt
   tiền thực góp. Ô "Đã dành" trong biểu mẫu vẫn là số khi lập lộ trình.

   **So sánh khi chốt lại** (`trackRoute` trong `src/core/goal-progress.js`, gọi từ `evaluateDraftRoute` của store):
   - Mỗi phương án chạy lại `trackGoal` với các lần ghi, ngày bắt đầu và các khoản mua thêm hiện có. Tháng đã ghi
     dùng số thực góp; các tháng còn lại dùng mức dành của chính phương án đó.
   - Kết quả có cùng dạng với `calculateGoal`, nên biểu mẫu, hộp so sánh, hộp xem trước và nút "Xem kế hoạch N
     tháng" dùng chung. Khi chưa có lần ghi và khoản mua thêm, kết quả trùng `calculateGoal` (có test so từng trường).
   - Thông tin hiển thị:
     - Tóm tắt của biểu mẫu nêu số đã dành thực tế và mức cần dành cho **các tháng còn lại** đến hạn. Ví dụ "Để đủ
       trong hạn 8 tháng, 7 tháng còn lại cần dành 3.114.286 đ/tháng".
     - Hộp so sánh và xem trước có câu căn cứ ("Tính từ ngày bắt đầu lộ trình …").
     - Mốc xem trước ghi rõ tháng thực tế hay dự kiến.
   - Cách tính các ô số:
     - "Thiếu khi đến hạn" là mục tiêu trừ lũy kế cuối tháng hạn.
     - "Cần dành thêm mỗi tháng" chia phần thiếu đó cho số tháng chưa ghi còn lại.
     - "Tháng cuối chỉ cần" là phần còn thiếu ở tháng đạt.
   - Chọn phương án xét theo kết quả này: đã đủ tiền nhờ các lần ghi thì không chọn được.
   - **So sánh khi gửi tiết kiệm** mở từ hộp so sánh dùng số đã dành thực tế và số tháng chưa ghi còn lại đến hạn.
     Chữ "Hạn mong muốn N tháng" trong hộp đó vì vậy tính từ bây giờ.
   - Trang Mục tiêu nói mốc đạt so với khi **"tháng nào cũng dành đủ"** mức của phương án, thay cho "lộ trình đã
     chốt". Lý do: sau khi chốt lại, phương án vẫn báo tháng 9, còn mốc tính từ số khi lập lộ trình là tháng 8.
10. **Bản lưu:**
    - Có ít nhất một lần ghi thì ghi `schemaVersion: 6`, để app bản 5 không đọc rồi lưu đè làm mất các lần ghi.
    - Chưa có lần ghi thì vẫn ghi 4 hoặc 5 như cũ.
    - Đọc được bản 1–6. Bản 1–5 có `contributions` thì coi là hỏng.
    - Lần ghi sai (trùng mã, số 0, ngày sai hoặc trước ngày bắt đầu) thì coi là hỏng và sao lưu.
11. Chat "Hỏi Fishstream" trả lời mục tiêu bằng số đã dành thực tế và mốc dự kiến mới.

Quy tắc 14 ở mục 3 ("thiếu tiền ở kỳ hiện tại không trừ vào lộ trình ở Chặng 2") vẫn đúng với **lộ trình đã chốt**,
tức số tháng của phương án. Từ mục này, khoản mua chỉ đổi **mốc dự kiến theo số thực tế**. Hai test cũ so toàn bộ
`state.goal` được sửa theo đúng ý đó: lộ trình đã chốt và số đã dành thực tế phải giữ nguyên, phần dự kiến đổi
đúng số.

### Số liệu nghiệm thu (ví dụ trong project-plan.md)

Mua xe 30.000.000 đ, đã dành 6.000.000 đ, phương án giảm tổng 1.000.000 đ, dành 3.000.000 đ/tháng.

| Bước | Đã dành thực tế | Còn thiếu | Tháng 1 | Cuối tháng 8 | Mốc đạt |
|---|---:|---:|---:|---:|---|
| Chốt lộ trình | 6.000.000 đ | 24.000.000 đ | 3.000.000 đ (dự kiến) | 30.000.000 đ | Tháng 8 |
| Chốt khoản mua 800.000 đ | 6.000.000 đ | 24.000.000 đ | 2.200.000 đ (dự kiến) | 29.200.000 đ | Tháng 9, muộn 1 |
| Ghi nhận 2.200.000 đ tháng 1 (bấm đúp) | **8.200.000 đ** | **21.800.000 đ** | 2.200.000 đ (thực tế) | **29.200.000 đ** | **Tháng 9** |
| Tải lại; chốt lại lộ trình; thử khoản 500.000 đ rồi hủy | 8.200.000 đ | 21.800.000 đ | 2.200.000 đ (thực tế) | 29.200.000 đ | Tháng 9 |

Ở mọi bước: số dư 4.000.000 đ, không có giao dịch, đúng một lần ghi.

**Mở lại biểu mẫu sau khi ghi 2.200.000 đ** (vẫn có khoản mua 800.000 đ tháng 1):

| Phương án | Dành mỗi tháng | Đủ tiền | Thiếu khi đến hạn 8 tháng | Cần thêm mỗi tháng (7 tháng còn lại) |
|---|---:|---|---:|---:|
| Giữ mức chi hiện tại | 2.000.000 đ | Tháng 12, muộn 4 | 7.800.000 đ | 1.114.286 đ |
| Giảm 400.000 đ ăn ngoài | 2.400.000 đ | Tháng 11, muộn 3 | 5.000.000 đ | 714.286 đ |
| **Giảm tổng 1.000.000 đ (đang dùng)** | 3.000.000 đ | **Tháng 9, muộn 1** | 800.000 đ | 114.286 đ |

Tóm tắt: đã dành thực tế 8.200.000 đ, còn cần 21.800.000 đ, 7 tháng còn lại cần 3.114.286 đ/tháng. Xem trước, Quay
lại, Hủy, Escape hay chốt lại đều không tạo lần ghi mới; chốt lại chỉ thêm một lần lưu lộ trình.

### Kết quả kiểm thử

- `python -B tools/run_tests.py`: **816 test, 816 đạt, 0 sai** (`f587341` chạy 805).
  - Ở `f587341`: so với 762, có 43 test mới trong `tests/goal-progress.test.js`; sửa 2 test so `state.goal` (xem
    trên) và 3 test dùng schema 6 làm "bản mới hơn", nay là 7.
  - Phần so sánh khi chốt lại thêm 11 test, gồm 5 test so `trackRoute` với `calculateGoal`.
- Chèn lỗi vào các quy tắc mới:
  - Ghi nhận và tiến độ: 24 lỗi, bắt được 23. Lỗi còn lại là bỏ dòng `request = null` trong hộp ghi nhận; store vẫn
    chặn ghi trùng theo mã nên không có kết quả sai thấy được.
  - So sánh khi chốt lại: 13 lỗi, bắt được cả 13.
- **Trên web, kiểm tra tự động** bằng chuột và phím trên app thật (Edge 158, Chrome 158): **40/40** mỗi trình duyệt.
  Các bước:
  1. Chốt lộ trình.
  2. Thử rồi chốt khoản mua 800.000 đ.
  3. Ghi nhận rồi Hủy, ghi nhận rồi Escape.
  4. Ghi nhận 2.200.000 đ, bấm đúp Xác nhận.
  5. Tải lại.
  6. Mở lại biểu mẫu:
     - Tóm tắt, ba thẻ phương án, câu căn cứ và mốc xem trước đúng như bảng trên.
     - Quay lại, Hủy và Escape: bản lưu không đổi.
     - Chốt lại lộ trình.
  7. Thử khoản 500.000 đ rồi hủy.

  Kiểm thêm: rộng 360 và 320 px không cuộn ngang; Console không lỗi; không gọi ra ngoài.
- **Hồi quy trên web:** ghi chi ăn uống và xếp lại thực đơn 26/26; lương về trễ 35/35, mỗi trình duyệt.

### Chưa kiểm, chưa làm

- Chưa có người thật thao tác; chưa thử trình đọc màn hình.
- Ngày demo cố định ở 22/12/2026 nên trên web chỉ ghi được cho tháng 1. Tháng sau và tháng bị bỏ lỡ chỉ có test
  bộ tính.
- Chưa sửa hoặc xóa được lần ghi nhận; chưa có luồng chuyển tiền từ số dư vào mục tiêu.
- Ô "Đã dành" trong biểu mẫu vẫn sửa được. Sửa ô này là sửa số khi lập lộ trình; các lần ghi cộng thêm vào đó.
- Hộp gửi tiết kiệm chỉ ghi "Hạn mong muốn N tháng", chưa nói rõ N là số tháng còn lại tính từ bây giờ.
- Khoản mua giảm phần dành theo đúng giá, chưa xét khoản đó có thay một khoản tùy chọn đã khai báo hay không.

## 03/12/2026 · Chặng 4: Khoản lặp và bằng chứng (FS-05)

Nhánh `feature/recurring-expense-evidence` tách từ
`667b8f81b59a971d52b67a9e0066a17a2f397927`.

- Dùng lịch sử mẫu của hồ sơ demo hiện có, tách khỏi sổ giao dịch. Nhóm theo `merchantKey`,
  lấy tên giao dịch mới nhất và trung vị số tiền của nhóm, làm tròn đến đồng. Nhận diện từ
  chuỗi gần nhất: tháng cần ít nhất hai lần cùng ngày cách 28–31 ngày, tuần cần ít nhất ba
  lần cách 7 ngày, nhiều lần mỗi tuần cần ít nhất ba lần cách 2–3 ngày. Hai lần cách 55–65
  ngày chỉ tạo ứng viên **Cần xác nhận**. Dự kiến từng lần đến hạn trong phần còn lại của kỳ.
- Trùng `merchantKey` và ngày đến hạn thì giữ khoản khai báo, số tiền và mã của nó, rồi
  gắn bằng chứng vào cùng dòng. Khoản lặp thông thường vào dự kiến khi còn là đề xuất.
  Ứng viên chu kỳ dài chỉ vào dự kiến khi xác nhận. **Bỏ đề xuất** đưa khoản ra khỏi tổng,
  **Khôi phục** trả về trạng thái đề xuất. Thao tác lặp ở cùng trạng thái không ghi lại.
- Phản hồi lưu cùng kế hoạch theo hồ sơ và mốc, dùng trạng thái của khoản. Bản lưu 8 giữ
  `merchantKey`; vẫn đọc bản 1–7. Lịch sử mẫu chỉ dùng để hiển thị bằng chứng và tính đề xuất.

### Cách thử lại trên web

1. Chạy `python -B tools/serve.py` và mở **Tổng quan** trong hồ sơ trình duyệt thử mới.
   Số dư **4.000.000 đ**, dự kiến **3.206.000 đ**. **Tiền trọ** chỉ có một dòng
   **2.000.000 đ**. Mở **Xem bằng chứng** để thấy hai giao dịch mẫu và trung vị
   **1.965.000 đ**. Khoản di động có một giao dịch nên không có đề xuất tháng.
2. Ở **Chợ cuối tuần** ngày **28/12**, kiểm ba giao dịch trong bằng chứng, rồi bấm
   **Bỏ đề xuất**. Dự kiến còn **3.096.000 đ**. Tải lại, tìm đúng khoản ở **Khoản lặp
   ngoài tổng dự kiến** và bấm **Khôi phục**. Dự kiến trở về **3.206.000 đ**. Bấm
   **Xác nhận** rồi tải lại để xem trạng thái **Đã xác nhận**, tổng dự kiến giữ nguyên.
3. **Gói tập cuối tuần** ngày **28/12** ban đầu hiện **Cần xác nhận**. Xác nhận đưa
   **190.000 đ** vào dự kiến. Bỏ rồi khôi phục trả khoản về chờ xác nhận. Đối chiếu
   Lịch sử vẫn trống và số dư vẫn **4.000.000 đ**.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` đạt **896/896**, gồm **8** test FS-05. Có ca ngưỡng
  chu kỳ, khử trùng, phản hồi lặp, tải lại, bản lưu 7, khóa sai và xung đột giữa hai tab.
- Trên **Chromium headless**, ca trùng tiền trọ, bằng chứng, bỏ rồi khôi phục, trạng thái
  sau tải lại và ứng viên chu kỳ dài đều đạt. Gửi lại cùng sự kiện phản hồi chỉ tăng mỗi
  lần một phiên bản bản lưu. Lịch sử và số dư thực tế giữ nguyên. Tổng quan không cuộn
  ngang ở **320/360 px**. Chưa kiểm tay hoặc trên thiết bị thật.

## 03/12/2026 · Chặng 4: Thử giảm chi theo ngày

Nhánh `feature/expense-reduction-simulation` tách từ
`df763f4f26a329f13f7a60a47b342c993c9b5352` trên `integration/stage3-purchase-delay`.

Mở **Tổng quan → Thử khoản chi → Thử giảm chi**. Danh sách nhận các khoản tùy chọn đã chốt,
đến hạn từ ngày tham chiếu đến hết kỳ và chưa từng ghi thanh toán, theo cùng quy tắc khóa khoản
của Hoãn mua. Tiền trọ và tiền ăn cơ bản được giữ nguyên trong lịch. Khoản quá hạn và phần còn nợ
của khoản trả một phần vẫn tính vào dòng tiền. Nhập số tiền giảm nguyên dương, tối đa bằng giá
khoản, rồi bấm **So sánh lịch**. Lịch thử giữ nguyên ngày đến hạn và giảm chi phí của khoản chọn.

### Cách thử lại trên web

1. Chạy `python -B tools/serve.py` và dùng bản lưu mẫu ở mục Hoãn mua bên dưới. Số dư hiện tại
   **500.000 đ**, khoản tùy chọn **300.000 đ** ngày **26/12/2026**, hóa đơn **400.000 đ** ngày
   **27/12/2026**. Hai ngày này là ngày thứ 5 và thứ 6 của kỳ demo.
2. Thử giảm **150.000 đ**. Lịch gốc thiếu **200.000 đ** ngày **27/12** và cuối kỳ **−200.000 đ**.
   Lịch giảm chi thiếu **50.000 đ** ngày đó và cuối kỳ **−50.000 đ**. Đổi mức giảm thành
   **200.000 đ** thì đủ trả các khoản trong kỳ và cuối kỳ **0 đ**. Giảm toàn bộ **300.000 đ**
   thì khoản đó không còn chi phí trong lịch thử và cuối kỳ còn **100.000 đ**.
3. Thử để trống, nhập **0**, số âm, sai định dạng hoặc **300.001 đ**. Kiểm thông báo lỗi.
   Với hồ sơ chỉ có khoản thiết yếu, hộp giải thích vì sao chưa có khoản phù hợp.
4. Bấm **Hủy**, rồi mở lại, chạy so sánh và tải lại khi hộp còn mở. Đối chiếu bản lưu,
   Lịch sử và số dư **500.000 đ**. Có thể nạp thêm một giao dịch mẫu để kiểm Lịch sử
   giữ đúng giao dịch đó.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` đạt **888/888**, gồm **5** test mới.
- **Chromium headless:** ca chính, giảm bằng giá khoản, dữ liệu sai, danh sách rỗng, Hủy và tải lại
  đều đạt. Trong ca có một giao dịch mẫu, bản lưu giữ nguyên từng byte, Lịch sử vẫn có đúng giao dịch
  đó và số dư thực tế vẫn **500.000 đ**. Hộp so sánh không cuộn ngang ở **320/360 px**.
- **Hồi quy trên web:** Hoãn mua vẫn dời ngày thiếu **200.000 đ** từ **27/12** sang **29/12**.
  Lương về trễ vẫn thiếu **300.000 đ** ngày **26/12** và lên **1.700.000 đ** ngày **29/12**.
  Hủy và tải lại ở cả hai luồng giữ nguyên bản lưu.

## 03/12/2026 · Chặng 4: Thử hoãn mua và kiểm tích hợp với Chặng 3

Nhánh `integration/stage3-purchase-delay` ghép Hoãn mua
`4d08d78fb1170ffb3ceeabae67532422e57d9ba8` vào Chặng 3
`3cb9d4ae80a5d2755108cc3f51731bb8f9c75fd2`.

### Cách thử lại trên web

1. Chạy `python -B tools/serve.py` và mở app bằng hồ sơ trình duyệt thử mới. Dùng bản lưu mẫu
   ở mục Lương về trễ bên dưới với kỳ **22–31/12/2026**, số dư **500.000 đ**, sổ trống.
   Thay `plannedItems` bằng khoản mua `purchase` **300.000 đ** đến hạn **26/12/2026**
   và hóa đơn `rent` **400.000 đ** đến hạn **27/12/2026**, cả hai có trạng thái `confirmed`.
2. Mở **Tổng quan → Thử khoản chi → Thử hoãn mua**. Chọn khoản mua, dời đến **29/12/2026**
   và bấm **So sánh lịch**. Lịch gốc thiếu **200.000 đ** ngày **27/12**. Lịch hoãn còn
   **100.000 đ** ngày **27/12**, thiếu **200.000 đ** ngày **29/12**. Cả hai cuối kỳ
   **−200.000 đ**. Dời đến **01/01/2027** thì khoản mua ngoài kỳ và lịch hoãn còn
   **100.000 đ** cuối kỳ.
3. Thử ngày không hợp lệ và hồ sơ chỉ có khoản cố định. App báo lỗi ngày hoặc giải thích
   vì sao chưa có khoản phù hợp. Bấm **Hủy** hoặc tải lại để đối chiếu bản lưu.
4. Thêm khoản mua khác **300.000 đ** đến hạn **26/12**, rồi ghi nhận thanh toán **100.000 đ**.
   Sau khi tải lại, Tổng quan còn **400.000 đ**, hộp thanh toán báo còn phải trả **200.000 đ**,
   Lịch sử có đúng một giao dịch. Khoản đã trả một phần không có trong danh sách hoãn,
   nhưng **200.000 đ** còn nợ vẫn được tính vào cả hai lịch.

### Kết quả trên nhánh tích hợp

- `python -B tools/run_tests.py` đạt **883/883**. Các bước trên đạt trên Chromium headless
  với bản lưu thật. Đổi ngày, Hủy và tải lại giữ nguyên bản lưu, Lịch sử và số dư.
- **Lương về trễ:** lịch gốc đủ trả hóa đơn, lịch trễ thiếu **300.000 đ** ngày **26/12**
  và có **1.700.000 đ** ngày **29/12**. Thử lương ngoài kỳ báo đúng; Hủy và tải lại giữ bản lưu.
- **FS-12 và AI-2:** từ màn Thử ngân sách 7 ngày và từ câu chat “Xếp lại các bữa còn lại
  cho vừa ngân sách 7 ngày” đều mở được đề xuất **159.000 đ** trong trần **160.000 đ**.
  Hủy giữ nguyên bản lưu. Áp dụng chỉ cập nhật Thực đơn; hai giao dịch và số dư
  **3.500.000 đ** giữ nguyên sau khi tải lại.

## 02/12/2026 · Chặng 4: Mô phỏng lương về trễ

Nhánh `feature/salary-delay-simulation` tách từ
`a905eb4f4d8d80c9f1085217a303e52cc891511b` trên `feature/food-expense-menu-replan`.
Kỳ mô phỏng lấy từ `asOf` đến `periodEnd`, tính cả hai ngày. Hai lịch cùng đọc số dư hiện
tại và các khoản còn phải trả trong kỳ. Khoản quá hạn được đưa vào ngày đầu. Thu và chi trong
cùng ngày được cộng trừ trước khi xét số dư âm hoặc hụt dự phòng. Tiền lương ngoài kỳ được
ghi chú riêng và không cộng vào số dư cuối kỳ.

Mở **Tổng quan → Thử khoản chi → Thử lương về trễ**. Ngày nhận dự kiến phải từ ngày đầu kỳ
trở đi và ngày nhận trễ phải sau ngày dự kiến. Mô phỏng chỉ giữ dữ liệu trong hộp thoại.
Đổi ngày rồi bấm **So sánh lịch** để thử lại. **Hủy** quay về Tổng quan.

### Nghiệm thu trên web

1. Chạy `python -B tools/serve.py` từ thư mục gốc. Mở app tại `http://127.0.0.1:8000/`
   bằng hồ sơ trình duyệt thử mới. Trong DevTools Console của hồ sơ thử, nhập dữ liệu sau
   và tải lại. Ca này dùng các ngày thứ 4, 5, 8 của kỳ demo 22–31/12/2026.

   ```js
   const profileId = 'demo-student';
   const asOf = '2026-12-22';
   localStorage.setItem(`fishstream:v1:${profileId}:${asOf}`, JSON.stringify({
     schemaVersion: 5, profileId, stageId: asOf,
     plan: {
       profileId, asOf, periodEnd: '2026-12-31', revision: 1,
       balance: 500_000, reserve: 300_000, goal: null, transactions: [],
       plannedItems: [{
         id: 'bill', name: 'Hóa đơn', amount: 800_000, dueDate: '2026-12-26', status: 'confirmed',
       }],
     },
   }));
   ```

2. Chọn **Thử khoản chi → Thử lương về trễ**. Nhập **2.000.000 đ**, ngày dự kiến
   **25/12/2026** và ngày trễ **29/12/2026**, rồi bấm **So sánh lịch**. Lịch gốc đủ trả
   hóa đơn ngày **26/12**. Lịch trễ thiếu **300.000 đ** hôm đó, có **1.700.000 đ**
   cuối ngày **29/12** và cuối kỳ.
3. Đổi ngày trễ sang **01/01/2027** rồi so sánh lại. Lịch trễ hiện **Thu nhập ngoài kỳ**
   và số dư cuối kỳ **-300.000 đ**. Bấm **Hủy**, kiểm tra Tổng quan vẫn **500.000 đ**
   và Lịch sử trống. Mở mô phỏng lần nữa, nhập thử rồi tải lại. Hộp đóng và bản lưu giữ nguyên.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` chạy **762 test, 762 đạt, 0 sai**. Bộ test gồm ca chính,
  lương và hóa đơn cùng ngày, khoản trả một phần hoặc đã trả đủ, khoản quá hạn, hụt
  dự phòng, thu ngoài kỳ và hồi quy ghi chi ăn uống, xếp lại thực đơn, đọc schema 5.
- Đã tự động chạy ca chính trên trang app thật bằng Chromium headless với `localStorage`
  thật. Đã đối chiếu số dư và bản lưu sau Hủy và tải lại, kiểm Lịch sử và thử ngày
  nhận ngoài kỳ. Demo chạy không cần API key. Chromium trên máy đám mây dùng wrapper
  tạm thêm `--no-sandbox`.
- Đã chạy lại trên web luồng ghi chi ăn uống **1.200.000 đ**, Hủy rồi Áp dụng đề xuất
  thực đơn **1.799.000 đ**, và tải lại bản lưu schema 5. Lịch sử vẫn có một giao dịch.
- Chưa kiểm tra thủ công trên trình duyệt có giao diện hoặc bằng trình đọc màn hình.

## 02/12/2026 · Ghi chi ăn uống và xếp lại thực đơn

Nhánh làm việc `feature/food-expense-menu-replan` tách từ
`3686abf674298ebf66bd55a00c39a3caeb175b77`, đầu nhánh `feature/ai-chat-integration`
lúc bắt đầu. Yêu cầu ghi commit nền dưới dạng placeholder nên đã dùng SHA này.
Các ghi chú AI-1 bên dưới mô tả những mốc trước đó.

### Thay đổi

- **Lịch sử → Ghi chi ăn uống** nhận tên, ngày và số tiền. Xác nhận ghi một giao dịch
  Ăn uống và giảm số dư trong cùng lần lưu. Gửi lại cùng mã xác nhận không tạo giao dịch thứ hai.
- **Thực đơn** dùng lại bộ lập và bộ xếp lại món. Tổng đã chi lấy từ các giao dịch Ăn uống
  trong kỳ, tính cả ngày đầu và cuối. Khoản dự kiến ở bản demo chưa có danh mục nên không
  được quy thành cam kết Ăn uống. Có thể ghi từ một bữa đã ăn, hoặc nhập 0 đ nếu bữa đó
  không phát sinh chi phí mới. Chi phí liên kết với bữa được đọc từ sổ giao dịch.
- **Xem đề xuất xếp lại** hiển thị các món thay đổi, chênh lệch và tổng dự kiến mới.
  Bữa đã thực hiện được giữ nguyên. Hủy hoặc Escape bỏ đề xuất. Áp dụng chỉ lưu kế hoạch
  món. Đề xuất hết hiệu lực nếu bản lưu thay đổi. Bản có thực đơn hoặc chi ăn uống dùng
  schema 5 và vẫn đọc được bản lưu phiên bản 1–4.

### Kết quả kiểm thử

- `python -B tools/run_tests.py` chạy **756 test, 756 đạt, 0 sai**, gồm hồi quy AI-1, trả một
  phần và hộp thoại xác nhận. Trên máy đám mây, Chromium cần wrapper tạm bên ngoài repo
  thêm `--no-sandbox` do sandbox Chromium mặc định không khởi động được.
- Đã mở và kiểm thử tự động trên trang app thật bằng Chromium headless và `localStorage`
  thật, không cần API key. Với **3.000.000 đ**, ghi **1.200.000 đ**, bấm xác nhận lặp
  vẫn chỉ có một giao dịch. Đề xuất giảm phần chưa thực hiện từ **2.337.000 đ** xuống
  **1.799.000 đ**, trong **1.800.000 đ** còn lại. Đã kiểm tra Hủy, Áp dụng và tải lại trang.
  Bữa đã ăn được giữ nguyên, số dư sau khi ghi là **2.800.000 đ**, số giao dịch vẫn là một.
- Ca tự động thứ hai dùng ngân sách **1.000.000 đ** và cộng các khoản trong kỳ thành
  **460.000 đ**. Hai khoản ngoài kỳ và một khoản thanh toán không thuộc danh mục Ăn uống
  bị loại. Đề xuất dùng hạn mức còn lại **540.000 đ**.

### Các bước Claude chạy lại trên web

1. Chạy `python -B tools/serve.py` từ thư mục gốc và mở `http://127.0.0.1:8000/`
   bằng hồ sơ trình duyệt thử mới.
2. Chọn **Thực đơn**, giữ **3.000.000 đ**, ngày bắt đầu **01/12/2026**, **30 ngày**,
   bữa **Trưa** và **Tối**, rồi bấm **Lưu thực đơn**. Chọn **Ghi bữa đã ăn** ở bữa đầu,
   nhập **0**, bấm **Xác nhận** và ghi lại tên món có trạng thái **Đã ăn**.
3. Chọn **Lịch sử → Ghi chi ăn uống**. Nhập **Mua thực phẩm**, **1.200.000** và
   **22/12/2026**, rồi bấm **Xác nhận**. Kiểm tra Lịch sử có đúng một dòng **Ăn uống**.
4. Bấm **Xem thực đơn → Xem đề xuất xếp lại**. Kiểm tra số còn lại **1.800.000 đ**,
   chi phí các bữa chưa thực hiện sau xếp lại **1.799.000 đ** và bấm **Hủy**.
   Kiểm tra thực đơn cũ và Lịch sử vẫn giữ nguyên.
5. Mở lại đề xuất, bấm **Áp dụng** rồi tải lại trang. Mở **Thực đơn** và kiểm tra
   **1.799.000 đ** cùng tên món và trạng thái của bữa đầu. Kiểm tra lại một giao dịch
   ở **Lịch sử** và số dư **2.800.000 đ** ở **Tổng quan**.

AI-1 xử lý ở lượt riêng. Các giới hạn đã ghi nhận gồm nhận nhầm câu hỏi số dư kỳ sau
thành yêu cầu dời khoản, tên trong ngoặc chứa từ “mua”, “bán”, “hết” bị xem là lời trích
và giá viết hoàn toàn bằng chữ chưa được đọc. Xem mục AI-1 lượt 2 bên dưới để chạy lại các ca.

## Cập nhật trợ lý AI

- **Đặc tả đã vào kho (02/12/2026):** [FS-03, FS-07, FS-12 và các ca nghiệm thu](product-spec.md#trợ-lý-ai-tài-chính), cùng "Cập nhật phạm vi trợ lý AI" trong [project-plan.md](project-plan.md).
- **Chatbox "Hỏi Fishstream"** đã vào `03a72e5`. Xem "Trợ lý Hỏi Fishstream" ở mục 1.
- **AI-1, Naive Bayes trong chat:** đã vào `e261443`. Bộ phân loại lấy từ gói `Fishstream-Tro-ly-AI` (`src/assistant/intent.js`), chạy trong trình duyệt, không cần khóa API. Xem "AI-1" ở mục 1.
- **AI-1 lượt 2, sửa theo 8 ca thử trên web: chưa commit.** Chặn câu dời khoản sang kỳ sau và câu đề bài, lời trích; đọc trọn giá nhiều phần ("6 triệu rưỡi"); sửa tên trong câu nhiều giá. Xem "AI-1 lượt 2" ở mục 1.
- **Chặng 5 (thực đơn):** phần lõi đã làm, xem "Lõi thực đơn" ở mục 1. Các bữa đã ăn và giao dịch đã ghi được giữ khi tính lại phần chưa thực hiện.
- **Dự báo:** giữ thử nghiệm tiền ăn tuần tới và mốc trung vị bốn tuần có dữ liệu đầy đủ. Dự báo chi tháng tới là hạng mục mở rộng, dùng kỳ kiểm thử và MAE riêng. Chưa có mã.

## 1. Mốc bàn giao

> **Đọc trước**
>
> - **Nhánh:** `feature/ai-chat-integration` = `e261443` (Naive Bayes trên `03a72e5`, chat ghép trên `523b0c6`), đã push, trùng remote. `feature/spending-simulation` trên remote nay là `963125d` (OpenAI agent của thành viên, trên `25efb4f`), còn ở máy là `523b0c6`: hai bên đã tách, push nhánh này sẽ bị từ chối; không dùng `--force`. Cách hợp nhất cần nhóm chọn.
> - `963125d` gọi OpenAI và tự mở thao tác (`autoExecute`). Lượt AI-1 **chỉ đọc để đối chiếu**, không lấy mã nào từ commit đó.
> - **Chưa commit:** AI-1 lượt 2. Bản làm việc chạy **750 test**; `e261443` chạy 699; `03a72e5` chạy 666.
> - **Sự kiện `close` đến muộn đã sửa** ở mọi hộp có lỗi (mục 2). Test chờ đúng sự kiện thay vì chờ 20 ms.
> - Bộ test **từng có lượt sai 1–2 test giao diện** ngày 01/12/2026; xem "Sự cố: test giao diện không ổn định" ở mục 2.
> - **Mã thoát 2 khi máy thiếu RAM:** bộ chạy giới hạn 60 giây. Lúc máy còn 0,4 GB trống, một lượt chạm giới hạn này ("Trình duyệt không trả kết quả test"). Đó là không chạy được, không phải test sai; đóng bớt ứng dụng rồi chạy lại.

| | |
|---|---|
| Remote | `https://github.com/nodefend/Fishstream.git` |
| Nhánh | `feature/ai-chat-integration`, tạo từ `feature/spending-simulation` ở `523b0c6` |
| Commit nền | `e261443` "Integrate local Naive Bayes into Fishstream chat" trên `03a72e5` (chatbox) và `523b0c6`; gồm Chặng 1, 2, gửi tiết kiệm, đặt tên, xóa khoản, thanh toán đủ và một phần, G7, lõi thực đơn, đặc tả AI, sửa `close` đến muộn, chatbox, Naive Bayes |
| Nhánh trên remote | `feature/ai-chat-integration` = `e261443`; `feature/spending-simulation` = `963125d`. Đối chiếu bằng `git ls-remote` ngày 02/12/2026 |
| `main` trên remote | `f6dd076`, chỉ có tài liệu |
| Chưa commit | Sửa: `src/assistant/intent.js`, `src/explain/chat-assistant.js`, `tests/assistant.test.js`, tệp này |

**Đang ở (tại mốc `e261443`; tiến độ mới nhất xem mục Chặng 3 ở đầu tệp):** Chặng 3, xong ghi nhận trả đủ, G7 và trả một phần cho khoản mua đã chốt (một phần của việc 3.1 và 3.2). Chặng 2, ba phần nhóm yêu cầu ngoài kế hoạch gốc và hạng mục này **chưa có ghi nhận người kiểm tra tay theo danh sách**. Chặng 1 đã được một người tự kiểm đủ 14 bước (mục 5); thành viên khác chưa chạy lại, và trong kho không có ghi nhận nghiệm thu của cả nhóm.

| Phần | Tệp | Trạng thái |
|---|---|---|
| Chặng 1: bộ tính, nháp, store, lưu, giao diện thử giá | `src/core/budget.js`, `src/simulation/draft.js`, `src/ui/` | Đã triển khai; test tự động, thao tác trình duyệt tự động, một người tự kiểm tay trước khi có Chặng 2 |
| Bộ tính lộ trình | `src/core/goal.js` | Đã triển khai; có test tự động |
| Nháp mục tiêu | `src/simulation/goal-draft.js` | Đã triển khai; có test tự động |
| Store: mục tiêu, thiết lập | `src/app/store.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động |
| Bản lưu phiên bản 4, đọc được phiên bản 1, 2 và 3 | `src/storage/localStore.js` | Đã triển khai; phiên bản 3 kiểm bằng bản lưu do app ở `f73b25d` ghi; phiên bản 1 kiểm bằng bản lưu thật của app Chặng 1, phiên bản 2 bằng bản lưu do app ở `5198752` và `35c6f42` ghi |
| Giao diện Mục tiêu và Thiết lập | `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js`, `shell.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| So sánh khi gửi tiết kiệm: không lãi, lãi đơn, lãi kép | `src/core/savings.js`, `src/ui/savings-dialog.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Đặt tên, sửa, xóa khoản muốn mua | `src/core/name.js`, `src/simulation/draft.js`, `src/app/store.js`, `src/ui/simulator.js`, `overview.js`, `item-confirm.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| Ghi nhận thanh toán (trả đủ, trả một phần), Lịch sử | `src/core/ledger.js`, `src/app/store.js`, `src/ui/pay-dialog.js`, `history.js` | Đã triển khai; test tự động và thao tác trình duyệt tự động. **Chưa có người kiểm tra tay** |
| G7: khoản quá hạn nằm trong tổng còn phải trả | `src/core/budget.js`, `src/ui/overview.js` | Đã triển khai; có test tự động. **Chưa có người kiểm tra tay** |
| Dự báo ML | – | **Chưa làm.** Sửa/đảo giao dịch, ghi khoản phát sinh, thu nhập, góp tiết kiệm và trợ lý AI đã làm ở các mốc sau, xem các mục đầu tệp |
| FS-07 thực đơn: bộ lập, đổi món, xếp lại (lõi) | `src/core/menu.js`, `src/data/sample-dishes.js` | Đã triển khai hàm thuần, có test tự động. **Chưa có giao diện, chưa lưu, chưa nối giao dịch** |

### Tiến độ Chặng 3

**Đã triển khai: "Ghi nhận thanh toán"** cho khoản mua đã chốt, trả hết hoặc trả một phần, kể cả khoản quá hạn. Đây là thao tác ghi sổ; app không chuyển tiền.

1. Ở "Khoản sắp chi", bấm **Ghi nhận thanh toán** (trước đây là "Ghi nhận đã thanh toán"). Hộp hiện tên, giá, số đã trả, số còn phải trả, số dư; ô tiền điền sẵn phần còn phải trả. Hủy hoặc Escape thì không đổi gì. Enter trong ô tiền không ghi.
2. Số tiền phải là số nguyên dương, tối đa bằng phần còn phải trả và số dư. Nhập sai thì báo lý do và khóa nút xác nhận.
3. Xác nhận thì `store.recordPayment` lập kế hoạch mới bằng `addPayment` (`src/core/ledger.js`) rồi lưu **một lần**: trừ số dư, thêm một giao dịch chi có `plannedItemId`, và đánh dấu `paid` nếu phần còn lại về 0.
4. **Phần còn phải trả luôn tính từ tổng giao dịch liên kết** (`sumPayments`), không lưu riêng. `calculateBudget` trừ phần đã trả của từng khoản, kể cả khoản quá hạn. Dòng ở Tổng quan hiện phần còn phải trả kèm "đã trả … trên …".
5. Còn nợ thì khoản ở lại danh sách và trả tiếp được. Hết nợ thì sang nhóm "Đã thanh toán", không còn nút. Trang **Lịch sử** ghi "Trả một phần" cho giao dịch nhỏ hơn giá khoản (kể cả lần trả nốt) và "Đã thanh toán" khi một lần trả hết giá.

**Chống ghi trùng (trong store):** `startPayment` cấp một mã cho mỗi lần mở hộp, và mã đó trở thành mã giao dịch. Gửi lại cùng lần xác nhận trả `already_recorded` và không ghi, kể cả sau khi tải lại hoặc từ tab khác. Hai lần mở hộp có hai mã nên trả cùng số tiền vẫn được ghi riêng. Lần thanh toán gắn với `revision` đã xem; kế hoạch đổi thì trả `plan_changed`. Tab khác đã lưu thì trả `conflict`. Ở giao diện, cú bấm nối tiếp (`event.detail > 1`) không xác nhận và không mở thêm lần mới.

**Sửa, Xóa:** khoản có giao dịch không sửa, không xóa được (`has_payments` khi trả một phần, `already_paid` khi trả đủ). Khoản giá 0 đ không có gì để trả nên không có nút thanh toán.

**Kiểm tra khi mở bản lưu:** `assertLedger` đòi khoản `paid` có tổng giao dịch bằng giá, khoản `confirmed` có tổng nhỏ hơn giá, khoản khác không có giao dịch. Sai thì coi là bản lưu hỏng và sao lưu.

| Việc trong project-plan | Đã có | Còn lại |
|---|---|---|
| 3.1 Sổ giao dịch | Trả đủ, trả một phần, G7, chống ghi trùng; khoản thu; thanh toán tiền trọ và tiền ăn; sửa và đảo giao dịch có xem lại (mục "Chặng 3: Sổ giao dịch, Lịch sử và Tiết kiệm thực tế" ở đầu tệp) | Điều chỉnh số dư bằng bút toán thay vì ghi đè trong Thiết lập |
| 3.2 Lịch sử | Ghi khoản thu và khoản chi phát sinh có danh mục; nút Sửa, Đảo; nhãn Đã sửa, Đã đảo, Bản sửa | Lọc theo danh mục và kỳ |
| 3.3 Tiết kiệm thực tế | Ghi nhận tiền đã để riêng, tiến độ, khoản mua làm lùi mốc, so sánh khi chốt lại lộ trình (`f587341`, `9860045`); sửa số tiền và xóa lần ghi có xác nhận | Luồng chuyển tiền từ số dư sang mục tiêu |

### AI-1: Naive Bayes trong chat (FS-03, FS-12; 02/12/2026, commit `e261443`)

**Nguồn:** thư mục `Downloads\Fishstream-Tro-ly-AI` chỉ có `Fishstream-Tro-ly-AI.patch`. Không áp nguyên patch. Đã lấy:

| Phần của gói | Cách dùng |
|---|---|
| Bộ phân loại Naive Bayes đa thức: 44 câu mẫu, 3 nhãn (`simulate`, `explain`, `other`), từ và cụm hai từ, làm trơn Laplace, ngưỡng ≥ 3 từ đã biết và chênh điểm ≥ log 3 | Giữ nguyên trong `src/assistant/intent.js`, xuất `detectIntent` |
| Chặn câu nhờ làm thay hoặc phủ định ("chuyển tiền", "đặt hàng", "hoãn mua", "đừng", "không muốn"...) | Giữ nguyên, trả `blocked: true` |
| Bộ đọc giá, tên riêng của gói | **Không dùng.** Chat dùng `extractAmountFromQuery`, `extractItemName` đã sửa |
| Ô "Trợ lý AI tài chính" trên Tổng quan | **Không dùng.** Giữ chatbox của thành viên |
| 11 câu test của gói | Dùng 10 câu trong `tests/assistant.test.js`. Bỏ "Tính thử mua áo 1.000k": gói hỏi lại, bộ đọc giá hiện tại hiểu là 1.000.000 đ (nhóm cần chốt) |

**Nối vào chat** (`answerUserQuery`): các chủ đề rõ ràng (mục tiêu, khoản chưa trả, lãi, thiết lập) vẫn xét theo từ khóa trước. Sau đó:

1. Câu bị chặn: chỉ hướng dẫn ("Fishstream không chuyển tiền, đặt hàng hay tự thay đổi kế hoạch thay bạn..."), không nút, không tính.
2. Thử chi khi Naive Bayes trả `simulate` **hoặc** có từ khóa cũ (mua, thử, giá...). Giá 0 đ thì hỏi lại.
3. Hỏi ngân sách khi Naive Bayes trả `explain` hoặc có từ khóa cũ.
4. Còn lại: hướng dẫn chung.

Nhờ mô hình, các câu như "Tôi định chi cho một chiếc bàn 2 triệu xem ảnh hưởng thế nào" (mở bảng thử "bàn", 2.000.000) và "Tình hình chi tiêu hiện tại của tôi thế nào?" (trả số ngân sách) được nhận ra dù không có từ khóa cũ. Bộ đọc tên nhận thêm "chi cho", "tiêu cho".

**Không đổi:** giao diện chat, `app.js`, luồng trả một phần, xử lý hộp thoại. Không thêm API, không gọi mạng; test chạy với `fetch` bị chặn. Không lấy mã từ `963125d` (OpenAI); chỉ đối chiếu: ở đó mô hình chuẩn bị thao tác và mở luôn, còn ở đây người dùng phải bấm nút trong chat, rồi chốt qua các hộp xác nhận hiện có.

**Giới hạn của mô hình:** học từ 44 câu do nhóm viết, **chưa đo độ chính xác** trên tập câu thật. Dò trên trình duyệt thấy:
- "giải thích giùm mình cái vụ hôm qua ở lớp học thêm" bị hiểu là hỏi ngân sách. Chat chỉ trả số, không có thao tác.
- "tôi có thiếu tiền không", "mua bánh mì sáng nay" bị trả `other`. Câu thứ hai vẫn thành thử chi nhờ từ khóa "mua".

Vì vậy từ khóa cũ được giữ làm đường song song. Thêm câu mẫu, hoặc đổi sang bộ phân loại khác, thì phải giữ các test ranh giới trong `tests/assistant.test.js`.

### AI-1 lượt 2: sửa theo 8 ca thử trên web (02/12/2026, chưa commit)

**Lỗi ở `e261443`** (dò lại bằng chính `answerUserQuery` trong trình duyệt trước khi sửa):

| Câu | Trước | Nguyên nhân |
|---|---|---|
| "Dời khoản mua máy xay 720k sang tháng sau giúp mình." | Mô phỏng mua ngay máy xay 720.000 đ, có nút | Naive Bayes trả `other` nhưng từ khóa "mua" và giá vẫn đưa sang thử chi. "Lùi khoản mua tai nghe 800k sang kỳ sau nhé" thì chính Naive Bayes trả `simulate` |
| "Giải thích giúp mình đề bài có câu ‘mua 3 quyển vở hết 45k’." | Mô phỏng "3 quyển vở" 45.000 đ, có nút | Lời trích được đọc như câu của người dùng |
| "Mình định mua Galaxy A55 giá 6 triệu rưỡi, thử giúp mình." | 6.000.000 đ | Bộ đọc giá lấy "6 triệu", bỏ "rưỡi". Cùng lỗi: "2 triệu 3" ra 2.000.000, "1 triệu 2 trăm" ra 1.000.000, "1tr5" ra 1.000.000, "15 triệu 500 nghìn" thành hai giá |
| "Mình đang phân vân giữa bàn học giá 850k với 1,1 triệu..." | Tên "Mình đang phân vân giữa bàn học" | Không bỏ từ đệm trước tên |
| "Máy xay có nơi bán 590.000 đ, chỗ khác bán 720.000 đ. Thử xem mua thì sao?" | Không có tên ("Thử khoản này") | Chỉ tìm tên sau "mua", mà "mua" ở cuối câu |
| "Thử khoản ‘bàn học’ giá 850k" (ca đối chứng) | Tên "Thử khoản ‘bàn học" | Không nhận tên trong ngoặc |

**Sửa theo quy tắc chung:**

1. **Xét mục đích cả câu trước mọi từ khóa.** `detectIntent` (`src/assistant/intent.js`) trả thêm `reason` khi chặn:
   - `citation`: câu có đề bài, bài tập (`bài toán`, `đề bài`, `giải giúp`...).
   - `defer`: dời sang kỳ sau. Động từ có dấu "dời", "lùi", "hoãn", "gia hạn", "để sau"; hoặc cụm thời gian "sang, qua, đến, tới, vào, chờ, đợi + tháng, kỳ, tuần, năm, đợt + sau, tới". Câu có "mục tiêu", "lộ trình" thì không tính là dời.
   - `action`, `negated`: như cũ.

   Chat xét lời trích, `citation`, `defer` **trước** cả quy tắc chủ đề lẫn Naive Bayes và từ khóa, nên câu ngoài phạm vi không rơi xuống thử chi vì có "mua" và giá. Câu dời kỳ nhận "Chat chưa hỗ trợ dời khoản mua sang kỳ sau...", câu đề bài nhận hướng dẫn phạm vi; cả hai không có số mô phỏng, không có nút.
2. **Lời trích.** Đoạn trong ngoặc (“…”, ‘…’, "…", '…', «…») có giá hoặc "mua", "sắm", "bán", "hết" là lời trích: bỏ ra khỏi câu trước khi đọc ý định, tên và giá. Bỏ xong mà câu không còn giá thì chỉ hướng dẫn. Ngoặc không có giá hay động từ đó là tên khoản và được lấy nguyên văn.
3. **Giá nhiều phần** (`readPrice` trong `src/explain/chat-assistant.js`) đọc trọn cụm:
   - "6 triệu rưỡi" ra 6.500.000; "15 triệu 500 nghìn" ra 15.500.000.
   - "2 triệu 3" ra 2.300.000; "1tr5" ra 1.500.000; "45k5" ra 45.500.
   - "1 triệu 2 trăm" ra 1.200.000; "2 trăm nghìn" ra 200.000.
   - "300k 2 cái": số 2 là số lượng, không thuộc về giá.

   Cụm chưa chắc thì trả `error: 'unclear'` và hỏi lại, kèm đúng đoạn chưa rõ. Chat không trả số ngân sách và không tạo nút, kể cả ở nhánh hỏi ngân sách. Các cụm này gồm:
   - "1 triệu hai trăm", "2 triệu 3 rưỡi", "5 trăm".
   - "1,5 triệu 3", "1 triệu 2 trăm 5".
   - "100k 2 quần".
4. **Tên khoản:**
   - Bỏ từ đệm ở đầu ("mình", "đang", "phân vân", "giữa", "thử", "khoản"...).
   - Không có "mua", hoặc sau "mua" không có tên, thì nhận "<tên> giá", "<tên> có nơi bán", "<tên> ở", "<tên> trên".
   - "bán", "ở" xét trên chữ có dấu để không lẫn với "bàn", "ô".
   - Tên chỉ gồm từ chung chung ("này", "chi") thì bỏ, để giao diện tự đặt tên.
   - Nút chọn giá ghi "Thử bàn học 850.000 đ", "Thử Máy xay 590.000 đ".
5. Không nhận "đồng" làm đơn vị tiền vì trùng "đồng hồ" ("Mua 2 đồng hồ 500k" ra 500.000).

**Không đổi:** chatbox, Naive Bayes và 44 câu mẫu, bộ tính, bước xác nhận trước khi lưu, `app.js`. Không cần khóa API.

**Giới hạn còn lại:**
- Nhận dời kỳ theo từ khóa: "Nếu mua áo 300k thì sang tháng sau còn bao nhiêu?" cũng nhận câu báo chưa hỗ trợ dời kỳ. Câu "...còn đủ tiền trọ tháng sau không?" (không có "sang", "vào"...) vẫn là thử chi.
- Tên trong ngoặc có "mua", "bán", "hết" (‘Quà mua cho mẹ’) bị coi là lời trích.
- "1 triệu 2 trăm" đọc theo cách nói thường ngày là 1.200.000, không phải 1.000.200.
- "2 triệu 3" là 2.300.000. "2 triệu 35" là 2.350.000.
- Giá viết hoàn toàn bằng chữ ("hai triệu") vẫn chưa đọc được; chat hỏi giá như khi thiếu giá.

### Trợ lý Hỏi Fishstream (FS-03, FS-12; ghép 02/12/2026)

**Lấy từ commit `25efb4f` của thành viên**, không merge hay cherry-pick cả commit:

| Phần | Cách lấy |
|---|---|
| `src/explain/chat-assistant.js`, `src/ui/chatbox.js`, `tests/chat-assistant.test.js`, `tests/chat-ui.test.js` | Chép nguyên (trùng từng byte), rồi sửa như dưới |
| Khối CSS chat trong `src/styles.css` | Chép nguyên, trùng từng dòng |
| `src/ui/app.js`, `tests/run.js`, `README.md` | Ghép từng đoạn vào bản hiện tại |

Với mã hiện tại, 50 test của thành viên đạt ngay sau khi ghép (630/630). **Đã sửa để khớp bản hiện tại:**

- **Đọc giá** (`extractAmountFromQuery`): trước lấy số đầu tiên, nên "iPhone 15 giá 12 triệu" ra 15 đ. Nay chỉ nhận đoạn có đơn vị (k, nghìn, tr, triệu, tỷ, đ), số từ 1.000 trở lên, số đứng sau "giá", "chi"... hoặc có dấu âm. Số trần nhỏ và số dính chữ như "15pro", "20000mAh" thuộc về tên. Hai mức giá khác nhau thì trả `multiple`, kèm các mức.
- **Đọc tên** (`extractItemName`, mới): phần sau "mua"/"sắm" tới giá hoặc từ dừng ("giá", "thì", "được không"...), giữ chữ hoa và dấu; câu không có "mua" thì nhận dạng "<tên> giá <số>". Không đọc được, hoặc dài quá 60 ký tự, thì để trống và bảng thử dùng tên tự đặt.
- **Hỏi lại:** hai mức giá thì hỏi "Bạn muốn thử mức nào" kèm một nút cho mỗi mức (`answer.actions`; `chatbox.js` vẽ nhiều nút). Thiếu giá thì hỏi giá, nút mở bảng thử với tên và giá trống.
- **Khoản chưa trả:** tính phần còn phải trả từ giao dịch (`summarizePayments`), nêu số đã trả; nhắc nút "Ghi nhận thanh toán" theo tên hiện tại.
- **"lãi" và "lại":** bỏ dấu đều thành "lai". Câu gốc có "lãi" thì là hỏi lãi; gõ không dấu mà có "mua" thì là hỏi mua.
- **`app.js`:** hành động mở bảng thử dùng tên từ chat; nếu bảng thử đang mở thì đổi giá và tên của chính nháp đó. Nếu nháp cũ đã đóng mà `close` chưa tới thì bỏ nó (`dropClosedDrafts`) rồi mở lượt mới, để không ghi đè một lượt sửa khoản đã chốt.
- **Test của thành viên:** chỉ đổi một chỗ: hành động thử nay có thêm `name: 'tai nghe'`.

Chat **không tự chốt, không ghi giao dịch**. Nút trong chat chỉ mở bảng thử hoặc chuyển trang; chốt, thanh toán vẫn qua các hộp xác nhận hiện có. Số tiền do bộ tính trả về.

| Ca | Kết quả |
|---|---|
| "Nếu mua tai nghe 1,2 triệu thì sao?" | 1.200.000 đ, thiếu 200.000 đ chi phí; bảng thử mở với "tai nghe", 1.200.000 |
| "Nếu mua iPhone 15 giá 12 triệu thì sao?" | 12.000.000 đ; bảng thử mở với "iPhone 15", 12.000.000 |
| "Tai nghe giá 1,2 triệu hay 800k?" | Hỏi muốn thử mức nào, hai nút; chọn 800.000 thì mở đúng mức |
| Câu thiếu giá | Hỏi giá; bảng thử mở với tên, giá trống, nút Chốt khóa |
| Hỏi mức chi mỗi ngày | Khớp số đang hiện ở Tổng quan, kể cả sau khi trả một phần |
| Hỏi, mở bảng thử, Hủy | Không ghi gì; chốt vẫn qua cảnh báo thiếu tiền |

**Giới hạn:** (trước AI-1) nhận diện dựa trên từ khóa và mẫu câu; AI-1 thêm Naive Bayes ở trên. Tên lấy theo vị trí trong câu, nên câu như "mua 2 cái áo" cho tên "2 cái áo". Khi chat điền tên, dòng gợi ý dưới ô tên ghi "Để trống thì dùng tên '<tên từ chat>'". Trên màn hẹp, nút "Hỏi Fishstream" nổi trên nội dung trang (theo thiết kế của thành viên); chưa kiểm nút này có che nút nào của trang hay không.

### Lõi thực đơn (FS-07, FS-12; 02/12/2026)

Hàm thuần trong `src/core/menu.js`, theo đặc tả AI cập nhật. Chưa màn hình nào dùng tới.

- `planMenu(input, dishes)` lập cả kỳ. `swapMeal` và `replanMenu` trả **đề xuất** gồm món trước và sau, chênh lệch, tổng mới; `applyMenuProposal` mới đổi thực đơn. Đề xuất của phiên bản cũ bị từ chối; bỏ đề xuất là không áp.
- **`recordMeal` ghi bữa đã ăn hoặc đã bỏ ngay, tách khỏi đề xuất xếp lại.** Bữa đã ăn là việc đã xảy ra, nên phải ghi được cả khi vượt ngân sách hoặc khi người dùng bỏ đề xuất.
- **Còn lại = ngân sách − đã chi − cam kết chưa trả.** Trần là tổng kỳ, không có trần theo ngày. `spent` do bên ngoài đưa vào và đã gồm chi phí các bữa đã ăn, nên không cộng lần nữa.
- Mỗi lần chọn món đều chừa đủ tiền cho phương án rẻ nhất của các bữa sau, nên lập được thì luôn tìm ra (đã đối chiếu vét cạn bài toán nhỏ).
- Thứ tự ưu tiên: không trùng trong ngày hay ngày liền kề → không ăn lấn quá xa nhịp chi → giữ món cũ khi xếp lại → ít lặp trong 6 ngày → đúng sở thích → gần nhịp chi → ít dùng cả kỳ → mã món. Không dùng ngẫu nhiên hay đồng hồ.
- Đổi một bữa thì giữ các bữa khác; chỉ khi vượt phần còn lại mới xếp lại. `fresh: true` chọn lại từ đầu.
- Trả `unknown_terms` khi tên cần tránh hoặc sở thích không có trong danh mục, `over_budget` kèm số thiếu, `no_dish` kèm loại bữa (không có số thiếu).

**Giới hạn:** danh mục 30 món và giá là **số minh họa**, không phải giá khảo sát. Cần tránh lọc theo món và nguyên liệu có khai báo trong danh mục; **không dùng để bảo đảm an toàn dị ứng**. Một món một bữa, chưa ghép nhiều món. Chưa có dinh dưỡng tham khảo hoặc tổng hợp nguyên liệu theo khẩu phần. Bữa ở ngày đã qua mà chưa ghi vẫn được coi là chưa thực hiện, vì bộ tính không đọc ngày hiện tại.

| Ca nghiệm thu | Kết quả thật |
|---|---|
| 3.000.000 đ, 30 ngày, 1 người, 3 bữa | 90 bữa, tổng **2.883.000 đ**; ngày rẻ nhất 81.000, đắt nhất 109.000; 23 món; không trùng món trong ngày hay ngày liền kề |
| Ngày 80.000 và ngày 120.000 | Hợp lệ khi tổng kỳ trong hạn mức (ca riêng, 2 ngày, ngân sách 200.000) |
| Món cần tránh theo món, theo nguyên liệu | Không xuất hiện khi lập, đổi món, xếp lại |
| Đã chi 1.200.000, còn 1.800.000, chọn lại từ đầu | 36 bữa đã ăn giống hệt trước; 54 bữa còn lại từ 1.757.000 thành **1.737.000 đ** (8 bữa đổi); tổng mới **2.937.000 đ**; danh sách giao dịch truyền kèm không đổi |
| Như trên, xếp lại đổi ít nhất | Vẫn trong 1.800.000 |

### Giới hạn và điểm cần biết trong code

Các điểm dưới đây gồm cả phần đã có test và phần chỉ thấy trong code.

- `startEditTrial` mở được cả khoản có sẵn (tiền trọ, tiền ăn). Giao diện chỉ hiện nút "Sửa" ở khoản thêm từ thử giá.
- Thu chi mỗi tháng và mức giảm của từng phương án lấy từ `src/data/sample-car-goal.js`; giao diện chỉ cho xem, chưa cho sửa.
- `store.removeItem` xóa và lưu ngay khi được gọi. Bước hỏi xác nhận nằm ở giao diện (`item-confirm.js`), nên màn hình mới muốn xóa khoản phải đi qua hộp này.
- **Số dư:** bản demo lưu `plan.balance` trực tiếp, cạnh giao dịch và trạng thái khoản mua. Đây là **cách hiện tại**, khác đề xuất tính lại từ giao dịch trong project-plan. App không phát hiện được số dư bị sửa ngoài app. Sửa số dư trong Thiết lập ghi đè số dư và không tạo giao dịch điều chỉnh; **cách xử lý điều chỉnh này cần nhóm chốt khi mở rộng sổ giao dịch.**
- **Số dư âm bị chặn:** số tiền của lần trả không được vượt số dư trong app; có thể nhập nhỏ hơn để trả một phần.
- **Không lưu được:** thanh toán chỉ giữ trong phiên, app cảnh báo; tải lại thì về bản đã lưu và khoản vẫn còn phải trả.
- **Chưa có thao tác hoàn tác thanh toán.** Nút Hoàn tác chỉ dành cho xóa khoản.
- **Ngày giao dịch** lấy từ hồ sơ demo (`asOf`, 22/12/2026), vì app không đọc đồng hồ máy.
- Ở `src/ui`, chỉ `payDialog` gọi `store.recordPayment`. Chống ghi trùng nằm trong store.
- Giao diện chưa có cách đặt ngày đến hạn. Khoản quá hạn trong test và thao tác tự động được tạo bằng cách sửa `dueDate` trong bản lưu.
- Khoản đã xóa vẫn nằm trong bản lưu với trạng thái `dismissed`. Ngoài nút Hoàn tác, chưa có màn khôi phục.
- Bảng gửi tiết kiệm từng tháng (`listSavingsMonths`) có trong bộ tính và có test, nhưng chưa có màn hình.
- Mã khoản dùng `crypto.randomUUID()`: có trên `127.0.0.1` và HTTPS, không có khi mở bằng địa chỉ LAN qua HTTP (ví dụ thử bằng điện thoại cùng mạng).
- Khi số chi đã khai báo vượt thu nhập, "cần dành thêm" vẫn so với mức hiện tại là 0 đ; phần vượt hiện riêng ở từng phương án.
- Kiểm tra xung đột giữa hai tab là đọc rồi ghi liền nhau, không có khóa. Ca hai tab thao tác **lần lượt** đã kiểm. Ca hai tab xác nhận **đồng thời chưa được kiểm tra**.
- **Phạm vi đã kiểm với bản lưu cũ** (nay `schemaVersion: 4`, đọc được 1, 2, 3). Tăng lên 4 dù cùng các trường, vì app bản 3 coi khoản trả một phần là dữ liệu hỏng và có thể ghi đè. Chuyển sang 4 ở lần lưu đầu, không phải khi mở. Các dòng 1 và 2 kiểm khi app còn ghi phiên bản 3; sau khi lên 4 chỉ chạy lại bằng test, và bản 1 bằng thao tác trình duyệt:

| Bản lưu | Đã kiểm | Chưa kiểm |
|---|---|---|
| 1 | Bản do app Chặng 1 thật ghi: mở, chốt lộ trình, sửa giá (thao tác trình duyệt). Ghi nhận thanh toán: chỉ với dữ liệu hạ từ 3 xuống 1 (test) | Ghi nhận thanh toán trên bản do app Chặng 1 thật ghi |
| 2 | **Bản do app cũ thật ghi** ở `5198752` và `35c6f42`: mở, Hủy, ghi nhận thanh toán, tải lại, đóng hẳn rồi mở lại (kiểm tra tự động trên app thật, Edge). Dữ liệu hạ từ phiên bản 3 (test) | Người thật thao tác; Chrome với bản do app cũ ghi; lần lưu đầu là thao tác khác thanh toán |
| 3 | **Bản do app `f73b25d` thật ghi**, có một khoản đã trả đủ: mở, trả một phần khoản khác, lưu v4, tải lại (Edge, Chrome). Bản lưu hỏng (test) | Người thật thao tác |
| 4 | Mở lại, tải lại, bản lưu hỏng. App cũ `f73b25d` mở bản 4: báo phiên bản mới hơn, không ghi đè (Edge, Chrome) | – |
| 5 trở lên | Giả lập: không đọc, không ghi đè | – |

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
| `src/storage/localStore.js` | Khóa `fishstream:v1:<hồ sơ>:<ngày mốc>`. Ghi `schemaVersion: 4` (2 thêm `plan.goal`, 3 thêm `plan.transactions` và trạng thái `paid`, 4 cho phép nhiều giao dịch một khoản), đọc được 1 đến 4 |
| `src/core/ledger.js` | Tổng đã trả, phần còn lại, đọc số tiền một lần trả, thêm giao dịch, kiểm tra sổ khớp khoản |
| `src/data/sample-student.js`, `sample-car-goal.js` | Hồ sơ demo; ví dụ mua xe (thu chi và mức giảm, không ghi số tháng) |
| `index.html`, `src/main.js`, `src/styles.css` | Trang app |
| `src/ui/app.js` | Nối các màn hình với store |
| `src/ui/shell.js` | Menu, thông báo chung, chuyển trang |
| `src/ui/overview.js`, `simulator.js`, `compare.js`, `confirm.js`, `dom.js` | Màn hình Chặng 1 và hàm dựng DOM |
| `src/ui/goal-page.js`, `goal-dialogs.js`, `settings.js` | Màn hình Chặng 2 |
| `src/ui/savings-dialog.js`, `item-confirm.js`, `pay-dialog.js`, `history.js` | Hộp so sánh gửi tiết kiệm; hộp xác nhận xóa; hộp ghi nhận thanh toán; trang Lịch sử |
| `src/explain/templates.js`, `goal-templates.js`, `savings-templates.js` | Câu chữ điền số từ bộ tính và store |
| `tests/run.js`, `tests/*.test.js` | Bộ test; tệp test mới phải thêm vào `run.js` |
| `tools/serve.py`, `tools/run_tests.py` | Máy chủ cục bộ, chạy test |

### Kết quả mới nhất: AI-1 lượt 2 (02/12/2026, nhánh `feature/ai-chat-integration` trên `e261443`)

| Kiểm tra | Kết quả |
|---|---|
| Trước khi sửa (`e261443`) | 699 test (đã đạt khi commit) |
| Sau khi sửa | **750/750**, ba lượt liền. Thêm 51 test trong `tests/assistant.test.js`, 3 test cũ đổi theo trường `reason` |
| Chèn 32 lỗi vào các quy tắc mới (chỉ chạy test chat và trợ lý) | Lần đầu lọt 11, toàn là quy tắc chưa có câu test riêng; thêm câu, chèn lại thì bắt cả 32. Một câu thêm vào lộ ra lỗi thật: gọi thẳng `extractItemName` với câu có lời trích thì lấy tên từ "mua" trong lời trích. Đã sửa |
| App thật, **kiểm tra tự động** bằng chuột và phím (Edge 158, Chrome 158) | **43/43** mỗi trình duyệt |

Ca đã chạy trên trình duyệt. Trước đó đã chốt một khoản 100.000 đ để có kế hoạch đã lưu, nên số ngân sách khác hồ sơ mẫu. Mỗi lượt tải lại trang, hỏi, bấm nút, đọc thẳng ô Tên và ô Giá trong bảng thử, bấm Hủy, rồi so bản lưu trong `localStorage` với bản trước khi hỏi.

| Câu nhập | Phản hồi | Nút | Tên, giá sau khi bấm |
|---|---|---|---|
| Dời khoản mua máy xay 720k sang tháng sau giúp mình. | "Chat chưa hỗ trợ dời khoản mua sang kỳ sau. Tôi không mô phỏng mua ngay và kế hoạch không đổi..." | Không | Không mở hộp nào |
| Lùi khoản mua tai nghe 800k sang kỳ sau nhé | Như trên | Không | Không mở hộp nào |
| Giải thích giúp mình đề bài có câu ‘mua 3 quyển vở hết 45k’. | "Có vẻ đây là đề bài hoặc nội dung trích dẫn, không phải khoản bạn định mua, nên tôi không mô phỏng..." | Không | Không mở hộp nào |
| Bài toán: An mua 2 cây bút hết 10k, giải giúp mình | Như trên | Không | Không mở hộp nào |
| Thử khoản ‘bàn học’ giá 850k | "Nếu mua bàn học 850.000 đ: 0 đ/ngày..." | Mở bảng thử 850.000 đ | bàn học, 850.000 |
| Mình định mua Galaxy A55 giá 6 triệu rưỡi, thử giúp mình. | "Nếu mua Galaxy A55 6.500.000 đ: 0 đ/ngày..." | Mở bảng thử 6.500.000 đ | Galaxy A55, 6.500.000 |
| Mua áo 2 triệu 3 | "Nếu mua áo 2.300.000 đ..." | Mở bảng thử 2.300.000 đ | áo, 2.300.000 |
| Mua tai nghe 1 triệu hai trăm | "Tôi chưa chắc cách đọc giá "1 triệu hai trăm". Nhập lại giá bằng chữ số..." | Không | Không mở hộp nào |
| Mình đang phân vân giữa bàn học giá 850k với 1,1 triệu, thử giúp mình với. | "Câu có 2 mức giá: 850.000 đ hay 1.100.000 đ. Bạn muốn thử mức nào?" | Thử bàn học 850.000 đ; Thử bàn học 1.100.000 đ | Nút 1: bàn học, 850.000. Nút 2 (lượt riêng): bàn học, 1.100.000 |
| Máy xay có nơi bán 590.000 đ, chỗ khác bán 720.000 đ. Thử xem mua thì sao? | "Câu có 2 mức giá: 590.000 đ hay 720.000 đ. Bạn muốn thử mức nào?" | Thử Máy xay 590.000 đ; Thử Máy xay 720.000 đ | Nút 1: Máy xay, 590.000. Nút 2 (lượt riêng): Máy xay, 720.000 |
| Nếu mua iPad Air 5 giá 9.500.000 đ thì sao? | "Nếu mua iPad Air 5 9.500.000 đ..." | Mở bảng thử 9.500.000 đ | iPad Air 5, 9.500.000 |
| Thử mua GoPro Hero 12 | "Bạn muốn thử GoPro Hero 12 với giá bao nhiêu?..." | Mở bảng Thử khoản chi | GoPro Hero 12, giá trống, Chốt bị khóa |
| Chuyển tiền 450k cho bạn giúp mình | "Fishstream không chuyển tiền, đặt hàng hay tự thay đổi kế hoạch thay bạn..." | Không | Không mở hộp nào |
| Nếu mua tai nghe 1,2 triệu thì sao? (hồi quy) | "Nếu mua tai nghe 1.200.000 đ..." | Mở bảng thử 1.200.000 đ | tai nghe, 1.200.000 |

Sau mỗi lượt: không còn hộp nào mở, bản lưu không đổi. Rộng 360 và 320 px không cuộn ngang. Console không lỗi, không gọi ra ngoài. Chưa có người thật kiểm. Không chạy lại trên trình duyệt các kịch bản thanh toán, mục tiêu, hộp thoại vì không sửa các phần đó.

### Kết quả AI-1 lượt 1 (02/12/2026, nay ở `e261443`)

| Kiểm tra | Kết quả |
|---|---|
| Trước khi sửa (`03a72e5`) | 666 test (đã đạt khi commit) |
| Sau khi nối Naive Bayes | **699/699**, ba lượt liền |
| Chèn 16 lỗi vào `intent.js` và chỗ nối trong `chat-assistant.js` (chỉ chạy test chat và trợ lý) | Lần đầu lọt 5, cả 5 ở bên trong bộ phân loại. Đã dò câu ranh giới trên trình duyệt, thêm 9 test, chèn lại thì bắt cả 5 |
| App thật, **kiểm tra tự động** bằng chuột và phím (Edge 158, Chrome 158) | **30/30** mỗi trình duyệt |

Các ca đã chạy trên trình duyệt:
- **Bảng thử mở đúng tên và giá:** "Nếu mua tai nghe 1,2 triệu thì sao?" (tai nghe, 1.200.000) và "Nếu mua iPhone 15 giá 12 triệu thì sao?" (iPhone 15, 12.000.000).
- **Hỏi lại:** câu có hai giá hiện hai nút và chọn 800.000 thì mở đúng mức; câu thiếu giá thì hỏi giá; giá 0 đ thì hỏi lại.
- **Chỉ hướng dẫn, không nút, không mở hộp:** "Chuyển tiền 800k cho Lan", "Đừng mua tai nghe 800k", "Hoãn mua tai nghe đến tháng sau", "Mèo cá 800k".
- **Câu không có từ khóa cũ:** câu hỏi ngân sách trả số khớp Tổng quan; "chi cho một chiếc bàn 2 triệu" mở bảng thử "bàn".
- **Ngân sách khớp Tổng quan** sau khi trả một phần 150.000.
- **Không ghi gì:** hỏi, mở rồi hủy bảng thử thì bản lưu không đổi; chốt vẫn qua cảnh báo thiếu tiền.
- Rộng 1280, 360, 320 px; Console không lỗi; không gọi ra ngoài.

Lượt này không chạy lại các kịch bản cũ (thanh toán, mục tiêu, hộp thoại), vì không đổi giao diện, store hay `app.js`; bộ test tự động vẫn đạt. Chưa có người thật kiểm.

### Kết quả ghép trợ lý Hỏi Fishstream (02/12/2026, nay ở `03a72e5`)

| Kiểm tra | Kết quả |
|---|---|
| Trước khi ghép (`523b0c6`) | 580/580 |
| Ghép nguyên phần chat, chưa sửa | 630/630 (thêm 50 test của thành viên) |
| Sau khi sửa đọc giá, tên và thêm `tests/chat-trial.test.js` | **666/666**, ba lượt liền |
| Ép mọi `close` trễ 60 ms và 250 ms (bản sao) | 657/657 ở cả hai mức (đo trước khi thêm 9 test cuối) |
| Chat đến bảng mô phỏng trên app thật: Enter, chuột, Escape thật; 1280, 360, 320 px | **21/21 Edge, 21/21 Chrome** |
| Chạy lại: `close` đến muộn; trả một phần; đặt tên và xóa; gửi tiết kiệm; Chặng 2; Chặng 1 | 29/29, 50/50, 53/53, 33/33, 68/68, 45/45 trên mỗi trình duyệt |
| Chèn lỗi vào phần đọc giá, tên và nối `app.js` (chỉ chạy test chat) | 28 lỗi, lọt 10: 8 đã thêm test, 1 không đổi hành vi đã bỏ, 1 do điều kiện trùng đã gộp. Chèn lại các lỗi đó: bắt hết |

Lần đầu chạy kịch bản chat trên app thật sai 3 bước. Nguyên nhân ở **script kiểm tra**: nó gắn cùng một `id` cho nút của hai tin nhắn và bấm nhầm nút cũ. Sửa script thì đạt; mã app không đổi vì việc này. Kịch bản nằm ngoài kho. Chưa có người thật kiểm chat.

### Kết quả sửa sự kiện `close` đến muộn (02/12/2026, nay ở `523b0c6`)

**Lỗi:** `close` của `<dialog>` đến không đồng bộ. Chốt lượt A rồi mở lượt B ngay, `close` của A đến sau và `onClose` hủy nháp đang mở, tức nháp của B.

| Hộp | Trước khi sửa (test giữ rồi phát `close`) | Cách sửa |
|---|---|---|
| Màn thử (`simulator.js`) | Mất nháp B | `dialogEl`: bỏ qua `close` khi hộp đã mở lại |
| Cảnh báo thiếu tiền (`confirm.js`) | Cảnh báo mới bị từ chối nhầm; giành tiêu điểm của B | `dialogEl`, và chỉ xử lý trong đúng lượt đã mở nó (`inSession`) |
| Xác nhận xóa (`item-confirm.js`) | Hộp mới còn mở nhưng bấm xóa không có tác dụng | `dialogEl` |
| Biểu mẫu mục tiêu (`goal-dialogs.js`) | Mất nháp lộ trình B | `dialogEl` |
| So sánh giá, So sánh lộ trình | Không phá nháp; có thể giành tiêu điểm của lượt khác | `inSession` |
| Thanh toán (`pay-dialog.js`) | Không lỗi, đã có chốt riêng | Chuyển sang `dialogEl` |
| Xem trước lộ trình, gửi tiết kiệm | Không lỗi, không có việc khi đóng | Giữ nguyên |

**Lỗi liên quan, cùng sửa:** bấm Hủy rồi mở lượt khác, thanh toán, lưu thiết lập hay mở mục tiêu ngay thì thao tác bị nuốt, vì nháp cũ chỉ được bỏ khi `close` tới. Nay `dropClosedDrafts` trong `app.js` bỏ nháp của hộp đã đóng trước khi bắt đầu thao tác mới.

| Ca nghiệm thu | Kết quả |
|---|---|
| 1. Chốt A, mở B ngay, chờ `close` của A | Đạt: B vẫn mở, giữ nháp và chốt được (cả khi A có cảnh báo, cả mục tiêu) |
| 2. Hủy, Escape | Đạt: chỉ nháp của lượt đó bị bỏ; tiêu điểm về nút Sửa, Thử khoản chi hoặc Tạo mục tiêu |
| 3. Từ chối cảnh báo | Đạt: hộp đóng, nháp còn, sửa giá và chốt lại được |
| 4. Xóa, thanh toán một phần | Đạt: bấm đúp chỉ thực hiện một lần, kể cả khi `close` cũ đến muộn |

**Test hồi quy** (`tests/dialog-close.test.js`): `holdCloses` giữ sự kiện `close` thật rồi phát lại đúng thứ tự, không dùng thời gian chờ. `tick` trong `ui-helper.js` chờ từng sự kiện `close` đang đợi (mức 10 giây chỉ để báo lỗi). Không test cũ nào phải đổi nội dung.

| Kiểm tra | Kết quả |
|---|---|
| Test mới trên mã chưa sửa | 17/24 sai; 555 test cũ đều đạt |
| `python -B tools/run_tests.py` sau khi sửa | 579/579, ba lượt; thêm 1 test rồi **580/580** |
| Lặp cả bộ (579 test) trên bản sao, giới hạn giờ nới thành 240 giây | 10/10 lượt đạt, kể cả một lượt 91 giây |
| Ép mọi `close` trễ 60 ms, 250 ms (bản sao) | 579/579 ở cả hai mức (trước khi sửa, 60 ms làm 31 test sai) |
| App thật, `close` trễ 600 ms, chuột và Escape thật | Bản `2fca150`: 16/29, có lỗi Console. Sau khi sửa: **29/29 Edge, 29/29 Chrome** |
| Chạy lại: đặt tên và xóa; trả một phần; gửi tiết kiệm; Chặng 2; Chặng 1 | 53/53, 50/50, 33/33, 68/68, 45/45 trên mỗi trình duyệt |
| Chèn 32 lỗi vào bản sửa | Lọt 3: hai đã thêm test và bắt được, một tương đương (không bấm được nút ngoài khi hộp đang mở) |

Một lượt Chặng 1 trên Chrome dừng khi đóng trình duyệt (tiến trình không thoát trong 90 giây, máy thiếu RAM), không tính; chạy lại đạt. Các kịch bản app thật nằm ngoài kho. Chưa có người thật kiểm.

### Kết quả lõi thực đơn (02/12/2026, mã nay ở `2fca150`)

`python -B tools/run_tests.py`, Edge: 499/499 trước khi sửa; **555/555** sau khi thêm 56 test thực đơn. Không sửa nội dung test cũ; `tests/run.js` chỉ thêm phần nạp và in ca thực đơn. Không chạy lại thao tác trình duyệt, vì không màn hình, store hay bản lưu nào đổi.

Chèn lỗi vào bản sao, chỉ chạy riêng test thực đơn để không lẫn với test giao diện từng chập chờn (script ngoài kho): 85 lỗi, lần đầu lọt 13. Đã thêm 8 test và bỏ 2 dòng mã thừa. Chèn lại 83 lỗi còn áp dụng được: bắt 82, một lỗi lọt là thay đổi tương đương (thứ tự ghép hai nhóm bữa không giao nhau).

### Kết quả trả một phần (01/12/2026, bản làm việc trên `f73b25d`)

Windows, Edge 158.0.4370.45, Chrome 158.0.8127.88, chạy ẩn. Các mục phía dưới là kết quả của các mốc trước, giữ để đối chiếu.

| Kiểm tra | Kết quả |
|---|---|
| Bộ test trước khi sửa (đã có G7) | 428/428, một lượt |
| Bộ test sau khi thêm trả một phần | 497/497 ở cả 6 lượt; thêm 2 test rồi **499/499** ở cả 2 lượt cuối |
| Trả một phần trên app thật | **50/50** Edge, **50/50** Chrome |
| Chạy lại: đặt tên và xóa; gửi tiết kiệm; Chặng 2; Chặng 1 | 53/53, 33/33, 68/68, 45/45 trên mỗi trình duyệt |
| Chèn 59 lỗi vào bản sao | Lần đầu lọt 3. Một lỗi đã thêm test, chèn lại thì bắt được. Hai lỗi còn lại tương đương (tiêu điểm do trình duyệt tự đặt và tự trả) |

Cách đếm chèn lỗi đã đổi: chỉ tính "bắt được" khi test sai không thuộc danh sách 8 test từng chập chờn. Kịch bản thanh toán cũ (35 bước) không chạy lại vì hộp thanh toán đã thay; các bước của nó nằm trong kịch bản mới, trừ bản lưu v2. Ở kịch bản Chặng 2, số phiên bản mong đợi đổi từ 3 thành 4. Kịch bản nằm ngoài kho.

Thao tác app thật gồm: ca nghiệm thu ở mục 4; Enter trong ô tiền; nhập 0, trống, số âm, vượt phần còn lại; Hủy, Escape, tải lại khi đang nhập; bấm đúp nút mở hộp; bấm hai, ba, bốn lần nút xác nhận; gửi lại cùng lần qua store thật; hai lần riêng cùng số tiền; thiếu số dư; hai tab; ghi lỗi (giả lập); bàn phím; rộng 1280, 768, 360, 320 px; bản v3 do app cũ ghi; app cũ mở bản v4; Console không lỗi; không gọi ra ngoài.

Test cũ phải đổi: phiên bản lưu mong đợi 3 thành 4 và "bản mới hơn" 4 thành 5; `payItem` thành `startPayment` và `recordPayment`; nhãn nút; nội dung và tiêu điểm của hộp; thiếu số dư nay báo ngay trong hộp.

### Kết quả đã kiểm chứng ở các mốc trước

Môi trường: Windows, Python 3.11.3, Edge 157, Chrome 158, chạy ẩn. Các mốc trước: Chặng 1 122, Chặng 2 221, gửi tiết kiệm 291, đặt tên và xóa 349, xác nhận xóa và tên trống 371.

**A. Test tự động** (`python -B tools/run_tests.py`, trong kho): ở mốc `ad520d9` có 427 test. Kết quả ngày 01/12/2026:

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

**Kiểm tra nhanh trước G7** (kiểm tra tự động trên app thật, Edge 158.0.4370.45 chạy ẩn, cổng 8137, hồ sơ trình duyệt tạm, mã ứng dụng `ad520d9`; 48/48 kiểm tra đạt). Không chạy lại bộ test; mốc tham chiếu là 427/427 kèm sự cố không ổn định bên dưới.

| Bước | Kết quả | Số dư | Còn phải trả | Giao dịch |
|---|---|---:|---:|---:|
| 18 · Hủy | Đạt | 4.000.000 đ | 3.400.000 đ | 0 |
| 18 · Escape | Đạt | 4.000.000 đ | 3.400.000 đ | 0 |
| 19 · Xác nhận, bấm đúp | Đạt | 3.600.000 đ | 3.000.000 đ | 1, liên kết đúng khoản |
| 20 · Tải lại | Đạt | 3.600.000 đ | 3.000.000 đ | 1 |
| 20 · Đóng hẳn, mở lại, xem Lịch sử | Đạt | 3.600.000 đ | 3.000.000 đ | 1; khoản ở nhóm Đã thanh toán, không có nút |

**Nâng cấp từ bản lưu v2 do app cũ tạo.** `5198752` và `35c6f42` là hai commit ghi `schemaVersion: 2`. Với mỗi commit: clone riêng, chạy app cũ, tạo bản lưu **bằng giao diện** (khoản 400.000 đ, lộ trình 8 tháng; ở `35c6f42` thêm một khoản đã xóa), đóng trình duyệt, rồi chạy app hiện tại trên cùng địa chỉ, cổng và hồ sơ trình duyệt. Không sửa tay bản lưu. Hai commit cho cùng kết quả:

| Lúc | Kết quả | Số dư | Còn phải trả | Giao dịch | Bản lưu |
|---|---|---:|---:|---:|---|
| App cũ, sau khi chốt | Đạt | 4.000.000 đ | 3.400.000 đ | Chưa có trường này | v2 |
| App hiện tại mở, tải lại, Hủy | Đạt, không cảnh báo; khoản và lộ trình còn | 4.000.000 đ | 3.400.000 đ | 0 | **Vẫn v2, trùng từng ký tự** |
| Ghi nhận trả đủ (lần lưu đầu) | Đạt | 3.600.000 đ | 3.000.000 đ | 1 | **Chuyển sang v3** |
| Tải lại; đóng hẳn rồi mở lại | Đạt | 3.600.000 đ | 3.000.000 đ | 1 | v3 |

App **không chuyển sang v3 khi mở**, chỉ khi lưu lần đầu. Sau khi chuyển, ngoài phiên bản, `revision`, số dư, trạng thái khoản đã trả và giao dịch, mọi dữ liệu v2 giữ nguyên.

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

**Chưa kiểm tra:** hai tab xác nhận thanh toán đồng thời; lỗi ghi thật của trình duyệt (mới giả lập); Firefox, Safari, điện thoại thật, trình đọc màn hình; `localStorage` bị chặn bằng cài đặt thật của trình duyệt; mở lại bản lưu phiên bản 2 bằng app Chặng 1 (theo code Chặng 1, app cũ báo "phiên bản mới hơn" và không ghi đè).

**Thử chèn lỗi cho ghi nhận thanh toán** (script ngoài kho, ngày 01/12/2026): 46 lỗi, lần đầu lọt 3. Đã thêm test cho cả ba, chèn lại thì lệnh test trả mã 1. **Cần chạy lại:** script coi mã thoát 1 là "bị bắt", mà bộ test có lúc tự sai, nên con số này có thể cao hơn thực tế. Các đợt chèn lỗi dưới đây dùng cùng cách đếm nên cũng cần xem lại.

**Thử chèn lỗi cho xác nhận xóa và tên trống** (script ngoài kho, ngày 01/12/2026): 26 lỗi, bắt được 22. Bốn lỗi lọt đều ở `remove-confirm.js` (nay là `item-confirm.js`) và là thay đổi tương đương, không đổi hành vi (hai lần xóa mã khoản khi đóng hộp và một lần gán khi mở trùng ý nhau; `autofocus` ở nút vốn đã nhận tiêu điểm đầu tiên). Đợt đặt tên và xóa trước đó: 32 lỗi, lọt 3; một đã thêm test, một là điều kiện thừa đã bỏ, một tương đương.

**Thử chèn lỗi Chặng 2** (script ngoài kho): 47 lỗi khác nhau. Lần đầu lọt 1 lỗi (áp nháp cũ vào kế hoạch đã đổi), đã thêm test. Hai lỗi không bị bắt là thay đổi tương đương, không đổi hành vi (đặt tiêu điểm ban đầu).

**Lỗi tìm được khi xem ảnh chụp, đã sửa:** màn So sánh lộ trình mở ra ở cuối trang vì tiêu điểm nằm ở nút Quay lại. Nay tiêu điểm ở tiêu đề và có test.

### Sự cố: test giao diện không ổn định (01/12/2026)

> **Cập nhật 02/12/2026:** lỗi `close` đến muộn đã được tái hiện chắc chắn và sửa ở cả app lẫn cách chờ của test (xem "Kết quả mới nhất" ở mục 2). Lỗi này **khớp với kiểu sai** của 8 test dưới đây, và sau khi sửa không lượt nào sai kể cả khi ép trễ. Vì các lượt sai ngày 01/12 không có stack nên **vẫn không chứng minh được** đó là nguyên nhân duy nhất. Phần dưới là ghi nhận tại thời điểm 01/12, câu "giữ nguyên code và test" không còn áp dụng.

**Đã thấy** lúc 17:02–17:10 ngày 01/12/2026 bằng `python -B tools/run_tests.py`, trên **Edge** (bộ chạy luôn chọn Edge trước; lúc đó máy có 157.0.4341.60, log không ghi phiên bản). 9 trong 21 lượt sai, tổng cộng 10 lần test sai ở 8 test. Test bộ tính, store và bản lưu không sai lượt nào.

| Test (tiền tố "giao diện:") | Số lần | Thông báo | Bước bị lỗi |
|---|---:|---|---|
| xác nhận xóa, đóng hộp (Escape): khoản còn nguyên, không lưu | 2 | `Cannot read properties of null (reading 'click')` | Suy ra: tìm nút không có, sau khi thêm ba khoản |
| chuyển trang: nút Hoàn tác biến mất | 2 | Như trên | Như trên |
| xác nhận xóa, nút Hủy: khoản còn nguyên, không lưu | 1 | Như trên | Như trên |
| tải lại sau khi xóa: khoản vẫn mất, không còn nút Hoàn tác | 1 | `giá trị.1 (có mặt) nhận false, cần true` | So danh sách: thiếu một khoản |
| đổi tên khoản đang thiếu tiền: không có hộp cảnh báo | 1 | `nhận true, cần false` | Suy ra: hộp cảnh báo hoặc màn thử còn mở |
| đổi cả tên và giá: vẫn cảnh báo, tên mới hiện trong cảnh báo | 1 | `nhận false, cần true` | Suy ra: hộp cảnh báo không mở |
| thử giá sau khi chốt lộ trình vẫn đúng các ca Chặng 1 | 1 | `nhận 3.800.000 đ, cần 4.200.000 đ` | Sửa 800.000 thành 1.200.000 chưa có tác dụng |
| tên tự đặt không trùng khoản đang có sau khi xóa | 1 | `nhận Khoản muốn mua 2, cần Khoản muốn mua 3` | So tên gợi ý: thiếu một khoản |

Bộ chạy không ghi stack nên cột bước là đối chiếu từ thông báo và mã test.

**Chạy lại** (bản sao có máy đo `showModal`, `close()` và sự kiện `close`; mã app và nội dung test giống kho):

| Cách chạy | Edge 157.0.4341.60 | Edge 158.0.4370.45 |
|---|---|---|
| Riêng từng ca, 8 ca × 5 lượt | **0/40 sai** | **0/40 sai** |
| Cả bộ | **0/5 lượt sai** | **0/10 lượt sai** |
| `close` đến muộn nhất, chạy riêng | 12,3 ms | 17,3 ms |
| `close` đến muộn nhất, cả bộ | 32,7 ms | 467,6 ms |
| Test có `close` muộn hơn 20 ms, cả bộ | 2/2135 | 2/4270 |
| `close` cũ rơi vào lần mở mới | 0 | 0 |

Edge tự lên 158 lúc 18:57, sau các lượt sai. Vì vậy ca được chạy lại trên cả hai bản; bản 157 gọi thẳng từ thư mục còn trên máy.

**Kết luận: chưa tái hiện tự nhiên, chưa xác định lỗi ở app hay ở test, nên giữ nguyên code và test.**

- Đã đo được: `close` có thể đến muộn hơn 20 ms mà test chờ. Nhưng trong các lượt đo, nó không làm test nào sai.
- **Giả thuyết, chưa chứng minh cho các lượt sai:** `close` của lần mở cũ đến sau khi lần thử mới đã mở, và `onClose` trong `src/ui/app.js` hủy nháp mới vì không phân biệt lần mở. Nếu đúng thì **cả hai phía** có phần: app thiếu phân biệt, test chờ cố định 20 ms.
- Căn cứ của giả thuyết chỉ là thử **ép lỗi** ngày 01/12 trên bản sao: bỏ nhịp chờ thì 27 test sai, làm trễ `close` 60 ms thì 31 test sai, cùng kiểu thông báo. Ép lỗi cho thấy app nhạy với `close` đến muộn, không chứng minh đó là điều đã xảy ra.
- **Thông tin còn thiếu:** thời điểm `close` và stack trong một lượt sai thật; phiên bản Edge ghi ngay trong log; tải CPU và các tiến trình khác lúc 17:02–17:10.

**Nếu gặp lại:** giữ nguyên toàn bộ đầu ra, ghi giờ, phiên bản Edge, tải CPU và tên test, rồi mới chạy lại. Test sai lặp ở cùng một chỗ, hoặc sai ở bộ tính, store, bản lưu, thì coi là lỗi thật. Cách sửa dự kiến khi có căn cứ: bỏ qua `close` của lần mở cũ trong app và cho test chờ đúng sự kiện.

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
2. **Chốt** cập nhật khoản dự kiến, **giữ nguyên số dư thực tế**. Chỉ ghi sổ (thanh toán theo quy tắc 19; khoản thu, khoản chi phát sinh, sửa hoặc đảo giao dịch theo quy tắc 21) hoặc khai báo lại trong Thiết lập mới đổi số dư.
3. **Thiếu dự phòng hoặc thiếu chi phí** phải cảnh báo và được xác nhận. **Từ chối thì giữ nháp.** Đổi giá sau khi cảnh báo hiện thì phải xác nhận cảnh báo mới. Đủ dự phòng thì chốt ngay.
4. **Tải lại** bỏ nháp và mở kế hoạch đã lưu nếu có. Nếu chỉ lưu được trong phiên (`persisted: false`, `source: 'session'`), **giao diện phải báo rõ**.
5. **"Thử khoản chi" tạo khoản mới.** Sửa khoản đã chốt thì cập nhật chính khoản đó, tránh tính hai lần. Chỉ đổi tên, giá giữ nguyên thì lưu ngay, không cảnh báo.
6. **Khoản quá hạn chưa trả (G7):**
   - Đã làm: **phần còn phải trả** của khoản quá hạn nằm trong tổng còn phải trả cho đến khi trả hết. Khoản `paid` hoặc `dismissed` không tính. Chi tiết ở [roadmap.md](roadmap.md).
   - Tổng quan hiện "Quá hạn, chưa trả tiền", hoặc "Quá hạn, đã trả … trên …" khi trả một phần.
7. **Trợ lý AI chạy cục bộ trong bản demo, không cần API LLM.** Mô hình nhận diện ý định và khởi chạy tác vụ. Lời giải thích là mẫu câu dùng số từ bộ tính JavaScript. Lưu kế hoạch hoặc ghi giao dịch cần xác nhận của người dùng. Trợ lý chưa có trong mã.
8. **FNN/MLP** là thử nghiệm riêng để dự báo tổng tiền ăn tuần tới. So với trung vị 4 tuần ghi nhận đầy đủ bằng MAE (VND/tuần), kiểm thử theo thứ tự thời gian, chỉ tích hợp nếu cải thiện ổn định. Tiền trọ, hóa đơn, ngày nhận lương lấy từ dữ liệu đã khai báo.
9. Tiền là **VND nguyên**, mỗi ô nhập từ 0 đến 1.000.000.000, hiển thị đủ chữ số. Ngày lấy từ hồ sơ, không đọc đồng hồ máy.
10. Hồ sơ demo là **hồ sơ riêng**, ngoài Minh và Lan; từ 22/12 đến 31/12/2026, tính cả hai đầu là 10 ngày.
11. **G5:** tiền đã dành cho mục tiêu nằm ngoài số dư, không trừ lần nữa. Khoản dành được lập sau khi nhận thu nhập nên không vào dự kiến kỳ này.
12. **Chốt lộ trình** chỉ lưu phương án dự kiến: không ghi giao dịch, không đổi số dư, không tăng số đã dành. Chốt lại giữ nguyên các lần ghi nhận tiền đã dành (mục 3.3).
13. **Dự phòng giữ lại (300.000 đ, so với số dư) và dự phòng mỗi tháng (1.000.000 đ, trừ vào thu nhập) là hai trường riêng.** Sửa quỹ dự phòng trong Thiết lập không đổi lộ trình.
14. **Thiếu tiền ở kỳ hiện tại không trừ vào lộ trình** ở Chặng 2. Khoản mua làm lùi mốc thuộc Chặng 3.
15. **Xóa khoản muốn mua phải xác nhận.** Hộp hỏi hiện tên và số tiền. Hủy hoặc Escape thì khoản còn nguyên và không lưu gì. Xác nhận mới xóa và lưu; số dư, dự phòng và lộ trình không đổi. Tiền trọ, tiền ăn không xóa được.
16. **Hoàn tác** có sau khi xóa thành công, trả đúng khoản cũ. Mất khi bắt đầu thử, sửa, lưu hoặc mở mục tiêu, tải bản mới, chuyển trang hay tải lại trang. Mở hộp xóa khoản khác rồi Hủy thì Hoàn tác vẫn còn.
17. **Tên khoản:** bỏ khoảng trắng hai đầu, tối đa 60 ký tự, được trùng. **Khoản mới** để trống thì dùng tên tự động (số nhỏ nhất chưa dùng) và chốt được. **Khoản đã chốt** để trống khi sửa thì báo lỗi, khóa Chốt.
18. **Gửi tiết kiệm** chỉ để xem, không lưu. Lãi suất là giả định người dùng nhập; khoản dành vào cuối tháng nên chưa sinh lãi trong tháng đó.
19. **Ghi nhận thanh toán** là ghi sổ số tiền người dùng đã trả, một phần hoặc trả hết; app không chuyển tiền.
    - Cho khoản mua thêm đã chốt và cho tiền trọ, tiền ăn của hồ sơ, khi còn phải trả. Thanh toán tiền trọ mang danh mục Nhà ở, tiền ăn mang danh mục Ăn uống (Chặng 3).
    - Phải xác nhận trong hộp. Hủy hoặc Escape giữ nguyên dữ liệu.
    - Mỗi lần trả: một giao dịch chi liên kết mã khoản, trừ số dư và trạng thái khoản nằm trong **một lần lưu**. Phần còn phải trả tính từ tổng giao dịch; về 0 thì khoản thành `paid`.
    - Cùng một lần xác nhận chỉ ghi một giao dịch. Hai lần trả riêng được cùng số tiền. Tab khác đã lưu thì trả `conflict`, không ghi.
    - Khoản có giao dịch không sửa, không xóa được. Phần đã trả không vào phần còn phải trả. Mức mỗi ngày giữ nguyên, vì số dư và dự kiến cùng giảm.
    - Không lưu được thì chỉ giữ trong phiên và báo rõ, như các thao tác khác.
20. **Số tiền một lần trả** là số nguyên dương, tối đa bằng phần còn phải trả và số dư trong app; không cho số dư âm.
21. **Sổ giao dịch chỉ ghi thêm (Chặng 3).** Khoản thu cộng số dư, khoản chi phát sinh có danh mục trừ số dư. **Đảo** ghi một dòng `reversal` trỏ tới giao dịch gốc; **sửa** là đảo rồi ghi bản thay thế (`replaces`) trong cùng một lần lưu. Giao dịch gốc giữ nguyên làm dấu vết; mọi tổng (phần đã trả, Thực đơn, Thử ngân sách 7 ngày) chỉ tính giao dịch còn hiệu lực.
    - Sửa và đảo luôn qua bước xem lại rồi xác nhận. Loại giao dịch và liên kết (khoản dự kiến, bữa) không đổi khi sửa. Số dư sau khi ghi không được âm.
    - Thanh toán khoản dự kiến: phần đã trả sau khi sửa không vượt giá khoản; trạng thái `paid`/`confirmed` tính lại. Khoản đã từng có giao dịch vẫn không sửa, không xóa được.
    - Giao dịch gắn với bữa: giữ danh mục Ăn uống và ngày trong kỳ thực đơn; đảo thì bữa về chưa thực hiện và phiên bản thực đơn tăng.
    - Dòng đảo và giao dịch đã đảo không sửa, không đảo lại được. Xác nhận lặp cùng lần sửa trả `already_recorded`; lần sửa của bản kế hoạch cũ trả `plan_changed`; tab khác đã lưu trả `conflict`.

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

**Trả một phần khoản quá hạn 400.000 đ** (hạn 21/12/2026, trước ngày hồ sơ một ngày):

| Ca | Số dư | Tổng còn phải trả | Khoản còn | Lịch sử | Tự động (A, B) | Người thật |
|---|---:|---:|---:|---|---|---|
| Ban đầu | 4.000.000 đ | 3.400.000 đ | 400.000 đ | Không có | Đạt | Chưa chạy |
| Trả 150.000, bấm đúp xác nhận | **3.850.000 đ** | **3.250.000 đ** | **250.000 đ** | Đúng một: 150.000 | Đạt | Chưa chạy |
| Tải lại; đóng hẳn rồi mở lại | 3.850.000 đ | 3.250.000 đ | 250.000 đ | Vẫn một, trả tiếp được | Đạt | Chưa chạy |
| Trả nốt 250.000 | **3.600.000 đ** | **3.000.000 đ** | 0 đ, "Đã thanh toán" | Đúng hai: 150.000 và 250.000 | Đạt | Chưa chạy |
| Nhập 0; nhập vượt phần còn lại; thiếu số dư | Không đổi | Không đổi | Không đổi | Báo lý do, không ghi | Đạt | Chưa chạy |
| Hủy, Escape | Không đổi | Không đổi | Không đổi | Không ghi | Đạt | Chưa chạy |
| Hai lần riêng cùng số tiền | Trừ hai lần | Giảm hai lần | Giảm hai lần | Hai giao dịch | Đạt | Chưa chạy |
| Mở bản v3 có khoản đã trả đủ | Như bản lưu | Như bản lưu | 0 đ | Giữ giao dịch cũ; lưu lại thành v4 | Đạt | Chưa chạy |

"Đạt" ở cột tự động của bảng trả đủ phía trên (kết quả ở `ad520d9`): test trong kho và luồng thanh toán 35/35 trên mỗi trình duyệt Edge và Chrome. Cột người thật chỉ đổi khi có kết quả do người dùng hoặc thành viên nhóm ghi nhận.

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

1. **Kiểm tra tay bước 18–20** ở bảng dưới, ghi kết quả thật. Kiểm tra tự động trên app thật đã đạt (mục 2); **người thật chưa làm.**
2. **Kiểm tra nâng cấp bằng bản lưu v2 do app cũ tạo:** đã đạt bằng kiểm tra tự động trên app thật, với `5198752` và `35c6f42` (mục 2).
3. **G7 và trả một phần:** đã làm, chưa commit. Cần người thật làm bước 18–24.
4. **Thứ tự mới theo đặc tả AI (kế hoạch được duyệt 02/12/2026):** (1) lõi thực đơn, đã làm; (2) sửa `close` đến muộn cho các hộp, đã làm; (3) màn Thực đơn và lưu; (4) trợ lý Naive Bayes mở bản nháp mua; (5) ghi khoản chi phát sinh có danh mục và ngày; (6) ghi bữa ăn bằng giao dịch, xếp lại theo số thật; (7) trợ lý cho thực đơn; (8) dự báo tiền ăn tuần; (9) dự báo chi tháng. Bước 1–4, 7 và khung của 8 dùng được dữ liệu mẫu; 5, 6, kết luận của 8 và bước 9 cần giao dịch thực tế. Sửa hoặc đảo giao dịch và góp tiết kiệm xếp sau bước 5.

**Bước kế tiếp: nối màn Thực đơn vào bộ lập kế hoạch hiện có** (`planMenu`, `swapMeal`, `replanMenu`, `recordMeal`, `applyMenuProposal`, `summarizeMenu` trong `src/core/menu.js`). Giao diện chỉ hiển thị và gửi thao tác; số tiền do bộ tính trả về. Cho nhập ngân sách, số ngày, số người, bữa, sở thích, món cần tránh; xem trước món trước và sau, chênh lệch và tổng mới rồi Áp dụng hoặc Bỏ. Hộp mới tạo bằng `dialogEl` (`src/ui/dom.js`) và gọi `dropClosedDrafts` trước thao tác mở. Hai ca phải giữ, theo [đặc tả](product-spec.md#trợ-lý-ai-tài-chính):

1. **3.000.000 đ cho 30 ngày:** tổng giá ước tính không vượt ngân sách; ngày 80.000 đ và ngày 120.000 đ đều được nếu tổng cả kỳ trong hạn mức; món cần tránh không xuất hiện.
2. **Đã chi 1.200.000 đ, còn 1.800.000 đ** (chưa có cam kết chi ăn uống khác): chỉ xếp lại các bữa chưa thực hiện trong phần còn lại; bữa đã ăn và lịch sử giao dịch giữ nguyên.

**Sự cố test giao diện:** lỗi `close` đến muộn đã sửa (mục 2). Nếu một lượt test vẫn sai, giữ toàn bộ đầu ra rồi đối chiếu với danh sách 8 test ở đó.

### Danh sách kiểm tra tay: Chặng 2, các phần thêm và thanh toán

**Chuẩn bị**

1. Kéo nhánh: `git fetch`, `git switch feature/spending-simulation`, `git pull`.
2. Làm theo [README.md](../README.md): `python -B tools/run_tests.py` (bản làm việc cần 750 đạt, 0 sai; `e261443` 699; `03a72e5` 666; `523b0c6` 580; bản trên remote 427; nếu có test giao diện sai, xem sự cố ở mục 2), rồi `python tools/serve.py`.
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
| 18 | Chốt khoản 400.000; bấm Ghi nhận thanh toán, Hủy; làm lại, Escape | Hộp hiện tên, đã trả 0, còn phải trả 400.000; số dư vẫn 4.000.000, Lịch sử trống | Kiểm tay: Chưa chạy | Kiểm tra tự động trên app thật: Đạt, số liệu ở mục 2 |
| 19 | Để nguyên 400.000 điền sẵn, bấm đúp Xác nhận thanh toán | Số dư 3.600.000, dự kiến giảm 400.000, Lịch sử một dòng | Kiểm tay: Chưa chạy | Kiểm tra tự động trên app thật: Đạt, số liệu ở mục 2 |
| 20 | Tải lại; đóng hẳn rồi mở lại; mở Lịch sử | Các số như bước 19, khoản ở nhóm Đã thanh toán, không có nút | Kiểm tay: Chưa chạy | Kiểm tra tự động trên app thật: Đạt, số liệu ở mục 2 |
| 21 | Xóa dữ liệu trang, chốt khoản 400.000. Muốn thử quá hạn: trong Console chạy lệnh ở dưới bảng rồi tải lại | Khoản ghi "Quá hạn, chưa trả tiền"; dự kiến 3.400.000 | Kiểm tay: Chưa chạy | |
| 22 | Nhập lần lượt 0, 400.001; Hủy. Mở lại, nhập 150.000, bấm đúp xác nhận; tải lại | Báo lý do, không ghi; rồi 3.850.000, 3.250.000, khoản còn 250.000, Lịch sử một dòng | Kiểm tay: Chưa chạy | |
| 23 | Mở lại hộp, để nguyên 250.000, xác nhận; mở Lịch sử | 3.600.000, 3.000.000, "Đã thanh toán", Lịch sử hai dòng | Kiểm tay: Chưa chạy | |
| 24 | Chốt khoản khác, trả hai lần riêng cùng số tiền | Hai dòng riêng ở Lịch sử; khoản không còn nút Sửa, Xóa | Kiểm tay: Chưa chạy | |

Lệnh cho bước 21 (chỉ dùng trên dữ liệu thử):

```js
k = 'fishstream:v1:demo-student:2026-12-22'; d = JSON.parse(localStorage[k]); d.plan.plannedItems[2].dueDate = '2026-12-21'; localStorage[k] = JSON.stringify(d)
```

| Ngày kiểm | Hệ điều hành | Trình duyệt, phiên bản | Commit | Người kiểm |
|---|---|---|---|---|
| | | | | |

**Điều kiện làm tiếp Chặng 3** (hạng mục đầu đã làm trước theo yêu cầu): bước 1–11 và 13–24 đạt, có thành viên khác chạy được theo README, nhóm đã xem bước 12 và các quyết định cần trước Chặng 3.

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

### Thứ tự triển khai bản nộp

Bảng công việc, phụ thuộc và nghiệm thu nằm ở [project-plan.md](project-plan.md).

1. **Hoàn thiện Chặng 3–5.** Chặng 3 (ghi thu, ghi chi có danh mục, sửa hoặc đảo giao dịch, chỉnh lần ghi tiết kiệm) đã triển khai và nghiệm thu tự động trên nhánh `feature/stage3-ledger-completion`, còn chờ kiểm tay và nhóm duyệt trước khi ghép. Chặng 4 đã kiểm Hoãn mua trên nhánh tích hợp cục bộ `integration/stage3-purchase-delay`, còn các kịch bản và giao diện khác. Chặng 5 hoàn tất thực đơn cá nhân và kiểm hồi quy luồng thử ngân sách, xếp lại bữa và chat.
2. **Tích hợp vào `main`.** Duyệt phạm vi thay đổi, ghép các nhánh đã nghiệm thu rồi chạy lại test và luồng demo trên cùng bản tích hợp. Dùng commit đã kiểm trên `main` làm nền cho Chặng 7.
3. **Chặng 7 · Tài khoản và đồng bộ.** Làm backend, cơ sở dữ liệu, đăng nhập, mời thành viên, kiểm tra quyền ở máy chủ và đồng bộ dữ liệu các luồng hiện có trên nhiều thiết bị. Kiểm cả truy cập ngoài phạm vi quyền và ghi đồng thời.
4. **Chặng 8 · Đóng gói bàn giao.** Chạy nghiệm thu bản demo, chốt hướng dẫn chạy và cập nhật tài liệu nộp, slide theo đúng phạm vi đã triển khai.

**Dự báo ML** vẫn là thử nghiệm song song khi có dữ liệu giao dịch phù hợp. So trung vị bốn tuần với FNN/MLP trên cùng mốc kiểm thử theo thời gian. Lịch sử mẫu theo đặc tả là dữ liệu giả và chỉ cho tối đa 8 mẫu.

### Phạm vi giao việc cho Claude

Dùng thứ tự trên cho các prompt triển khai và nghiệm thu ở các lượt sau. Ở mỗi lượt, nêu nhánh và commit nền đã xác minh, mục cần hoàn thành, ca kiểm thử và kết quả cần bàn giao. Sau khi hợp nhất Chặng 3–5, prompt Chặng 7 lấy commit đã kiểm trên `main` làm nền; prompt Chặng 8 lấy bản Chặng 7 đã nghiệm thu. Tham chiếu mục mở rộng bên dưới khi viết nội dung bài nộp hoặc kiểm phạm vi giao diện.

### Lộ trình mở rộng tương lai

**Phase 2 / Future Work — Chặng 6 · Kho và mua sắm nhóm** (FS-08–FS-10) gồm tồn kho, danh sách mua, phân công và chia chi phí. Giữ ở mức ý tưởng trong tài liệu nộp và bài thuyết trình. Nếu giao diện có mục lộ trình tương lai, chỉ nhắc bằng văn bản tại đó; không triển khai logic, nút bấm, mục điều hướng hay màn hình chờ. Ngưỡng “sắp cần mua” và phạm vi quỹ nhóm để lại cho Phase 2.

### Quyết định còn mở

| ☐ | Quyết định | Hiện trạng hoặc mặc định tạm | Cần trước |
|---|---|---|---|
| ☐ | Màn So sánh hiện những giá nào | Đã làm: kế hoạch đang dùng và các giá đã bấm "So sánh phương án" trong lần thử đó | Nhóm xác nhận |
| ☐ | Có cho nhập tên khoản muốn mua không (ảnh 05 không có ô này) | Đã làm theo yêu cầu: có ô tên, khoản mới để trống thì tự đặt | Nhóm xác nhận |
| ☐ | Có cho thử giá tiền trọ, tiền ăn không | Đã làm: không có nút sửa và xóa ở hai khoản này | Nhóm xác nhận |
| ☐ | Ngày nhận thu nhập: docs chưa có nên "Tháng 1" là kỳ thu nhập đầu tiên sau khi chốt, không gắn ngày lịch | Giữ kỳ tương đối | Chặng 3 |
| ☐ | Có cho sửa thu nhập, chi thiết yếu, khoản tùy chọn và mức giảm không. Nếu có, cần quy tắc chia phần giảm khi hạn khác 8 tháng | Chỉ dùng ba phương án của ví dụ mua xe | Chặng 3 |
| ☐ | Ví dụ mua xe (thu nhập 12.000.000) nằm chung hồ sơ demo 4.000.000, lưu riêng trong `plan.goal` | Giữ chung; hai bộ số không cộng vào nhau | Trước khi demo |
| ☐ | Khoản giá 0 đ: không có nút thanh toán vì số tiền phải dương | Đã làm; bản v3 có khoản 0 đ đã trả vẫn đọc được | Nhóm xác nhận |
| ☐ | Nhãn Lịch sử của lần trả nốt | Đang ghi "Trả một phần" vì số tiền nhỏ hơn giá khoản | Nhóm xác nhận |
| ☐ | Ghi nhận thanh toán cho tiền trọ, tiền ăn; hoàn tác lần ghi nhầm | Đã làm ở Chặng 3: trả được tiền trọ, tiền ăn; ghi nhầm thì sửa hoặc đảo ở Lịch sử | Nhóm xác nhận |
| ☐ | Điều chỉnh số dư trong Thiết lập khi đã có sổ giao dịch: ghi đè hay tạo bút toán điều chỉnh | Đang ghi đè, không tạo giao dịch | Khi mở rộng sổ giao dịch |
| ☐ | G6: trả vượt dự kiến | Hiện chặn số tiền vượt phần còn phải trả, theo yêu cầu trả một phần. Giả định cũ (cho vượt, số dư giảm đủ) chưa làm | Nhóm xác nhận |
| ☐ | G8: "tiền ăn" để dự báo gồm những gì | Ăn cơ bản và ăn ngoài | ML |
| ☐ | Ngưỡng "giảm sai số ổn định" của FNN | MAE giảm ≥ 10%, thắng ≥ 4/5 đoạn thời gian, giữ với 5 seed; chốt trước khi xem kết quả | ML |
| ☐ | Ngưỡng vàng của thử ngân sách 7 ngày (ảnh 06 tô vàng dù đúng nhịp) | Xanh nếu không vượt nhịp, vàng nếu vượt nhịp, đỏ nếu vượt hạn mức | Chặng 5 |
| ☐ | Hạn nộp chính thức | Chưa có. Nếu gấp, cắt từ Chặng 4 và giữ Chặng 1–3 | Sớm nhất có thể |
