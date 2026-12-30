# AI Consumer Lending Platform

[Frontend Next.js](apps/web/README.md) có 22 màn hình dùng FastAPI và PostgreSQL với danh mục chung cho dữ liệu notebook và hồ sơ mới. Xem [kiến trúc](docs/lending/02.md), [kế hoạch triển khai](../lending-platform-plan.md) và [prototype đối chiếu](UIUX/Interactive/index.html).

| Đường dẫn | Trách nhiệm |
| --- | --- |
| [apps/web](apps/web) | Next.js và TypeScript. src/app chứa 22 route, src/features chia theo nghiệp vụ, src/components dùng chung. |
| [Danh mục màn hình](apps/web/src/config/screens.json) | Mã S01–S22, đường dẫn theo chương 3 và khung Web trong Figma. |
| [backend/app](backend/app) | FastAPI, cấu hình chung, worker và 8 module. Mỗi module có domain, application và infrastructure. |
| [packages/lending_engine](packages/lending_engine) | Đặc trưng, rủi ro, kỳ hạn, kịch bản, chính sách và căn cứ. |
| [contracts](contracts) | Schema đầu vào, đầu ra, sự kiện và client sinh từ OpenAPI. |
| [db](db) | PostgreSQL, Alembic, views và seeds. Migration 0001_lending tạo 30 bảng và 2 view theo ERD 11–13. |
| [infra](infra) | Compose cho PostgreSQL local, triển khai và tài liệu phục hồi. |
| [tests](tests) | Unit, contract, parity, integration, e2e. |
| data/ và artifacts/ | Dữ liệu replay, mô phỏng và gói model, chính sách lưu cục bộ. |

## Ranh giới dữ liệu

Giữ 7 ZIP results tại thư mục cha của platform. Trình nạp giải nén các bảng cần dùng vào thư mục tạm, ghi SHA-256 từng thành phần và đối chiếu theo SK_ID_CURR cùng tập dev/test. Dữ liệu được ghi trong một giao dịch. Nạp lại cùng bộ tệp không ghi trùng. Bộ khác cần database riêng. Không chạy notebook hoặc giải tuần tự model.

Dùng Python 3.11 trở lên. Sau khi cấu hình .env và nâng cấp schema như bên dưới, chạy trình nạp trước khi khởi động ứng dụng hoặc chạy kiểm thử nghiệp vụ. Chỉ chạy trên máy local. Đăng nhập bằng tài khoản riêng trong data/local-accounts.txt, phiên cookie kéo dài tám giờ. Không nhập thông tin cá nhân hoặc mở dịch vụ ra mạng công cộng.

Các URL hồ sơ dùng SK_ID_CURR. Gửi POST /api/v1/cases/{sk}/commands với If-Match là revision hiện tại và Idempotency-Key là UUID. GET /api/v1/cases/{sk} trả về allowed_actions. Lệnh ghi cùng lúc trạng thái, nhật ký và outbox. Chưa có dịch vụ phát sự kiện. Xem [OpenAPI](http://127.0.0.1:8000/docs) để tra cứu hợp đồng đang chạy.

## Kiểm tra cấu trúc từ thư mục `platform/`

~~~powershell
node --test tests/contract/routes.test.cjs
~~~

## Khởi chạy khi bắt đầu lập trình

Các lệnh dưới đây dùng PowerShell tại thư mục `platform/`. Cần Node.js, npm, Python 3.11+ và Docker Compose nếu chạy PostgreSQL.

~~~powershell
npm --prefix apps/web install
npm --prefix apps/web run dev
~~~

Trong terminal khác, chạy API. GET /api/v1/health kiểm tra tiến trình. GET /api/v1/ready kiểm tra kết nối PostgreSQL và phiên bản migration.

~~~powershell
py -3 -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
./.venv/Scripts/python.exe -m uvicorn backend.app.main:app --reload
~~~

Nếu chưa có .env, sao chép .env.example thành .env và đặt POSTGRES_PASSWORD riêng cho máy local trước lần khởi tạo đầu tiên. Giữ lại mật khẩu cho volume hiện có. Compose, API và Alembic dùng chung cấu hình này. PostgreSQL mặc định chạy trên 127.0.0.1:5433, database lending_dev. Migration dùng SQL thủ công, chưa có ánh xạ ORM đầy đủ. Tránh autogenerate khi metadata còn trống.

~~~powershell
docker compose --env-file .env -f infra/compose.yaml up -d db
./.venv/Scripts/alembic.exe -c db/alembic.ini upgrade head
./.venv/Scripts/python.exe -m backend.import_replay
./.venv/Scripts/python.exe -m backend.accounts
./.venv/Scripts/python.exe -m backend.export_model
./.venv/Scripts/python.exe -m backend.import_history --raw ../home-credit-default-risk.zip
./.venv/Scripts/python.exe -m backend.import_applications --raw ../home-credit-default-risk.zip
./.venv/Scripts/python.exe -m backend.check_inference
./.venv/Scripts/python.exe -m unittest discover -s tests/integration -v
~~~

## Tự điền từ application_train.csv

Lập chỉ mục sau khi xuất mô hình và dựng lịch sử. Có thể truyền ZIP, thư mục CSV hoặc file application_train.csv vào --raw. Tệp data/applications.duckdb chỉ lưu tại máy. Quá trình nhập kiểm tra 126 biến của 278.232 hồ sơ Cash Loans với NB01. TARGET không được lưu trong chỉ mục hoặc đưa vào mô hình.

Chọn Nhân viên tín dụng → Khách hàng → Tạo hồ sơ vay. Tìm SK_ID_CURR bằng tiền tố, chọn một mã hoặc nhập đủ 6 chữ số. GET /api/v1/applications/catalog?q=10099 trả về tối đa 12 mã. GET /api/v1/applications/catalog/100992 ghép 126 biến hồ sơ và 72 biến lịch sử, rồi chạy dự báo mới. Các trường thiếu vẫn để trống. Khi thiếu số tiền cần thiết, bổ sung trước khi dự báo. Chỉ nút lưu mới ghi vào PostgreSQL. Mã hồ sơ mới cần duy nhất.

Model cuối được áp dụng cho cả Dev và Test. Kết quả Dev có thể khác bản replay dùng dự báo ngoài fold. Đối chiếu E8 trên Test bằng backend.check_inference. Hệ thống dùng tài khoản thử nghiệm, chỉ phục vụ nghiên cứu tại máy cục bộ.

## Luồng thẩm định mô phỏng

Cập nhật PostgreSQL từ thư mục platform bằng `./.venv/Scripts/python.exe -m alembic -c db/alembic.ini upgrade head` trước khi chạy API. Phiên bản 0004 cấp mã luồng cho cả hồ sơ AI đã lưu trước đây.

1. Nhân viên tín dụng mở hồ sơ có sẵn hoặc chọn **Tạo hồ sơ vay**, nhập mã ẩn danh và **Lưu và dự báo**. Chọn phương án rồi **Gửi thẩm định**.
2. Đăng nhập bằng tài khoản quản lý, tìm mã hồ sơ trong hàng đợi và chọn **Nhận duyệt**. Quản lý có thể duyệt, trả về để bổ sung hoặc từ chối.
3. Nhân viên tín dụng mở hồ sơ đã duyệt, tư vấn và ghi nhận trình bày. Lưu phản hồi đồng ý, từ chối hoặc cân nhắc thêm. Có thể cập nhật phản hồi sau khi khách hàng cân nhắc.

Giao diện dùng quy ước mô phỏng 1 HC_UNIT = 1.000 VND. Nhập và duyệt bằng VND. API, PostgreSQL, JSON NB01 và mô hình giữ thang đo gốc. Các khoản tiền hiển thị làm tròn đến đồng. Khoản trả khi điều chỉnh vốn được ước tính theo tỷ lệ vốn. Phản hồi đồng ý chỉ ghi nhận trong mô phỏng, không giải ngân.
