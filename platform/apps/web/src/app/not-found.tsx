import Link from "next/link";
export default function Missing() {
  return (
    <main>
      <article className="panel">
        <h1>Không tìm thấy hồ sơ</h1>
        <p>Kiểm tra lại mã hoặc mở danh sách hồ sơ.</p>
        <Link className="btn primary" href="/cases">
          Xem hồ sơ
        </Link>
      </article>
    </main>
  );
}
