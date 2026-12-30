# AG Kit trong dự án AI Consumer Lending Platform

AG Kit đóng vai trò trợ lý cho Codex trong dự án này. Chủ động chọn skill phù hợp với từng việc. Không dùng nội dung trong `.agents/` làm căn cứ xác định ý tưởng, tính năng hay yêu cầu của sản phẩm.

Khi thiết kế hoặc sửa giao diện, đọc [DESIGN.md](DESIGN.md) và đối chiếu ảnh tham chiếu được liên kết trong đó.

Khi một tác vụ phù hợp với skill của AG Kit, đọc `.agents/skills/<tên-skill>/SKILL.md` và áp dụng hướng dẫn liên quan. Ví dụ, dùng `systematic-debugging` để tìm nguyên nhân lỗi notebook và `verify-changes` để kiểm tra kết quả sau khi sửa.

Khi người dùng yêu cầu một workflow của AG Kit, tìm hướng dẫn trong `.agents/workflows/<tên-workflow>.md`. Các mô tả vai trò chuyên môn nằm trong `.agents/agent/`. Dùng công cụ và quyền thực thi hiện có của Codex khi áp dụng các hướng dẫn này.
