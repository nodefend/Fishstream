# Cài Supabase cho Fishstream (Chặng 7)

Không cấu hình gì thì Fishstream chạy **chế độ khách / cục bộ**: dữ liệu lưu trong `localStorage` của trình duyệt như
trước, bộ test chạy offline. Làm các bước dưới đây để bật đăng nhập và đồng bộ cloud.

## 1. Tạo dự án và bật đăng nhập bằng email

1. Tạo dự án tại <https://supabase.com/dashboard>.
2. **Authentication → Sign In / Providers → Email**: bật **Enable Email provider**.
3. Cùng trang đó, **tắt "Confirm email"** để đăng ký xong là dùng được ngay (bản demo không gửi email xác nhận).

## 2. Tạo bảng `user_states`

Mở **SQL Editor**, dán toàn bộ [`supabase/schema.sql`](../supabase/schema.sql) rồi bấm **Run**. Tệp tạo bảng
`user_states (user_id, state_json, version, updated_at)`, bật Row Level Security và bốn policy để mỗi `auth.uid()`
chỉ đọc, ghi đúng dòng của mình. Chạy lại tệp này không làm mất dữ liệu.

## 3. Điền cấu hình cho app

Lấy **Project URL** và **anon public key** ở **Project Settings → API**.

```powershell
Copy-Item src/config/supabase-config.example.js src/config/supabase-config.js
```

Mở `src/config/supabase-config.js` và điền hai giá trị. Tệp này đã nằm trong `.gitignore`. Chỉ điền **anon key**;
không bao giờ đưa **service_role key** vào app.

Khi deploy lên Vercel, Netlify hoặc GitHub Pages, tạo tệp này ở bản build (hoặc chép tay lên máy chủ tĩnh) với cùng
hai giá trị. App là web tĩnh nên anon key luôn hiển thị trong trình duyệt; an toàn dữ liệu dựa trên RLS ở bước 2.

## 4. Nạp hai tài khoản dùng thử

```powershell
Copy-Item .env.example .env   # điền SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY
python -B tools/seed_supabase_demo.py
```

Script chỉ dùng thư viện chuẩn của Python. Nó tạo (hoặc đặt lại mật khẩu) hai tài khoản và nạp dữ liệu mẫu trong
[`supabase/demo-states.json`](../supabase/demo-states.json): số dư, mục tiêu tiết kiệm, giao dịch, thực đơn 7 ngày.

| Tài khoản | Mật khẩu | Dữ liệu mẫu |
|---|---|---|
| `demo.minh@fishstream.app` | `Demo@123456` | Hồ sơ Minh (mốc 01/12/2026). Số dư 7.755.000 đ; mục tiêu mua xe (giảm tổng), đã ghi 2.200.000 đ; thưởng dự án, xăng xe, đã trả tiền trọ; thực đơn 01–07/12 (trưa, tối) |
| `demo.lan@fishstream.app` | `Demo@123456` | Hồ sơ Lan (mốc 01/12/2026). Số dư 5.025.000 đ; mục tiêu mua xe (giảm ăn ngoài); học bổng, đi chợ, trả một phần tiền sinh hoạt; thực đơn 01–07/12 (sáng, trưa) |

Khi đăng nhập, app mở đúng hồ sơ ghi trong bản lưu cloud và ẩn nút **Đổi hồ sơ**; mỗi tài khoản giữ một bản lưu.
Đăng xuất thì quay về hồ sơ khách đang dùng trên trình duyệt (Minh, Lan hoặc Demo 4.000.000 đ).

Đây là tài khoản demo công khai, chỉ dùng cho dự án thử. Chạy lại script sẽ đưa dữ liệu hai tài khoản về bản mẫu và
tăng `version`, nên tab đang mở sẽ báo xung đột và cho tải lại.

## 5. Chạy thử

```powershell
python tools/serve.py
```

Mở <http://127.0.0.1:8000/>. Góc phải header có huy hiệu trạng thái và nút **Đăng nhập / Đăng ký**. Trong hộp đăng
nhập, bấm **Điền tài khoản Minh** hoặc **Điền tài khoản Lan** rồi **Đăng nhập**. Huy hiệu chuyển **Đang lưu...** khi
có thay đổi và **Đã đồng bộ cloud** khi xong. Mở hai tab cùng tài khoản rồi sửa ở cả hai: tab ghi sau thấy cảnh báo
xung đột và nút **Tải lại bản mới nhất từ cloud**.

## Cách đồng bộ hoạt động

- Đăng nhập (hoặc mở app khi còn phiên) thì tải `state_json` và `version` của tài khoản; chưa có dòng thì mở hồ sơ
  *Demo 4.000.000 đ*, lần lưu đầu tạo dòng `version = 1`.
- Mỗi lần lưu: `update ... where user_id = auth.uid() and version = <version đang giữ>` và đặt `version + 1`. Không
  dòng nào khớp nghĩa là nơi khác đã ghi trước: app **không ghi đè**, báo xung đột, ngừng đẩy cho tới khi người dùng
  tải lại bản mới nhất. Thay đổi chưa đồng bộ trong tab đó bị bỏ khi tải lại.
- Đăng xuất thì quay về dữ liệu chế độ khách của trình duyệt; dữ liệu cloud không bị chép sang.
- Chưa có mời thành viên hay chia chi phí nhóm (Chặng 6, Phase 2).
