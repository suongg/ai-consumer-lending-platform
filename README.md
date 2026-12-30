# AI Consumer Lending Platform

Ứng dụng nghiên cứu tín dụng tiêu dùng. Xem [hướng dẫn cài đặt](platform/README.md), [mã nguồn giao diện](platform/apps/web), [API](platform/backend) và [notebook đã bỏ output](platform/notebooks).

## Chạy mô hình cục bộ

Cần [home-credit-default-risk.zip](https://www.kaggle.com/competitions/home-credit-default-risk/data) và bảy ZIP kết quả gốc tại thư mục gốc của repo. Git không lưu ZIP, model, dữ liệu khách hàng hoặc .env. Dùng Python 3.11 trở lên, PostgreSQL và Node.js. Sau khi cấu hình database và cài dependencies theo hướng dẫn, chạy tại platform trong PowerShell.

~~~powershell
./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head
./.venv/Scripts/python.exe -m backend.import_replay
./.venv/Scripts/python.exe -m backend.export_model
./.venv/Scripts/python.exe -m backend.import_history --raw ../home-credit-default-risk.zip
./.venv/Scripts/python.exe -m backend.import_applications --raw ../home-credit-default-risk.zip
./.venv/Scripts/python.exe -m backend.check_inference
./.venv/Scripts/python.exe -m unittest discover -s tests/integration -v
./.venv/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Mở terminal khác tại platform và chạy npm --prefix apps/web run dev. Chọn Nhân viên tín dụng → Khách hàng → Tạo hồ sơ vay. Dùng mã ẩn danh. Số tiền trên web dùng VND mô phỏng. POST /api/v1/applications trả về workflow_id để mở hồ sơ trong danh mục chung. POST cần Idempotency-Key UUID.

## Phạm vi nghiên cứu

- Trình xuất lấy văn bản LightGBM từ NB02, không chạy pickle, dùng Platt và kiểm tra 2.048 dòng Test đủ đặc trưng. Sau khi đổi bundle cần khởi động lại API.
- NB02B dùng final_catboost.cbm, từ điển 36 kỳ hạn và thống kê hỗ trợ dựng lại từ historical_dev_oof_audit. Trung vị và các phân vị 5%, 95% lấy từ xác suất gốc. Lưới NB04 dùng cả phân phối kỳ hạn và các biến thể độ nhạy. Kỳ hạn chỉ là ước tính.
- Biểu mẫu cho phép nhập tay hoặc chọn một đối tượng JSON phẳng có các khóa theo features.parquet NB01. Bốn trường bắt buộc là AMT_CREDIT, AMT_ANNUITY, AMT_INCOME_TOTAL và AMT_GOODS_PRICE. Mã khách hàng nhập riêng. 7 trường cơ bản, 111 trường tùy chọn, 72 biến lịch sử tự tổng hợp và 8 biến được tính lại tạo thành 198 cột theo đúng thứ tự NB02. Các giá trị thiếu vẫn là missing. Không truyền biến lịch sử tính sẵn trong features. GET /api/v1/applications/schema trả về danh sách cột và các danh mục. POST nhận các trường cơ bản ở cấp ngoài và những cột bổ sung trong features.
- backend.export_model so sánh NB02B trên 55.647 dòng Test và NB02 trên 2.048 dòng Test. backend.check_inference kiểm tra riêng đường xử lý 198 cột qua schema với 2.048 hồ sơ và so khuyến nghị cùng kỳ hạn E8 cho 311 hồ sơ trên cùng phiên bản ZIP. Các phép thử này kiểm tra khả năng tái tạo notebook, không xác nhận độ chính xác trên hồ sơ ngoài tập dữ liệu.
- Kết quả không phải quyết định cho vay. Chỉ chạy trên localhost với dữ liệu nghiên cứu. Không có xác thực sản xuất. Không đăng thông tin khách hàng hoặc khóa truy cập lên GitHub.

## Nguồn lịch sử

Trong form chọn **Nguồn lịch sử** sau khi nhập thông tin khách hàng hoặc nạp JSON NB01. Mã hồ sơ mới khác với khóa lịch sử. Chỉ tra cứu mã của khách hàng tương ứng.

- Chọn tra cứu và nhập SK_ID_CURR để đọc 72 biến tổng hợp từ sáu CSV. Lệnh import_history chạy theo lô, dùng mốc thời gian âm của NB01 và kiểm tra với features.parquet trước khi thay chỉ mục cục bộ platform/data/history.duckdb. Dung sai tuyệt đối 1e-7 cộng 1e-6 lần độ lớn giá trị chuẩn. Khi chỉ có kết quả NB01, có thể dùng --snapshot thay --raw để lập chỉ mục từ bảng có sẵn. Form hiển thị nguồn thực tế.
- Với khách hàng chưa có trong bộ tra cứu, chọn JSON giao dịch gốc của một khách hàng. Dùng sáu mảng khóa previous_application, bureau, bureau_balance, installments_payments, POS_CASH_balance và credit_card_balance. Xem danh sách cột trong form hoặc GET /api/v1/applications/schema. Mốc 0 là ngày nộp hồ sơ. Dùng [] cho nguồn được xác nhận không có bản ghi và null cho giá trị thiếu. Dữ liệu giao dịch được tổng hợp trong bộ nhớ. Phiên bản hồ sơ lưu các biến đã tính.
- API nhận một trong ba trường history_id (số nguyên), history (đối tượng sáu mảng), no_history (true). Khi không biết lịch sử, bỏ cả ba để giữ thiếu 72 cột. Khi xác nhận chưa có khoản vay trước đó, no_history điền 0 theo quy tắc HAS, COUNT, NUNIQUE và SUM của NB01. Không dùng hồ sơ người khác để lấp giá trị thiếu.
- Chỉ dùng cục bộ với dữ liệu nghiên cứu. Repo công khai không bao gồm ZIP, chỉ mục, model hay thông tin xác thực.

## Tự điền từ application_train.csv

Lập chỉ mục sau khi xuất mô hình và dựng lịch sử. Có thể truyền ZIP, thư mục CSV hoặc file application_train.csv vào --raw. Tệp data/applications.duckdb chỉ lưu tại máy. Quá trình nhập kiểm tra 126 biến của 278.232 hồ sơ Cash Loans với NB01. TARGET không được lưu trong chỉ mục hoặc đưa vào mô hình.

Chọn Nhân viên tín dụng → Khách hàng → Tạo hồ sơ vay. Tìm SK_ID_CURR bằng tiền tố, chọn một mã hoặc nhập đủ 6 chữ số. GET /api/v1/applications/catalog?q=10099 trả về tối đa 12 mã. GET /api/v1/applications/catalog/100992 ghép 126 biến hồ sơ và 72 biến lịch sử, rồi chạy dự báo mới. Các trường thiếu vẫn để trống. Khi thiếu số tiền cần thiết, bổ sung trước khi dự báo. Chỉ nút lưu mới ghi vào PostgreSQL. Mã hồ sơ mới cần duy nhất.

Model cuối được áp dụng cho cả Dev và Test. Kết quả Dev có thể khác bản replay dùng dự báo ngoài fold. Đối chiếu E8 trên Test bằng backend.check_inference. Hệ thống dùng tài khoản thử nghiệm, chỉ phục vụ nghiên cứu tại máy cục bộ.

## Luồng thẩm định mô phỏng

Cập nhật PostgreSQL từ thư mục platform bằng `./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head` trước khi chạy API. Phiên bản 0004 cấp mã luồng cho cả hồ sơ AI đã lưu trước đây.

1. Nhân viên tín dụng mở hồ sơ có sẵn hoặc chọn **Tạo hồ sơ vay**, nhập mã ẩn danh và **Lưu và dự báo**. Chọn phương án rồi **Gửi thẩm định**.
2. Đổi vai trò sang quản lý, tìm mã hồ sơ trong hàng đợi và chọn **Nhận duyệt**. Quản lý có thể duyệt, trả về để bổ sung hoặc từ chối.
3. Nhân viên tín dụng mở hồ sơ đã duyệt, tư vấn và ghi nhận trình bày. Lưu phản hồi đồng ý, từ chối hoặc cân nhắc thêm. Có thể cập nhật phản hồi sau khi khách hàng cân nhắc.

Giao diện dùng quy ước mô phỏng 1 HC_UNIT = 1.000 VND. Nhập và duyệt bằng VND. API, PostgreSQL, JSON NB01 và mô hình giữ thang đo gốc. Các khoản tiền hiển thị làm tròn đến đồng. Khoản trả khi điều chỉnh vốn được ước tính theo tỷ lệ vốn. Phản hồi đồng ý chỉ ghi nhận trong mô phỏng, không giải ngân.
