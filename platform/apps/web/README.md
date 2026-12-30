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

Giao diện hiển thị VND mô phỏng. Để dự báo, chọn Nhân viên tín dụng → Khách hàng → Tạo hồ sơ vay. Chưa có nguồn giao dịch Core, đăng nhập sản xuất hay thao tác kích hoạt mô hình. Báo cáo vận hành tính cả hồ sơ mới. Chỉ số mô hình và lợi nhuận lấy từ notebook tại thời điểm nhập.

## Luồng thẩm định mô phỏng

Cập nhật PostgreSQL từ thư mục platform bằng `./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head` trước khi chạy API. Phiên bản 0004 cấp mã luồng cho cả hồ sơ AI đã lưu trước đây.

1. Nhân viên tín dụng mở hồ sơ có sẵn hoặc chọn **Tạo hồ sơ vay**, nhập mã ẩn danh và **Lưu và dự báo**. Chọn phương án rồi **Gửi thẩm định**.
2. Đổi vai trò sang quản lý, tìm mã hồ sơ trong hàng đợi và chọn **Nhận duyệt**. Quản lý có thể duyệt, trả về để bổ sung hoặc từ chối.
3. Nhân viên tín dụng mở hồ sơ đã duyệt, tư vấn và ghi nhận trình bày. Lưu phản hồi đồng ý, từ chối hoặc cân nhắc thêm. Có thể cập nhật phản hồi sau khi khách hàng cân nhắc.

Giao diện dùng quy ước mô phỏng 1 HC_UNIT = 1.000 VND. Nhập và duyệt bằng VND. API, PostgreSQL, JSON NB01 và mô hình giữ thang đo gốc. Các khoản tiền hiển thị làm tròn đến đồng. Khoản trả khi điều chỉnh vốn được ước tính theo tỷ lệ vốn. Phản hồi đồng ý chỉ ghi nhận trong mô phỏng, không giải ngân.

## Đối chiếu giao diện

Từ platform/apps/web, chạy `npm run build` và `npm run start -- --port 3210`. Mở /login để dùng API hoặc /demo/index.html để duyệt các màn hình mẫu. Bản mẫu dùng nguồn trong [UIUX/Interactive](../../UIUX/Interactive/README.md) và giữ trạng thái trong tab. Nút **Bản mẫu** trên thanh điều hướng mở đúng màn tương ứng.

| Màn | Nội dung đối chiếu | Khác biệt của bản kết nối API |
|---|---|---|
| S01 | Đăng nhập, hiện mật khẩu, vai trò | Tài khoản minh họa chỉ đọc |
| S02 | Việc hôm nay, lịch tư vấn | Trạng thái thực tế |
| S03 | Danh sách, tìm kiếm, đặt lại | Mã ẩn danh và nguồn hồ sơ |
| S04 | Thông tin và hoạt động | Lịch sử theo hồ sơ thực có |
| S05 | Bảng hồ sơ, bộ lọc, trạng thái | Phân trang theo API |
| S06 | Thông tin khoản vay, kiểm tra đầu vào | Tạo mới tại /cases/new, bổ sung theo quyền |
| S07 | Mức cấp, mức đề xuất, căn cứ | Số tiền tính từ kết quả mô hình |
| S08 | Hàng đợi, hạn xử lý, ba thẻ thống kê | Trạng thái và số lượng từ PostgreSQL |
| S09 | So sánh và đề xuất | Chuyển mức từ S07 |
| S10 | Căn cứ và quyết định | Cần nhận duyệt trước khi phê duyệt |
| S11 | So sánh, phản hồi | Chỉ nhận phản hồi sau khi trình bày |
| S12 | Dòng thời gian, phiên bản | Dữ liệu đã lưu |
| S13 | Danh mục vay, lọc và mở chi tiết | Dùng mẫu khi Core trống |
| S14 | Lịch thanh toán và tiến độ | Lịch mẫu tại /loans/2068 |
| S15 | Cảnh báo và tra cứu | Dùng mẫu khi Core trống |
| S16 | Tổng quan, hàng đợi và chỉ số | Quản lý thấy hàng đợi, lãnh đạo xem tổng hợp |
| S17 | Lợi nhuận ngày, lũy kế, đối soát | Ước tính NB06, có mục minh họa riêng |
| S18 | Độ phủ, cơ cấu và rủi ro | Chỉ số NB06 được ưu tiên |
| S19 | Nhóm giải ngân, ngưỡng trễ | Chọn dòng để đổi nhóm |
| S20 | Tài khoản, lọc và yêu cầu | Yêu cầu mẫu không đổi quyền hệ thống |
| S21 | Phiên bản, điều kiện phát hành | Không kích hoạt mô hình thật |
| S22 | Dịch vụ, chi tiết sự cố | Thông tin mô phỏng và trạng thái API tách riêng |

Chạy `npm run test:e2e` với API và PostgreSQL cục bộ. Chạy `npm run test:demo` để kiểm tra 22 màn mẫu ở 360, 768 và 1440 px. Các ảnh kiểm thử được lưu ngoài Git. Để chia sẻ bản trình diễn tĩnh, chỉ triển khai thư mục public/demo sau build. Bản này không có API, mô hình hoặc dữ liệu khách hàng cục bộ.

## Danh mục Home Credit trên thiết bị

Từ platform, chạy `./.venv/Scripts/python.exe -m backend.export_portfolio` sau khi nạp replay_record và lập chỉ mục applications.duckdb. Công cụ đối chiếu thứ tự, mã, vốn và số dòng, rồi tạo hai đầu ra.

- `data/home-credit.json.gz` là tệp riêng chứa mã ẩn danh, các số tiền và kết quả dự báo đã lưu. Giữ tệp bên ngoài Git và thư mục public.
- `UIUX/Interactive/summary.js` chỉ chứa số lượng tổng hợp cho trang /portfolio.html trên Vercel.

Mở trang, chọn tệp riêng và tra cứu bằng SK_ID_CURR. Trình duyệt giải nén tại chỗ, không lưu hồ sơ vào bộ nhớ lâu dài. Tắt tab hoặc chọn Đóng dữ liệu để kết thúc. Tệp là ảnh chụp dữ liệu tại thời điểm xuất, không đồng bộ thay đổi nghiệp vụ. Chạy `node portfolio-check.cjs` từ apps/web với ứng dụng local ở cổng 3210 để thử chế độ ngoại tuyến. Đặt PORTFOLIO_URL để kiểm tra trang đã triển khai.
