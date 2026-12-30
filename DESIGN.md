---
name: AI Consumer Lending Platform
colors:
  primary: "#116AF8"
  aqua: "#20BCED"
  highlight: "#A0E9FF"
  ice: "#CDF5FD"
  canvas: "#F1F6FF"
  surface: "#FFFFFF"
  ink: "#020D33"
  secondary-text: "#40577B"
typography:
  title: { fontFamily: DM Sans, fontSize: 36px, fontWeight: 500, lineHeight: 1.2 }
  metric: { fontFamily: DM Sans, fontSize: 32px, fontWeight: 500, lineHeight: 1.2 }
  body: { fontFamily: DM Sans, fontSize: 16px, fontWeight: 400, lineHeight: 1.5 }
  label: { fontFamily: DM Sans, fontSize: 14px, fontWeight: 500, lineHeight: 1.4 }
rounded: { control: 8px, card: 16px, pill: 999px }
spacing: { xs: 4px, sm: 8px, md: 16px, lg: 24px, xl: 32px }
components:
  data-card: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", rounded: "{rounded.card}", padding: 16px }
---

# Định hướng giao diện web khuyến nghị khoản vay

## Overview

[Ảnh tham chiếu do chủ dự án chọn](platform/docs/design/dashboard-reference.jpg). Ảnh định hướng chất liệu và bố cục. Chức năng, câu chữ và dữ liệu lấy từ đặc tả MVP. Các mã màu, font và kích thước ở đầu tài liệu là đề xuất cho bản thiết kế đầu tiên.

## Colors

Theo bảng màu mới của chủ dự án, dùng nền xanh băng chuyển sang cyan và xanh dương, chữ và nút chính xanh navy, thẻ kính sáng và bảng trắng. Giữ đỏ và cam cho cảnh báo. Nhãn trạng thái có chữ và ký hiệu riêng để người dùng nhận ra “Chờ thẩm định” ngay cả khi bỏ màu.

## Typography

Tiêu đề thanh, thoáng. Số tiền nổi bật bằng kích thước và khoảng trắng. Dùng DM Sans có bộ ký tự tiếng Việt, chữ số có độ rộng bằng nhau trong bảng và căn phải cột số. Giữ đơn vị tiền, chu kỳ trả, nhãn “ước tính” hoặc “chưa xác nhận” sát giá trị. Thử với số tiền dài và tên người phụ trách có dấu.

## Layout

Ở ảnh mẫu, phía trên là khoảng mở lớn chứa tiêu đề lệch trái, điều hướng gọn và các cụm thông tin nổi. Phía dưới là lưới thẻ có mép thẳng hàng, khe hẹp, một thẻ cao tạo nhịp dọc. Khi áp dụng vào dashboard, đặt việc đang chờ lên đầu, gom phần thống kê theo kỳ bên dưới. Cho phép bấm chỉ số để mở tập hồ sơ tương ứng.

Ở danh sách, biểu mẫu và hàng đợi, thu vùng nền nghệ thuật về phần đầu trang. Ở màn quyết định, đặt căn cứ cạnh phương án sắp ghi. Ở màn lịch sử, dùng trục thời gian và liên kết về lần chạy. Màn đăng nhập có thể dùng hình nền rộng như ảnh mẫu.

## Elevation & Depth

Theo phản hồi của chủ dự án, hiệu ứng tráng gương phải thấy được ở kích thước trình bày. Nền có phản xạ sắc, mép kính bắt sáng đôi và ánh xanh nhạt khúc xạ qua lớp kính cyan. Dùng lớp kính trong hơn ở thẻ chỉ số và mờ hơn ở bảng nhiều dòng. Kiểm tra bằng ảnh xuất từ Figma, đặc biệt ở vị trí chữ nằm trên vệt phản sáng.

Có thể tự tạo hình nền trừu tượng bằng các khối cong mềm có chiều sâu, mép bắt sáng và khoảng trống cho tiêu đề. Dùng kính mờ, viền sáng mảnh và bóng nhẹ ở thanh điều hướng hoặc bộ lọc. Bảng và biểu mẫu dùng nền gần đặc để chữ và đường focus luôn rõ khi nền phía sau thay đổi.

## Shapes

Thẻ dữ liệu hình chữ nhật bo vừa, cùng đường căn. Dạng viên thuốc dành cho bộ chọn kỳ hoặc bộ lọc ngắn. Các thao tác cần phân biệt rõ như “Chạy phân tích” hay “Ghi quyết định” có nhãn chữ đầy đủ.

## Components

- **Sidebar dùng chung** trong bản desktop Figma rộng 80 px, cùng vị trí logo, đường phân vùng, mục điều hướng và dấu hiệu tài khoản. Mỗi mục có biểu tượng, nhãn chữ và trạng thái đang chọn. Giữ vị trí cố định theo mục. Nhân viên thấy các mục thuộc quyền của mình, quản lý có thêm Hàng đợi và Tổng quan. Đăng nhập và chế độ tư vấn giữ phần nhận diện cùng vị trí.

- **Biểu đồ tự vẽ** bằng SVG hoặc Canvas từ dữ liệu có nguồn. Chọn thanh ngang để so số hồ sơ theo lý do REVIEW, cột theo khoảng thời gian chờ hoặc theo kỳ khi có chuỗi dữ liệu. Gắn đơn vị và số lượng, cung cấp giá trị khi dùng chuột, bàn phím và cảm ứng. Dữ liệu thiếu có trạng thái riêng. Với Canvas, cung cấp bảng giá trị tương đương.
- **Bảng tự thiết kế** bằng HTML có tiêu đề cột, đơn vị, thứ tự sắp xếp rõ ràng và hàng chi tiết có thể mở. Bảng mức cấp giữ thứ tự không cấp, 50%, 60%, 70%, 80%, 90%, 100%. Phương án đang xét và mức thiếu căn cứ đều có nhãn bằng chữ. Tách “Không áp dụng”, “Chưa xác nhận” và số 0.
- **Hình minh họa** có thể được tạo riêng cho dự án. Toàn bộ nhãn, con số, đường biểu diễn, bộ lọc và thao tác phải được dựng trực tiếp trong giao diện để cập nhật và truy cập được. Ảnh tham chiếu lưu để đối chiếu nội bộ.
- **Bản tư vấn** dành diện tích cho số tiền nhận, phần còn thiếu, khoản trả và nguồn báo giá. Trên mobile, đặt hai giá trị của cùng một chỉ tiêu cạnh nhau hoặc ngay dưới nhau. Ghi chú nội bộ thuộc giao diện nhân viên.

## Kiểm tra khi duyệt thiết kế

Đối chiếu ở 360, 768 và 1440 px. Thử đọc số trên vùng nền sáng nhất, điều khiển bằng bàn phím, xem trên tablet và kiểm tra khi bỏ hiệu ứng mờ. Dùng ít nhất một ca REDUCE, một ca REVIEW và một bộ lọc rỗng để đánh giá mức độ rõ ràng của hành động kế tiếp và ý nghĩa của từng giá trị.
