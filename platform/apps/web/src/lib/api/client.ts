import screens from "@/config/screens.json";
export type Screen = keyof typeof screens;
export type User = { role: keyof typeof roles; display_name: string };
export const portals = {
  OFFICER: "nhan-vien",
  MANAGER: "quan-ly",
  EXECUTIVE: "lanh-dao",
  ADMIN: "quan-tri",
};
export const roles = {
  OFFICER: "Nhân viên tín dụng",
  MANAGER: "Quản lý",
  EXECUTIVE: "Ban lãnh đạo",
  ADMIN: "Quản trị viên",
};
const screen = (n: number) =>
  screens[("S" + String(n).padStart(2, "0")) as Screen];
export const path = (n: number, sk = "") =>
  screen(n).route.replace(":id", encodeURIComponent(sk));
export const title = (n: number) => screen(n).name;
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch("/api/v1" + url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(
      res.status === 401
        ? "401"
        : typeof data?.detail === "string"
          ? data.detail
          : "Không thể xử lý yêu cầu (" + res.status + ").",
    );
  return data;
}
export type Row = {
  sk_id_curr: number;
  case_ref: string;
  source: string;
  principal: string;
  proposed: string | null;
  pd: number;
  state: string;
  revision: number;
  action: string;
  task: string | null;
};
export type Case = Row & {
  submitted: number | null;
  payment: number | null;
  response: string | null;
  note: string | null;
  reason: string | null;
  basis: string | null;
  amount: string | null;
  allowed_actions: string[];
  history: {
    actor: string;
    occurred_at: string;
    after_ref: string;
    reason: string;
  }[];
  detail: {
    income?: number;
    goods?: number;
    features?: number;
    history_id?: number;
    requested: number | null;
    payment_base: number;
    payment_final: number | null;
    term: number;
    term_lower: number;
    term_upper: number;
    term_method: string;
    pd_final: number | null;
    reason: string;
    reference_action: string;
    scenarios: number;
    assessment: string;
    regrets: (number | null)[];
    vs_keep: number[];
    vs_no_loan: number[];
  };
};
export const fmt = (x: number | string | null | undefined, d = 2) =>
  x == null || x === ""
    ? "—"
    : Number(x).toLocaleString("vi-VN", { maximumFractionDigits: d });
export const pct = (v: number | null) => (v == null ? "—" : fmt(v * 100) + "%");
const names: Record<string, string> = {
  KEEP: "Giữ nguyên",
  REVIEW: "Thẩm định",
  NO_LOAN: "Không cấp",
  READY: "Sẵn sàng",
  IN_REVIEW: "Chờ duyệt",
  NEEDS_INFO: "Cần bổ sung",
  APPROVED: "Đã duyệt",
  DECLINED: "Từ chối",
  ACCEPTED: "Đã đồng ý",
  REFUSED: "Đã từ chối",
  OFFERED: "Đã trình bày",
  draft: "Lưu ghi chú",
  propose: "Gửi thẩm định",
  claim: "Nhận duyệt",
  return: "Yêu cầu bổ sung",
  approve: "Duyệt đề xuất",
  decline: "Không duyệt",
  present: "Ghi nhận trình bày",
  later: "Cần thêm thời gian",
  INFERENCE: "Dự báo AI",
  accept: "Đồng ý với đề nghị",
  refuse: "Từ chối đề nghị",
};
export const label = (x: string) =>
  names[x] ?? (x?.startsWith("REDUCE_") ? "Cấp " + x.slice(7) + "%" : x || "—");
