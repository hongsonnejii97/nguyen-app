# Nguyen Data Studio (`nguyen-app`)

Ứng dụng web xử lý dữ liệu sản xuất và tài liệu cục bộ 100% ngay trên trình duyệt (React + TypeScript + Vite + Tailwind CSS).

## Các module chức năng

### Module 01 — Xử lý trùng Máy công cụ (`src/modules/machine-dedup`)
- Tải lên file Excel (`.xlsx`, `.xls`, `.csv`) báo cáo lỗi sản xuất.
- Tự động nhận diện dòng tiêu đề (kể cả báo cáo ERP có dòng tiêu đề ở dòng 3) và 2 cột **Máy công cụ** & **Máy công cụ phát sinh lỗi**.
- Xóa trắng dữ liệu ở cột **Máy công cụ** nếu trùng với cột **Máy công cụ phát sinh lỗi**, giữ nguyên các dòng khác máy, dòng tiêu đề báo cáo phía trên và dòng tổng cộng cuối bảng.
- Xuất file `.xlsx` giữ nguyên 100% định dạng, đường viền, độ rộng cột và ô gộp của file gốc.

### Module 02 — Scan tài liệu sang PDF (`src/modules/document-scanner`)
- Tải 1 hoặc nhiều ảnh chụp tài liệu (`.jpg`, `.png`, `.webp`, `.bmp`), chụp bằng camera hoặc dán nhanh `Ctrl + V`.
- Tự động nhận diện 4 góc & kéo phẳng phối cảnh (Homography 3×3), kèm công cụ chỉnh 4 góc có kính lúp phóng đại 2.5×.
- Khử bóng đổ cục bộ, làm trắng nền giấy, 5 chế độ lọc (**Siêu nét có màu / Magic Color**, **Đen trắng siêu nét / Sauvola B&W**, **Xám sắc nét**, **Làm sáng tự nhiên**, **Ảnh gốc**) và thanh so sánh Trước / Sau.
- Xuất file PDF nhiều trang chuẩn A4 / Letter / Tự khớp tỷ lệ ảnh ở độ phân giải 150 / 200 / 300 DPI.

## Cài đặt & Chạy ứng dụng

```bash
npm install
npm run dev
```

## Kiểm thử & Đóng gói

```bash
npm run lint
npm test
npm run build
```
