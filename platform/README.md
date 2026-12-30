# AI Consumer Lending Platform

[Frontend Next.js](apps/web/README.md) có 22 màn hình dùng FastAPI và PostgreSQL trong hai chế độ REPLAY và INFERENCE. Xem [kiến trúc](docs/lending/02.md), [kế hoạch triển khai](../lending-platform-plan.md) và [prototype đối chiếu](UIUX/Interactive/index.html).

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

Dùng Python 3.11 trở lên. Sau khi cấu hình .env và nâng cấp schema như bên dưới, chạy trình nạp trước khi khởi động ứng dụng hoặc chạy kiểm thử nghiệp vụ. Chỉ chạy trên máy local. Người dùng có thể tự chọn vai trò, phiên cookie kéo dài tám giờ. Không nhập thông tin cá nhân hoặc mở dịch vụ ra mạng công cộng.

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
./.venv/Scripts/python.exe -m backend.export_model
./.venv/Scripts/python.exe -m backend.import_history --raw ../home-credit-default-risk.zip
./.venv/Scripts/python.exe -m backend.check_inference
./.venv/Scripts/python.exe -m unittest discover -s tests/integration -v
~~~
