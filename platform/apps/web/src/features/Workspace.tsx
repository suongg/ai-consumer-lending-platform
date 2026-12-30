"use client";
import { usePathname } from "next/navigation";
import { GoogleLogin } from "./GoogleLogin";
import { useState } from "react";
import { Logo, Shell } from "@/components/Shell";
import { Card } from "@/components/UI";
import { Screen, roles, api, path } from "@/lib/api/client";
import { Directory } from "./Directory";
import { Profile } from "./Profile";
import { Dashboard } from "./Dashboard";

function Login() {
  const portal = usePathname().split("/")[2] || undefined;
  const [visible, reveal] = useState(false);
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  function finish(role: keyof typeof roles) {
    const next = new URLSearchParams(location.search).get("next") || "";
    location.replace(
      /^\/(customers|cases|reviews|runs)\/\d{6,10}(\/\w+)?$/.test(next) &&
        ["MANAGER", "OFFICER"].includes(role)
        ? next
        : path({ MANAGER: 16, OFFICER: 2, EXECUTIVE: 17, ADMIN: 20 }[role]),
    );
  }
  async function googleLogin(credential: string) {
    if (busy) return;
    set(true);
    fail("");
    try {
      const { role } = await api<{ role: keyof typeof roles }>(
        "/google/session",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential, portal }),
        },
      );
      finish(role);
    } catch {
      fail(
        "Không đăng nhập được. Kiểm tra email đã đăng ký và cổng truy cập hoặc tải lại trang.",
      );
      set(false);
    }
  }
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
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              set(true);
              const form = new FormData(e.currentTarget);
              fail("");
              try {
                const { role } = await api<{ role: keyof typeof roles }>(
                  "/session",
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      username: form.get("username"),
                      password: form.get("password"),
                      portal,
                    }),
                  },
                );
                finish(role);
              } catch (error) {
                fail(
                  error instanceof Error && error.message === "401"
                    ? "Tên đăng nhập, mật khẩu hoặc đường dẫn đăng nhập chưa đúng."
                    : error instanceof Error &&
                        error.message.includes("một phút")
                      ? error.message
                      : "Chưa kết nối được API. Khi dịch vụ vừa khởi động, vui lòng thử lại sau một phút.",
                );
                set(false);
              }
            }}
          >
            <label>
              Tên đăng nhập
              <input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={80}
              />
            </label>
            <label>
              Mật khẩu
              <div className="demo-pass">
                <input
                  type={visible ? "text" : "password"}
                  name="password"
                  maxLength={256}
                  required
                  autoComplete="current-password"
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

            <button className="btn primary" disabled={busy}>
              {busy ? "Đang đăng nhập…" : "Vào hệ thống"}
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
          <GoogleLogin login={googleLogin} />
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
