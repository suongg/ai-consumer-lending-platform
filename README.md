# AI Consumer Lending Platform

Ứng dụng nghiên cứu tín dụng tiêu dùng. Xem [hướng dẫn cài đặt](platform/README.md), [mã nguồn giao diện](platform/apps/web), [API](platform/backend) và [notebook đã bỏ output](platform/notebooks).

## Chạy mô hình cục bộ

Cần bảy ZIP kết quả gốc tại thư mục gốc của repo. Git không lưu ZIP, model, dữ liệu khách hàng hoặc .env. Dùng Python 3.11 trở lên, PostgreSQL và Node.js. Sau khi cấu hình database và cài dependencies theo hướng dẫn, chạy tại platform trong PowerShell.

~~~powershell
./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head
./.venv/Scripts/python.exe -m backend.import_replay
./.venv/Scripts/python.exe -m backend.export_model
./.venv/Scripts/python.exe -m backend.check_inference
./.venv/Scripts/python.exe -m unittest discover -s tests/integration -v
./.venv/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Mở terminal khác tại platform và chạy npm --prefix apps/web run dev. Chọn Nhân viên tín dụng → Khách hàng → Hồ sơ mới · AI → Tạo hồ sơ mới. Dùng mã ẩn danh. Số tiền theo HC_UNIT. API GET và POST /api/v1/applications tách biệt khỏi báo cáo và quy trình duyệt replay. POST cần Idempotency-Key UUID.

## Phạm vi nghiên cứu

- Trình xuất lấy văn bản LightGBM từ NB02, không chạy pickle, dùng Platt và kiểm tra 2.048 dòng Test đủ đặc trưng. Sau khi đổi bundle cần khởi động lại API.
- NB02B dùng final_catboost.cbm, từ điển 36 kỳ hạn và thống kê hỗ trợ dựng lại từ historical_dev_oof_audit. Trung vị và các phân vị 5%, 95% lấy từ xác suất gốc. Lưới NB04 dùng cả phân phối kỳ hạn và các biến thể độ nhạy. Kỳ hạn chỉ là ước tính.
- Biểu mẫu cho phép nhập tay hoặc chọn một đối tượng JSON phẳng có các khóa theo features.parquet NB01. Bốn trường bắt buộc là AMT_CREDIT, AMT_ANNUITY, AMT_INCOME_TOTAL và AMT_GOODS_PRICE. Mã khách hàng nhập riêng. 7 trường cơ bản, 183 trường tùy chọn và 8 biến được tính lại tạo thành 198 cột theo đúng thứ tự NB02. Các giá trị thiếu vẫn là missing. Cần cung cấp 72 biến lịch sử đã tổng hợp nếu có, chưa có kết nối bảng giao dịch thô. GET /api/v1/applications/schema trả về danh sách cột và các danh mục. POST nhận các trường cơ bản ở cấp ngoài và những cột bổ sung trong features.
- backend.export_model so sánh NB02B trên 55.647 dòng Test và NB02 trên 2.048 dòng Test. backend.check_inference kiểm tra riêng đường xử lý 198 cột qua schema với 2.048 hồ sơ và so khuyến nghị cùng kỳ hạn E8 cho 311 hồ sơ trên cùng phiên bản ZIP. Các phép thử này kiểm tra khả năng tái tạo notebook, không xác nhận độ chính xác trên hồ sơ ngoài tập dữ liệu.
- Kết quả không phải quyết định cho vay. Chỉ chạy trên localhost với dữ liệu nghiên cứu. Không có xác thực sản xuất. Không đăng thông tin khách hàng hoặc khóa truy cập lên GitHub.
