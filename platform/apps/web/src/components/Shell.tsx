"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { path, title } from "@/lib/api/client";
import { Icon, Glyph } from "./Icon";

const menu: [number, string, Glyph][] = [
  [16, "Tổng quan", "LayoutGrid"],
  [2, "Công việc", "ClipboardList"],
  [3, "Khách hàng", "Users"],
  [5, "Hồ sơ", "Layers"],
  [8, "Hàng đợi", "Clock"],
  [13, "Khoản vay", "Wallet"],
  [17, "Báo cáo", "ChartNoAxesCombined"],
];
const admin: [number, string, Glyph][] = [
  [20, "Truy cập", "ShieldCheck"],
  [21, "Mô hình", "Layers"],
  [22, "Hệ thống", "SlidersHorizontal"],
];
const group: Record<number, number> = {
  4: 3,
  6: 5,
  7: 5,
  9: 5,
  10: 8,
  12: 5,
  14: 13,
  15: 13,
  18: 17,
  19: 17,
};
export function Logo() {
  return (
    <div className="logo" aria-hidden>
      <svg viewBox="0 0 32 32">
        <path fill="currentColor" d="M4 26V6h5l13 12V6h6v20h-5L10 14v12Z" />
      </svg>
    </div>
  );
}
import { useUser } from "./Session";
import { api } from "@/lib/api/client";
export function Stats({ values }: { values: string[][] }) {
  const icons: Glyph[] = ["Layers", "Wallet", "ChartNoAxesCombined", "Clock"];
  return (
    <section className="stats">
      {values.map(([k, v], i) => (
        <div key={k}>
          <span>
            <Icon name={icons[i]} />
            {k}
          </span>
          <b>{v}</b>
        </div>
      ))}
    </section>
  );
}
export function Shell({
  n,
  sk,
  children,
}: {
  n: number;
  sk?: string;
  children: ReactNode;
}) {
  const u = useUser();
  const links =
    u.role === "ADMIN"
      ? admin
      : menu.filter(([i]) =>
          u.role === "EXECUTIVE"
            ? [13, 16, 17].includes(i)
            : u.role === "OFFICER"
              ? ![8, 16, 17].includes(i)
              : true,
        );
  const tabs =
    n >= 20
      ? [20, 21, 22]
      : n >= 16
        ? [16, 17, 18, 19]
        : n >= 13
          ? [13, 15]
          : sk
            ? [4, 6, 7, 9, 10, 11, 12]
            : [];
  return (
    <>
      {n !== 11 && (
        <nav aria-label="Điều hướng chính">
          <Logo />
          {links.map(([i, l, g]) => (
            <Link
              key={i}
              href={path(i)}
              aria-current={(group[n] || n) === i ? "page" : undefined}
            >
              <Icon name={g} />
              {l}
            </Link>
          ))}
          <a
            href={
              "/demo/index.html#" +
              ({ 8: "queue", 16: "overview", 17: "report" }[n] ?? n)
            }
            target="_blank"
            rel="noopener"
          >
            <Icon name="Layers" />
            Bản mẫu
          </a>
          <button
            onClick={async () => {
              await api("/session", { method: "DELETE" });
              location.replace(
                "/login" +
                  (sk ? "?next=" + encodeURIComponent(location.pathname) : ""),
              );
            }}
          >
            <Icon name="UserRound" />
            Đổi vai trò
          </button>
        </nav>
      )}
      <main id="space" className={n === 11 ? "private" : ""}>
        <header>
          <div className="top">
            <strong>
              <Icon name="Landmark" />
              {n === 11
                ? "Bàn tư vấn"
                : n >= 20
                  ? "Quản trị hệ thống"
                  : n >= 17
                    ? "Báo cáo quản trị"
                    : "Chi nhánh Quận 1"}
            </strong>
            <span className="demo" title="1 đơn vị dữ liệu gốc = 1.000 VND">
              Mô phỏng
            </span>
            <span className="date">
              {n === 11
                ? "Báo giá minh họa"
                : u.display_name +
                  " · " +
                  new Date().toLocaleDateString("vi-VN")}
            </span>
          </div>
          <div className="hero">
            <div>
              <h1>{n === 6 && !sk ? "Tạo hồ sơ vay" : title(n)}</h1>
              <p>
                {sk
                  ? n === 11
                    ? "Vay tiền mặt · Đơn vị VND"
                    : n === 14
                      ? "Theo dõi dư nợ và lịch thanh toán · VND"
                      : "Hồ sơ " + sk + " · Đơn vị VND"
                  : n === 3
                    ? "Tra cứu khách hàng và lịch sử tín dụng."
                    : n === 8
                      ? "Nhận hồ sơ và ghi quyết định thẩm định."
                      : n === 5
                        ? "Theo dõi hồ sơ từ phân tích đến tư vấn."
                        : "Không gian làm việc · Đơn vị VND"}
              </p>
            </div>
            {sk && (
              <div className="actions">
                {(n === 11
                  ? [12]
                  : n === 7
                    ? [12, 9]
                    : n === 9
                      ? [7]
                      : n === 10
                        ? [9, 12]
                        : n === 12
                          ? [4, 7]
                          : n === 14
                            ? [13]
                            : [5, 7]
                ).map((i) => (
                  <Link
                    className={
                      "btn " + ([7, 9].includes(i) || n === 11 ? "primary" : "")
                    }
                    key={i}
                    href={path(i, sk)}
                  >
                    {n === 11 ? "Kết thúc tư vấn" : title(i)}
                  </Link>
                ))}
              </div>
            )}
            {[2, 3, 5].includes(n) && (
              <div className="actions">
                <Link className="btn" href={n === 5 ? "/customers" : "/cases"}>
                  {n === 5 ? "Khách hàng" : "Danh sách hồ sơ"}
                </Link>
                {u.role === "OFFICER" && (
                  <Link className="btn primary" href="/cases/new">
                    Tạo hồ sơ vay <Icon name="ArrowRight" />
                  </Link>
                )}
              </div>
            )}
            {n >= 13 && n !== 14 && (
              <div className="actions">
                {tabs
                  .filter((i) => i !== n)
                  .map((i, j) => (
                    <Link
                      className={
                        "btn " + (j === tabs.length - 2 ? "primary" : "")
                      }
                      key={i}
                      href={path(i)}
                    >
                      {title(i)}
                    </Link>
                  ))}
              </div>
            )}
          </div>
        </header>
        {children}
        <p className="note">
          Kết quả nghiên cứu đã lưu · Không dùng để cấp tín dụng thực tế.
        </p>
      </main>
    </>
  );
}
