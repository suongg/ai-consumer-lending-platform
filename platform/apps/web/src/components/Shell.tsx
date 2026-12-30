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
      <main id="space">
        <header>
          <div className="top">
            <strong>
              <Icon name="Landmark" />
              Home Credit
            </strong>
            <span className="demo">NGHIÊN CỨU</span>
            <span className="date">{u.display_name}</span>
          </div>
          <div className="hero">
            <div>
              <h1>{title(n)}</h1>
              <p>
                {sk ? "HC-" + sk + " · " : ""}Home Credit · Đơn vị gốc HC_UNIT
              </p>
            </div>
            {sk && (
              <Link className="btn" href={n === 14 ? "/loans" : "/cases"}>
                Về danh sách
              </Link>
            )}
          </div>
        </header>
        {tabs.length > 0 && (
          <div className="actions tabs">
            {tabs.map((i) => (
              <Link
                className={"btn " + (i === n ? "primary" : "")}
                key={i}
                href={path(i, sk)}
              >
                {title(i)}
              </Link>
            ))}
          </div>
        )}
        {children}
        <p className="note">
          Kết quả nghiên cứu đã lưu · Không dùng để cấp tín dụng thực tế.
        </p>
      </main>
    </>
  );
}
