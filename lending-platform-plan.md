# AI Consumer Lending Platform · Kế hoạch xây web

[Mở cẩm nang và 15 sơ đồ](platform/docs/lending/index.html) · [Bản in PDF](platform/docs/lending/blueprint.pdf)

- [1. Bản đồ sản phẩm](platform/docs/lending/01.md)
- [2. Kiến trúc và triển khai](platform/docs/lending/02.md)
- [3. Vai trò và bản đồ màn hình](platform/docs/lending/03.md)
- [4. Luồng và trạng thái](platform/docs/lending/04.md)
- [5. Hợp đồng API và giao dịch](platform/docs/lending/05.md)
- [6. Tích hợp 7 notebook và giải thích AI](platform/docs/lending/06.md)
- [7. Mô hình dữ liệu và lớp nghiệp vụ](platform/docs/lending/07.md)
- [8. Lợi nhuận, rủi ro và hiệu quả AI](platform/docs/lending/08.md)
- [9. Lộ trình, kiểm thử và bàn giao](platform/docs/lending/09.md)

## Thứ tự triển khai

- [ ] Chốt quyền, thuật ngữ, mẫu kiểm tra và hợp đồng dữ liệu.
- [ ] Prototype S01–12, dựng nền API, DB, CI và kiểm quyền chéo đơn vị.
- [ ] Nạp replay, đối chiếu hồ sơ 100992 từ E8 và NB04.
- [ ] Dựng hàng đợi, quyết định, tư vấn, phản hồi, kiểm duyệt đồng thời.
- [ ] Đồng bộ Core giả lập, đối soát thanh toán và cảnh báo.
- [ ] Kiểm KPI quản lý với sổ mẫu, tách mô phỏng và thực tế.
- [ ] Chạy parity engine, chỉ bật inference khi đủ điều kiện.
- [ ] Kiểm thử toàn luồng, quyền, phục hồi và nghiệm thu theo chương 9.

Mỗi sơ đồ có SVG và mã PlantUML cùng tên trong platform/docs/lending/diagrams. Khi sửa, xuất lại SVG và cập nhật cẩm nang.