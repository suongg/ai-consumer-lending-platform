# AI Consumer Lending Platform

Ứng dụng nghiên cứu tín dụng tiêu dùng. Xem [hướng dẫn cài đặt](platform/README.md), [mã nguồn giao diện](platform/apps/web), [API](platform/backend) và [notebook đã bỏ output](platform/notebooks).

## Chạy mô hình cục bộ

Cần bảy ZIP kết quả gốc tại thư mục gốc của repo. Git không lưu ZIP, model, dữ liệu khách hàng hoặc .env. Dùng Python 3.11 trở lên, PostgreSQL và Node.js. Sau khi cấu hình database và cài dependencies theo hướng dẫn, chạy tại platform trong PowerShell.

~~~powershell
./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head
./.venv/Scripts/python.exe -m backend.import_replay
./.venv/Scripts/python.exe -m backend.export_model
./.venv/Scripts/python.exe -m unittest discover -s tests/integration -v
./.venv/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Mở terminal khác tại platform và chạy npm --prefix apps/web run dev. Chọn Nhân viên tín dụng → Khách hàng → Hồ sơ mới · AI → Tạo hồ sơ mới. Dùng mã ẩn danh. Số tiền theo HC_UNIT. API GET và POST /api/v1/applications tách biệt khỏi báo cáo và quy trình duyệt replay. POST cần Idempotency-Key UUID.

## Phạm vi nghiên cứu

- Trình xuất lấy văn bản LightGBM từ NB02, không chạy pickle, dùng Platt và kiểm tra 2.048 dòng Test đủ đặc trưng. Sau khi đổi bundle cần khởi động lại API.
- Biểu mẫu dùng 9 đến 13 trong 198 đặc trưng. Ba điểm EXT_SOURCE là tùy chọn. LightGBM xử lý các trường thiếu bằng nhánh missing. Chưa đánh giá khả năng hiệu chỉnh hoặc độ chính xác khi thiếu các biến này.
- Thử nghiệm dùng số tháng người dùng cung cấp thay cho phân phối NB02B. Các kịch bản thay đổi kỳ hạn vì vậy trùng nhau. Thuật toán dùng 87 dòng primary từ NB04, hỗ trợ theo phân vị Dev, giá trị hiện tại, tổn thất và minimax regret. REVIEW khi thiếu hỗ trợ hoặc kỳ hạn và khoản trả không tương thích.
- Kết quả không phải quyết định cho vay. Chỉ chạy trên localhost với dữ liệu nghiên cứu. Không có xác thực sản xuất. Không đăng thông tin khách hàng hoặc khóa truy cập lên GitHub.
