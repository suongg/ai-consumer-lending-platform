"use client";
import { useState } from "react";
import { Logo, Shell } from "@/components/Shell";
import { Card } from "@/components/UI";
import { Screen, roles, api, path } from "@/lib/api/client";
import { Directory } from "./Directory";
import { Profile } from "./Profile";
import { Dashboard } from "./Dashboard";

function Login() {
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  return (
    <main id="space" className="private">
      <div className="login">
        <div>
          <Logo />
          <h1>
            Tín dụng
            <br />
            tiêu dùng
          </h1>
          <p>Home Credit · Phân tích và thẩm định hồ sơ</p>
        </div>
        <Card heading="Truy cập môi trường nghiên cứu">
          <p>
            Chọn vai trò thử nghiệm trên máy này. Các thao tác được lưu trong
            PostgreSQL.
          </p>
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
            {error && <p role="alert">{error}</p>}
          </form>
        </Card>
      </div>
    </main>
  );
}
export function Workspace({ id, sk }: { id: Screen; sk?: string }) {
  const n = Number(id.slice(1));
  if (n === 1) return <Login />;
  return (
    <Shell n={n} sk={sk}>
      {n >= 13 ? (
        <Dashboard n={n} sk={sk} />
      ) : sk ? (
        <Profile key={sk} n={n} sk={sk} />
      ) : (
        <Directory n={n} />
      )}
    </Shell>
  );
}
