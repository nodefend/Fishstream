# Giao diện và sơ đồ Fishstream

Các hình dưới đây là bản phác thảo trích từ đặc tả Fishstream. Đọc cùng `docs/product-spec.md`.

## Luồng tổng thể

Từ thiết lập đến chạy thử, chốt kế hoạch và ghi nhận thực tế.

![Luồng tổng thể](./01-luong-tong-the.png)

## Luồng mô phỏng và mục tiêu

Hai lối vào là thử một khoản chi và lập lộ trình theo mục tiêu.

![Luồng mô phỏng và mục tiêu](./02-luong-mo-phong.png)

## Sơ đồ điều hướng

Quan hệ giữa Tổng quan, Mô phỏng, Mục tiêu, Lịch sử, Công cụ và Thiết lập.

![Sơ đồ điều hướng](./03-so-do-dieu-huong.png)

## Tổng quan trên máy tính

Ngân sách tháng, các khoản sắp chi và mức chi thêm mỗi ngày.

![Tổng quan trên máy tính](./04-tong-quan-desktop.png)

## Thiết lập và thử giá trên điện thoại

Ba màn hình thiết lập, thử giá và so sánh phương án.

![Thiết lập và thử giá trên điện thoại](./05-thiet-lap-va-thu-gia.png)

## Lịch sử, thực đơn và ngân sách 7 ngày

Ba màn hình hỗ trợ sau khi thiết lập kế hoạch.

![Lịch sử, thực đơn và ngân sách 7 ngày](./06-lich-su-thuc-don-va-ngan-sach.png)

## Mục tiêu và lộ trình mua xe

Tạo mục tiêu, so sánh các mốc và chốt kế hoạch.

![Mục tiêu và lộ trình mua xe](./07-muc-tieu-va-lo-trinh.png)

## Phác thảo sinh hoạt nhóm dưới dạng chữ

Các bản phác thảo này có trong Phụ lục B của đặc tả.

### Tổng quan sinh hoạt

```text
┌──────────────────────────────────────────────┐
│ FISHSTREAM                         [Avatar]   │
│ Xin chào! Đây là tình hình ngân sách của bạn  │
├──────────────────────────────────────────────┤
│ NGÂN SÁCH THÁNG                               │
│ 5.000.000đ       Đã chi: 2.150.000đ           │
│ Còn lại: 2.850.000đ     [Thanh tiến độ]       │
├──────────────────────────────────────────────┤
│ KẾ HOẠCH HÔM NAY                              │
│ Sáng: ...       Trưa: ...       Tối: ...      │
│ Chi phí dự kiến: 95.000đ      [Xem thực đơn]  │
├──────────────────────────────────────────────┤
│ NHU YẾU PHẨM                                  │
│ Cần mua ngay: 2 món                           │
│ Sắp cần mua: 3 món                            │
│ [Mở danh sách mua sắm]                        │
├──────────────────────────────────────────────┤
│ GỢI Ý TỪ FISHSTREAM                           │
│ “Nên mua thêm gạo; chưa cần mua nước giặt...” │
├──────────────────────────────────────────────┤
│ Tổng quan | Thực đơn | Mua sắm | Kho | Nhóm  │
└──────────────────────────────────────────────┘
```

### Thực đơn

```text
┌──────────────────────────────────────────────┐
│ THỰC ĐƠN CỦA TÔI                 [Tuần này ▼] │
│ Ngân sách ăn uống: 3.000.000đ                │
│ Đã dùng: 1.050.000đ       Còn: 1.950.000đ     │
├──────────────────────────────────────────────┤
│ THỨ HAI                                      │
│ Sáng   [Tên món]                 20.000đ      │
│ Trưa   [Tên món]                 40.000đ      │
│ Tối    [Tên món]                 35.000đ      │
│ Tổng ngày                         95.000đ     │
│ [Đổi món] [Đã ăn] [Ghi chi phí thực tế]      │
├──────────────────────────────────────────────┤
│ THỨ BA ...                                   │
│                                              │
│ [Tạo lại thực đơn] [Xem nguyên liệu cần mua] │
└──────────────────────────────────────────────┘
```

### Mua sắm nhóm

```text
┌──────────────────────────────────────────────┐
│ MUA SẮM NHÓM                 [Nhóm: Nhà 4 ▼] │
│ Quỹ nhu yếu phẩm: 2.000.000đ                 │
│ Đã dùng: 850.000đ          Còn: 1.150.000đ    │
├──────────────────────────────────────────────┤
│ CẦN MUA NGAY                                 │
│ [ ] Gạo             5 kg       ~90.000đ       │
│ [ ] Giấy vệ sinh    1 lốc      ~55.000đ       │
│ [ ] Rau củ          Theo món   ~80.000đ       │
├──────────────────────────────────────────────┤
│ SẮP CẦN MUA                                  │
│ [ ] Nước rửa chén   1 chai     ~35.000đ       │
│ [ ] Nước giặt       Chưa cần mua hôm nay      │
├──────────────────────────────────────────────┤
│ Tổng ước tính: 225.000đ                      │
│ [Phân công người mua] [Xác nhận danh sách]    │
└──────────────────────────────────────────────┘
```

### Kho chung

```text
┌──────────────────────────────────────────────┐
│ KHO NHU YẾU PHẨM               [+ Thêm sản phẩm]│
├──────────────────────────────────────────────┤
│ Sản phẩm       Tồn kho    Dự kiến đủ dùng     │
│ Gạo            3 kg       9 ngày              │
│ Trứng          6 quả      3 ngày              │
│ Nước giặt      2 lít      20 ngày             │
│ Giấy vệ sinh   1 cuộn     2 ngày              │
├──────────────────────────────────────────────┤
│ [Nhập hàng] [Điều chỉnh tồn] [Lịch sử]        │
└──────────────────────────────────────────────┘
```

### Nhóm và chia chi phí

```text
┌──────────────────────────────────────────────┐
│ NHÓM SINH HOẠT: NHÀ 4                        │
│ Thành viên: 4             Quỹ tháng: 5.000k  │
├──────────────────────────────────────────────┤
│ Thành viên    Đã thanh toán    Phần cần góp   │
│ An            500.000đ         500.000đ       │
│ Bình          300.000đ         500.000đ       │
│ Chi           700.000đ         500.000đ       │
│ Dũng          500.000đ         500.000đ       │
├──────────────────────────────────────────────┤
│ [Mời thành viên] [Quy tắc chia] [Lịch sử]     │
└──────────────────────────────────────────────┘
```
