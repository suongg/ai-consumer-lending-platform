# Bản thử nghiệm cloud

Next.js chạy trên Vercel. FastAPI, PostgreSQL 16 và mô hình chạy ở Singapore trên Render. Chỉ dùng cho nghiên cứu với dữ liệu Home Credit ẩn danh. Đây là bản sao riêng, không đồng bộ ngược với database trên máy.

## Truy cập

- Đăng nhập tại https://lending-hc-web.vercel.app/login hoặc thêm /nhan-vien, /quan-ly, /lanh-dao, /quan-tri. Chỉ cấp thông tin riêng cho từng tài khoản. Không chia sẻ cả tệp data/cloud-accounts.txt.
- OFFICER nhập hồ sơ, gửi thẩm định và tư vấn. MANAGER nhận và duyệt hồ sơ. EXECUTIVE xem báo cáo. ADMIN xem cấu hình hệ thống.
- Máy chủ xác thực mật khẩu và lấy quyền theo tài khoản. Cookie hết hạn sau 8 giờ. Khởi tạo tài khoản cục bộ bằng python -m backend.accounts sau khi nhập dữ liệu. Tệp data/local-accounts.txt chỉ dành cho máy phát triển.
- Các giao dịch mới lưu trên Render. Dữ liệu Bureau và Installments trên màn khoản vay mô tả lịch sử tại thời điểm lập hồ sơ. Giao dịch sau giải ngân và tiền thực thu chưa được kết nối. Phần ví dụ sử dụng số liệu mô phỏng riêng.

## Vận hành

Render Free có thể ngủ khi không dùng. Nếu lần đăng nhập đầu tiên bị timeout, chờ dịch vụ khởi động rồi thử lại. Kiểm tra /api/v1/ready từ tên miền Vercel trước khi chạy kiểm thử. Gói PostgreSQL hiện tại hết hạn 29/01/2027. Bản sao ở data/cloud-backup.dump chỉ chứa dữ liệu ban đầu. Tạo bản sao mới bằng pg_dump trước khi hết hạn nếu cần giữ giao dịch mới. Không ghi thông tin đăng nhập, dữ liệu, bản dump hoặc tệp môi trường vào Git.

- Web service dùng Dockerfile trong platform, root directory platform. Render đọc tệp bí mật lending.env tại /etc/secrets. Tắt auto-deploy. Cấu hình kiểm tra sức khỏe /api/v1/ready.
- Để dựng lại trên database trống, khôi phục bản sao PostgreSQL bằng pg_restore 16 trong một giao dịch, không chuyển ownership, ACL hoặc phiên cũ. Đặt CLOUD_DATABASE_URL trong môi trường riêng và chạy python -m backend.cloud_seed từ platform để nạp hai chỉ mục và ba tệp mô hình. Chỉ chạy một lần trên database mới. Thu hồi quyền kết nối từ bên ngoài ngay sau khi xong.
- Đặt CLOUD_INTERNAL_URL trong môi trường riêng và chạy python -m backend.cloud_keys để tạo data/lending.env cho Render. Trước khi khởi động lần đầu, chạy backend.accounts.provision(conn, "data/cloud-accounts.txt") với kết nối psycopg quản trị được xác minh TLS trong một giao dịch. Bảo vệ tệp mật khẩu bên ngoài Git.
- Vercel dùng thư mục apps/web, loại trừ public/demo. Đặt LENDING_API_ORIGIN bằng URL HTTPS của Render ở cả build và runtime, không thêm dấu gạch cuối. Không đặt mã vai trò trong biến frontend.
- Kiểm thử bằng node cloud-check.cjs trong apps/web khi LENDING_WEB_URL là tên miền production của chính dự án và máy có tệp tài khoản. Kiểm tra đúng domain trước khi chạy. Script không tạo hồ sơ mới.
- Nếu phiên bản mới lỗi, dùng bản deploy trước của cùng dự án trên Vercel và Render, giữ database. Không nạp lại bản sao lên database đã sử dụng.

## Quản lý tài khoản và đăng nhập Google

Đăng nhập bằng tài khoản quản trị tại /login/quan-tri rồi mở /admin/access. Mỗi người dùng cần tài khoản riêng. Tạo tài khoản với mật khẩu tối thiểu 12 ký tự và gán vai trò. Có thể thêm email Gmail hoặc Google Workspace đã xác minh khi tạo hoặc khi cập nhật quyền. Hãy kiểm tra địa chỉ email với người nhận trước khi cấp quyền.

1. Trong [Google Cloud](https://console.cloud.google.com/auth/clients), hoàn tất cấu hình ứng dụng và tạo OAuth Client loại Web application. Thêm https://lending-hc-web.vercel.app vào Authorized JavaScript origins. Khi thử trên máy, dùng đúng origin và cổng đang chạy. Nếu ứng dụng ở chế độ thử nghiệm, thêm tài khoản thử theo cấu hình của Google.
2. Chọn **Cấu hình Google**, dán Client ID công khai rồi lưu. Không nhập Client Secret. Tải lại trang đăng nhập. Google chỉ xuất hiện khi có Client ID.
3. Thử tài khoản đã gán email và kiểm tra một tài khoản chưa cấp quyền bị từ chối. Lần đăng nhập thành công đầu tiên gắn định danh Google với tài khoản. Thay đổi email sẽ xóa liên kết cũ. Xóa Client ID để tắt đăng nhập Google cho các phiên mới.

Thay đổi quyền, email hoặc khóa tài khoản sẽ thu hồi phiên của người đó. Tác vụ đang nhận duyệt trở lại hàng đợi khi quản lý bị khóa hoặc chuyển vai trò. Admin có thể sửa email của mình và phải đăng nhập lại sau đó. Không thể tự khóa hoặc tự hạ quyền. Thay đổi được ghi tại access_history. Backend cloud khởi tạo bảng và cột khi khởi động. Máy local cần chạy lại python -m backend.accounts với tệp tài khoản ban đầu.
