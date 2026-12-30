"use client";
import { useState } from "react";
import { Logo, Shell } from "@/components/Shell";
import { Card } from "@/components/UI";
import { Screen, roles, api, path } from "@/lib/api/client";
import { Directory } from "./Directory";
import { Profile } from "./Profile";
import { Dashboard } from "./Dashboard";

function Login() {
  const [visible, reveal] = useState(false);
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  return (
    <main id="space" className="private">
      <div className="login">
        <div>
          <Logo />
          <h1>
            Nền tảng tín dụng
            <br />
            tiêu dùng
          </h1>
          <p>Home Credit · Phân tích và thẩm định hồ sơ</p>
        </div>
        <Card heading="Đăng nhập">
          <p>Chọn vai trò mô phỏng. Thao tác được lưu trên máy này.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              set(true);
              const role = String(
                new FormData(e.currentTarget).get("role"),
              ) as keyof typeof roles;
              try {
                await api("/session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ role }),
                });
                const next =
                  new URLSearchParams(location.search).get("next") || "";
                location.replace(
                  /^\/(customers|cases|reviews|runs)\/\d{6,10}(\/\w+)?$/.test(
                    next,
                  ) && ["MANAGER", "OFFICER"].includes(role)
                    ? next
                    : path(
                        { MANAGER: 16, OFFICER: 2, EXECUTIVE: 17, ADMIN: 20 }[
                          role
                        ],
                      ),
                );
              } catch {
                fail("Chưa kết nối được API hoặc chưa nạp dữ liệu.");
                set(false);
              }
            }}
          >
            <label>
              Tài khoản mẫu
              <input readOnly value="demo@lending.example" />
            </label>
            <label>
              Mật khẩu mẫu
              <div className="demo-pass">
                <input
                  type={visible ? "text" : "password"}
                  value="demo2026"
                  readOnly
                />
                <button
                  type="button"
                  className="btn"
                  aria-pressed={visible}
                  onClick={() => reveal(!visible)}
                >
                  {visible ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </label>
            <label>
              Vai trò
              <select name="role">
                {Object.entries(roles).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn primary" disabled={busy}>
              Vào hệ thống
            </button>
            <a href="/demo/index.html#1">Xem bản mẫu 22 màn hình</a>
            <a href="/demo/portfolio.html">
              Tra cứu tệp Home Credit trên thiết bị
            </a>
            {error && <p role="alert">{error}</p>}
          </form>
        </Card>
      </div>
    </main>
  );
}
export function Workspace({
  id,
  sk,
  initialRate,
}: {
  id: Screen;
  sk?: string;
  initialRate?: string;
}) {
  const n = Number(id.slice(1));
  if (n === 1) return <Login />;
  return (
    <Shell n={n} sk={sk}>
      {n >= 13 ? (
        <Dashboard n={n} sk={sk} />
      ) : sk ? (
        <Profile
          key={sk + "-" + n + "-" + initialRate}
          initialRate={initialRate}
          n={n}
          sk={sk}
        />
      ) : (
        <Directory n={n} />
      )}
    </Shell>
  );
}
