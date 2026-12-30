import { useRef, useState } from "react";
import { roles, portals, api } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card } from "@/components/UI";
type Role = keyof typeof roles;
type Account = {
  id: string;
  username: string;
  display_name: string;
  email: string | null;
  active: boolean;
  revision: number;
  role: Role;
};
type Directory = { items: Account[]; self: string; client_id: string };
type Mode = "create" | "edit" | "lock" | "google";
export function Access() {
  const [version, reload] = useState(0);
  const { data, error } = useData<Directory>("/staff?v=" + version);
  const [query, search] = useState("");
  const [mode, setMode] = useState<Mode>("create");
  const [person, pick] = useState<Account>();
  const [busy, setBusy] = useState(false);
  const [message, notify] = useState("");
  const [failure, fail] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  if (!data) return <p role="status">{error || "Đang tải tài khoản…"}</p>;
  const own = person?.id === data.self;
  const show = (mode: Mode, row?: Account) => {
    pick(row);
    setMode(mode);
    fail("");
    notify("");
    dialog.current?.showModal();
  };
  const list = data.items.filter((x) =>
    [x.display_name, x.username, x.email, roles[x.role]]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const title = {
    create: "Tạo tài khoản",
    edit: "Cập nhật quyền",
    lock: person?.active ? "Khóa tài khoản" : "Mở khóa tài khoản",
    google: "Đăng nhập bằng Google",
  }[mode];
  return (
    <div className="stack iam">
      <Card heading="Tài khoản hệ thống">
        <div className="iamTools">
          <input
            aria-label="Tìm tài khoản"
            type="search"
            placeholder="Tìm tên, email hoặc vai trò"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button className="btn primary" onClick={() => show("create")}>
            Tạo tài khoản
          </button>
        </div>
        {message && <p role="status">{message}</p>}
        {!list.length && <p>Không tìm thấy tài khoản phù hợp.</p>}
        {list.map((x) => (
          <section className="iamRow" key={x.id} aria-label={x.username}>
            <div>
              <strong>
                {x.display_name}
                {x.id === data.self ? " · Bạn" : ""}
              </strong>
              <small>@{x.username}</small>
              {x.email && <small>{x.email}</small>}
            </div>
            <div>
              {roles[x.role]}
              <small>
                <a
                  href={"/login/" + portals[x.role]}
                  target="_blank"
                  rel="noreferrer"
                >
                  Cổng đăng nhập ↗
                </a>
              </small>
            </div>
            <span className={x.active ? "enabled" : "locked"}>
              {x.active ? "Hoạt động" : "Đã khóa"}
            </span>
            <div>
              <button className="btn" onClick={() => show("edit", x)}>
                {x.id === data.self ? "Sửa email" : "Phân quyền"}
              </button>
              {x.id !== data.self && (
                <button className="btn" onClick={() => show("lock", x)}>
                  {x.active ? "Khóa" : "Mở khóa"}
                </button>
              )}
            </div>
          </section>
        ))}
      </Card>
      <Card heading="Đăng nhập bằng Google">
        <div className="iamTools">
          <p>
            {data.client_id ? "Đã cấu hình" : "Chưa cấu hình"} · Chỉ dành cho
            tài khoản có email Google đã đăng ký.
          </p>
          <button className="btn" onClick={() => show("google")}>
            Cấu hình Google
          </button>
        </div>
      </Card>
      <dialog
        aria-labelledby="iam-title"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          pick(undefined);
          dialog.current?.querySelector("form")?.reset();
        }}
      >
        <form
          className="stack"
          key={mode + person?.id}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            fail("");
            const form = new FormData(e.currentTarget);
            let url = "/staff",
              method = "POST",
              body: Record<string, unknown> = {
                ...Object.fromEntries(form),
                email: form.get("email") || null,
              };
            if (mode === "google") {
              url = "/settings/google";
              method = "PUT";
              body = { client_id: String(form.get("client_id")).trim() };
            } else if (person) {
              url += "/" + person.id;
              method = "PATCH";
              body = {
                revision: person.revision,
                active: mode === "lock" ? !person.active : person.active,
                role: form.get("role") || person.role,
                email: mode === "lock" ? person.email : body.email,
              };
            }
            try {
              await api(url, {
                method,
                body: JSON.stringify(body),
                headers: { "Content-Type": "application/json" },
              });
              dialog.current?.close();
              if (own) {
                location.replace("/login/quan-tri");
                return;
              }
              notify(title + " thành công.");
              reload((v) => v + 1);
            } catch (err) {
              const msg = (err as Error).message;
              if (msg === "401") location.replace("/login/quan-tri");
              else fail(msg);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 id="iam-title">{title}</h2>
          {person && (
            <strong>
              {person.display_name} · @{person.username}
            </strong>
          )}
          {mode === "google" ? (
            <>
              <p>
                Trong{" "}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href="https://console.cloud.google.com/auth/clients"
                >
                  Google Cloud
                </a>
                , tạo OAuth Client loại Web application. Thêm địa chỉ sau vào
                Authorized JavaScript origins.
              </p>
              <code>{location.origin}</code>
              <label>
                Google Client ID
                <input
                  name="client_id"
                  defaultValue={data.client_id}
                  placeholder="…apps.googleusercontent.com"
                  maxLength={256}
                  autoComplete="off"
                />
              </label>
              <small>
                Không nhập Client Secret. Xóa Client ID rồi lưu để tắt đăng nhập
                Google.
              </small>
            </>
          ) : mode === "lock" ? (
            <p>
              {person?.active
                ? "Mọi phiên đăng nhập sẽ kết thúc ngay. Hồ sơ đang nhận duyệt sẽ trở lại hàng đợi."
                : "Người dùng có thể đăng nhập lại với quyền hiện tại."}
            </p>
          ) : (
            <>
              {mode === "create" && (
                <>
                  <label>
                    Họ và tên
                    <input
                      name="display_name"
                      autoComplete="off"
                      required
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Tên đăng nhập
                    <input
                      name="username"
                      required
                      minLength={3}
                      maxLength={64}
                      autoComplete="off"
                    />
                    <small>
                      3–64 ký tự gồm chữ không dấu, số, dấu chấm, gạch ngang
                      hoặc gạch dưới.
                    </small>
                  </label>
                  <label>
                    Mật khẩu
                    <input
                      name="password"
                      required
                      minLength={12}
                      maxLength={128}
                      type="password"
                      autoComplete="new-password"
                    />
                    <small>Tối thiểu 12 ký tự.</small>
                  </label>
                </>
              )}
              <label>
                Email Google (tùy chọn)
                <input
                  name="email"
                  type="email"
                  defaultValue={person?.email || ""}
                  autoComplete="off"
                />
                <small>Dùng Gmail hoặc Google Workspace đã xác minh.</small>
              </label>
              {!own && (
                <label>
                  Vai trò
                  <select name="role" defaultValue={person?.role || "OFFICER"}>
                    {Object.entries(roles).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {person && (
                <small>
                  {own
                    ? "Sau khi lưu, bạn cần đăng nhập lại."
                    : "Khi lưu, người dùng sẽ phải đăng nhập lại. Nếu bỏ quyền quản lý, hồ sơ đang nhận duyệt sẽ trở lại hàng đợi."}
                </small>
              )}
            </>
          )}
          {failure && <p role="alert">{failure}</p>}
          <div className="iamTools">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Hủy
            </button>
            <button
              disabled={busy}
              className={
                "btn primary" +
                (mode === "lock" && person?.active ? " danger" : "")
              }
            >
              {busy ? "Đang lưu…" : mode === "lock" ? title : "Lưu"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
