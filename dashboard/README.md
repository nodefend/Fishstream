# Fishstream Dashboard

Dashboard React + TypeScript + Tailwind CSS dành cho nhánh `feature/user-dashboard-design`.
Chạy độc lập trong thư mục `dashboard/`, không sửa hay nhập các module nghiệp vụ ở
`src/core`, `src/app`, `src/storage` hoặc các nhánh tích hợp.

## Chạy ngay

Node.js 22.12 trở lên (đã kiểm tra bằng Node 24), npm:

```powershell
cd "C:\Users\tring\OneDrive\Documents\ChatGPT\momo\Fishstream\dashboard"
npm ci
npm run dev
```

Mở http://127.0.0.1:5174/. Dừng bằng Ctrl+C. Nếu Vite đã chạy cho dự án này,
dùng lại cửa sổ đó hoặc dừng nó trước khi chạy lần khác.

```sh
npm run build   # TypeScript + production build → dist/
npm run preview
npm test        # 17 kiểm thử model/state
```

Không cần API key, tài khoản, database hay tải tài nguyên ngoài để xem Dashboard.
Hình bữa ăn là SVG cục bộ, font dùng font hệ thống, biểu tượng dùng lucide-react.
Dependency được cố định bởi `package-lock.json`.

## Cấu trúc

```text
dashboard/
  src/
    main.tsx                     Điểm khởi tạo, truyền repository vào Dashboard
    Dashboard.tsx                Bố cục, điều phối các component và dialog
    types.ts                     Props/data contract, action và repository interface
    data/mockData.ts             Hồ sơ, catalog, giao dịch, bằng chứng và adapter mẫu
    state/useDashboard.ts        Nạp repository, state và dispatch
    model/dashboardModel.ts      Selectors, reducer, phép tính và mô phỏng thuần
    components/
      Header.tsx                 Chọn góc nhìn, hồ sơ, trạng thái đồng bộ
      SummaryCards.tsx           Ngân sách, tiết kiệm, bữa ăn hôm nay
      MealPlanner.tsx            Ngày xem, món ăn, sở thích, đổi món và nguyên liệu
      LedgerPanel.tsx            Giao dịch gần đây và khoản định kỳ
      QuickSimulations.tsx       Giảm chi, hoãn mua, trễ lương
      DashboardDialogs.tsx      Xem trước, xác nhận, onboarding và bằng chứng
      Primitives.tsx            Dialog, progress, icon, tiêu đề dùng chung
      MealArt.tsx               Hình minh họa SVG cục bộ
    styles.css                   Tailwind v4, theme và bố cục responsive
  tests/dashboardModel.spec.ts
  scripts/check-ui.mjs
```

Các component nhận props/callback rõ ràng, không ghi localStorage, không gọi API
và không truy cập store của ứng dụng hiện tại. Model không import mockData.
Các phép tính tiền nằm trong model; đơn vị số nguyên VND, định dạng đầy đủ dấu chấm và đ.

## Các thao tác có thể thử

- Chuyển Hôm nay / 7 ngày / Tuần; chọn ngày xem thực đơn. Tuần bắt đầu thứ Hai.
- Chọn Minh hoặc Lan, xem bốn câu làm quen. Câu trả lời làm quen chỉ sống trong dialog
  để trình diễn luồng; việc thay giọng diễn giải sẽ nối vào onboarding thật khi tích hợp.
- Xem cách tính ngân sách, áp dụng/hoàn tác gợi ý giảm hai lượt đồ uống trong bản thử.
- Xem tiến độ mục tiêu tiết kiệm.
- Xem, đổi món và tổng hợp nguyên liệu cho các bữa chưa ăn; bữa đã ăn được bảo vệ.
- Chọn nguyên liệu thích/cần tránh. Món thay thế và đề xuất mới tuân thủ nguyên liệu cần tránh.
- Xem trước đề xuất thực đơn mẫu rồi áp dụng. Không tự áp dụng; không có món phù hợp thì báo rõ.
- Xem lịch sử và bằng chứng khoản định kỳ, không trừ lại số dư.
- Ba điều khiển mô phỏng cập nhật ngay kết quả 7 ngày, ngày tiền lương về và phần thiếu nếu có.
- Huy hiệu đồng bộ mô phỏng trạng thái trong phiên; không gửi dữ liệu ra ngoài.

Các bản thử không sửa số dư, giao dịch thật hay số đã dành thực tế. Minh/Lan có state
riêng. Tải lại trang sẽ trở về mock data ban đầu. Ngày demo cố định 01/12/2026;
góc nhìn chỉ lọc thực đơn/lịch sử, còn hạn mức tổng quan là tháng 12 và mô phỏng luôn
ghi rõ kỳ 7 ngày tới. Các số dư mẫu đã phản ánh lịch sử nên lịch sử không bị trừ thêm.
Giá, định lượng, lịch thu nhập và giao dịch bổ sung là minh họa, không phải dữ liệu thực.

## Nối với dữ liệu thật sau khi merge

`DashboardRepository` định nghĩa một cổng đọc dữ liệu:

```tsx
import { Dashboard } from './Dashboard';
import type { DashboardRepository } from './types';

const repository: DashboardRepository = {
  async loadProfiles() {
    // Đọc API/store thật rồi ánh xạ sang Record<ProfileId, DashboardSnapshot>.
    // Snapshot chứa catalog, dữ liệu nguyên liệu và các số tiền VND nguyên.
    return loadAndMapExistingStore();
  },
};

// <Dashboard repository={repository} />
```

`loadAndMapExistingStore` trong ví dụ là chỗ cắm adapter của dự án, không phải hàm
đã triển khai trong prototype. Khi tích hợp hai chiều, thêm callback/service cho
những thao tác xác nhận; tiếp tục để bộ tính/sổ cái thật quản lý số dư và tính nguyên tử.
Các selectors/mô phỏng mẫu trong `model/` cũng có thể được thay bằng adapter đọc kết
quả engine thật mà không thay markup của các component.

| Khu vực | Điểm nối dự kiến |
|---|---|
| Hồ sơ/onboarding | `demo-profiles-onboarding` |
| Trạng thái đồng bộ | `stage7-supabase-auth-sync` |
| Ngân sách/gợi ý | `budget-balance-suggestions` |
| Mục tiêu | `savings-progress` |
| Thực đơn/đề xuất | `ai-meal-replan`, `trial7-meal-replan` |
| Catalog/sở thích | `affordable-meal-catalog`, `meal-planner-preferences` |
| Đổi món/nguyên liệu | `swap-single-meal`, `meal-ingredient-quantities` |
| Lịch sử/khoản lặp | `stage3-ledger-completion`, `recurring-expense-evidence` |
| Mô phỏng | `expense-reduction-simulation`, `purchase-delay-simulation`, `salary-delay-simulation` |

Tên nút “Lập lại thực đơn (AI)” phục vụ thiết kế; dialog luôn ghi chưa kết nối AI.
Huy hiệu đồng bộ luôn có nhãn Mẫu. Prototype này chưa nhập module OpenAI/Supabase
và không tự merge các nhánh tính năng.

Nguồn số dư/catalog/khẩu phần được đối chiếu với
`feature/budget-balance-suggestions@2fe6434`: `demo-profiles.js`, `sample-dishes.js`,
`sample-portions.js`. Tham chiếu sản phẩm: `../docs/product-spec.md` và `../docs/design/`.

## Kiểm tra giao diện

Playwright là công cụ phát triển tùy chọn:

```powershell
npm install --no-save --package-lock=false playwright
npm run test:ui
```

Trên Windows mặc định dùng Chrome trong `C:\Program Files\Google\Chrome\Application\chrome.exe`.
Đặt `CHROME_PATH` để chọn Chrome/Chromium khác. Đặt `PLAYWRIGHT_MODULE` nếu dùng package
có sẵn ở một vị trí khác. Nếu đang chạy Vite, đặt `PREVIEW_URL` bằng URL preview rồi
chạy test để dùng lại máy chủ (Vite 8 chỉ cho một dev process của mỗi project).
Nếu không đặt, script tự mở Vite ở 5184 và đóng máy chủ đó khi xong.

Script kiểm tra desktop 1440px, mobile 390/360px, các nút, filter, modal, focus trap,
Escape, tách hồ sơ và các phép thử không trừ tiền. Ảnh/kết quả nằm ở `artifacts/`,
không đưa vào Git. `npm run build` kiểm tra kiểu dữ liệu trước khi build.
