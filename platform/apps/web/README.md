# Frontend tín dụng tiêu dùng

Next.js App Router, React và TypeScript. Các trang nằm trong [src/app](src/app). Mỗi trang dùng component theo nghiệp vụ từ [src/features](src/features). [Danh mục màn hình](src/config/screens.json) ánh xạ S01–S22 với route và khung Web trong Figma.

## Chạy tại platform/apps/web

~~~powershell
npm ci
npm run dev
~~~

Chạy API và nhập dữ liệu theo [hướng dẫn](../../README.md) trước. Next.js chuyển tiếp /api/v1 đến http://127.0.0.1:8000 theo mặc định. Có thể cấu hình LENDING_API_ORIGIN trước khi build.

## Kiểm tra

~~~powershell
npm run typecheck
npm run build
npm run test:e2e
~~~

Playwright dùng Chrome trên Windows và Chromium trên các hệ điều hành khác. Lệnh kiểm thử khởi động bản build trên 127.0.0.1 cổng 3210 hoặc dùng lại tiến trình đang chạy ở cổng đó. Khi thay đổi mã, khởi động lại tiến trình sau khi build để kiểm tra đúng phiên bản.

## Thử quy trình

1. Chọn Nhân viên tín dụng, tìm mã 100992. Chọn So sánh phương án để xem mức 90% và nhập lý do gửi thẩm định.
2. Chọn Đổi vai trò, vào Quản lý và mở Quyết định thẩm định. Nhận duyệt trước khi ghi quyết định. Hồ sơ REVIEW chưa có đề xuất cần yêu cầu bổ sung nếu muốn trình cấp vốn.
3. Chuyển lại Nhân viên tín dụng để ghi nhận trình bày và phản hồi. Màn hình này chỉ hỗ trợ phương án có số tiền đã duyệt trùng E8, có kỳ hạn và khoản trả. Dữ liệu lưu trong PostgreSQL sau khi tải lại.
4. Chọn Ban lãnh đạo để xem E1, E3, E7, E8, E9. Chọn Quản trị viên để kiểm tra phiên bản dữ liệu, quyền và tình trạng hệ thống.

Dữ liệu ẩn danh dùng đơn vị gốc HC_UNIT. Để dự báo, chọn Nhân viên tín dụng → Khách hàng → Tạo hồ sơ vay. Chưa có nguồn giao dịch Core, đăng nhập sản xuất hay thao tác kích hoạt mô hình. Báo cáo vận hành tính cả hồ sơ mới. Chỉ số mô hình và lợi nhuận lấy từ notebook tại thời điểm nhập.

## Luồng thẩm định mô phỏng

Cập nhật PostgreSQL từ thư mục platform bằng `./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head` trước khi chạy API. Phiên bản 0004 cấp mã luồng cho cả hồ sơ AI đã lưu trước đây.

1. Nhân viên tín dụng mở hồ sơ có sẵn hoặc chọn **Tạo hồ sơ vay**, nhập mã ẩn danh và **Lưu và dự báo**. Chọn phương án rồi **Gửi thẩm định**.
2. Đổi vai trò sang quản lý, tìm mã hồ sơ trong hàng đợi và chọn **Nhận duyệt**. Quản lý có thể duyệt, trả về để bổ sung hoặc từ chối.
3. Nhân viên tín dụng mở hồ sơ đã duyệt, tư vấn và ghi nhận trình bày. Lưu phản hồi đồng ý, từ chối hoặc cân nhắc thêm. Có thể cập nhật phản hồi sau khi khách hàng cân nhắc.

Giá trị dùng đơn vị HC_UNIT. Khoản trả khi điều chỉnh vốn được ước tính theo tỷ lệ vốn. Phản hồi đồng ý chỉ ghi nhận trong mô phỏng, không giải ngân.
