import { money } from "@/lib/currency";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Row, path, fmt, label, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Table } from "@/components/UI";
import { Stats } from "@/components/Shell";
import { useUser } from "@/components/Session";
const origin = (r: Row) =>
  r.source === "REPLAY" ? "Home Credit" : "Hồ sơ mới";
const nextStep = (r: Row, manager: boolean) =>
  r.state === "IN_REVIEW" && manager
    ? 10
    : r.state === "NEEDS_INFO"
      ? 6
      : ["APPROVED", "OFFERED"].includes(r.state)
        ? 11
        : ["ACCEPTED", "REFUSED", "DECLINED"].includes(r.state)
          ? 12
          : 7;
export function Directory({
  n,
  overview = false,
}: {
  n: number;
  overview?: boolean;
}) {
  const router = useRouter(),
    manager = useUser().role === "MANAGER";
  const [cursor, page] = useState([0]),
    [filters, filter] = useState({ q: "", action: "", state: "" });
  const update = (changes: Partial<typeof filters>) => {
    page([0]);
    filter({ ...filters, ...changes });
  };
  const { data, error } = useData<{ items: Row[]; next: number | null }>(
    path(n) +
      "?" +
      new URLSearchParams({
        ...filters,
        limit: overview ? "4" : n === 2 ? "6" : "8",
        cursor: String(cursor.at(-1)),
      }),
  );
  const { data: t } = useData<Record<string, number>>("/portfolio");
  const cells = [
    [n === 5 ? "Tổng hồ sơ" : "Tổng khách hàng", "total"],
    ["Đã duyệt", "approved"],
    ["Đang thẩm định", "waiting"],
    ["Cần bổ sung", "returned"],
  ];
  const states = [
    "READY",
    "IN_REVIEW",
    "NEEDS_INFO",
    "APPROVED",
    "DECLINED",
    "OFFERED",
    "ACCEPTED",
    "REFUSED",
  ];
  const shown = data?.items ?? [];
  return (
    <>
      {n === 8 && !overview ? (
        <div className="actions">
          <strong>{fmt(t?.waiting)} hồ sơ chờ xử lý</strong>
        </div>
      ) : (
        <Stats
          values={(n === 2
            ? [
                ["Chờ thẩm định", "waiting"],
                ["Cần bổ sung", "returned"],
                ["Chờ tư vấn", "approved"],
                ["Chờ phản hồi", "offered"],
              ]
            : cells
          ).map(([k, v]) => [k, fmt(t?.[v])])}
        />
      )}
      <div className={n === 2 ? "pair" : ""}>
        <Card
          heading={
            n === 8
              ? "Hồ sơ chờ xử lý"
              : n === 3
                ? "Danh sách khách hàng"
                : n === 2
                  ? "Việc cần làm hôm nay"
                  : "Danh sách hồ sơ"
          }
        >
          <div className="filters search">
            <label style={{ flexGrow: 3 }}>
              Tìm kiếm
              <input
                placeholder="Mã khách hàng hoặc hồ sơ"
                maxLength={44}
                value={filters.q}
                onChange={(e) =>
                  update({ q: e.target.value.replace(/[^A-Za-z0-9_-]/g, "") })
                }
              />
            </label>
            {n !== 8 && (
              <label>
                Trạng thái
                <select
                  value={filters.state}
                  onChange={(e) => update({ state: e.target.value })}
                >
                  <option value="">Tất cả</option>
                  {states.map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {n !== 3 && (
              <label>
                Khuyến nghị AI
                <select
                  value={filters.action}
                  onChange={(e) => update({ action: e.target.value })}
                >
                  <option value="">Tất cả</option>
                  {[
                    "KEEP",
                    "REVIEW",
                    "REDUCE_90",
                    "REDUCE_80",
                    "REDUCE_70",
                    "NO_LOAN",
                  ].map((a) => (
                    <option key={a} value={a}>
                      {label(a)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              className="btn"
              onClick={() => {
                update({ q: "", action: "", state: "" });
              }}
            >
              Đặt lại
            </button>
          </div>
          {!data ? (
            <p role="status">{error || "Đang tải hồ sơ…"}</p>
          ) : shown.length ? (
            <Table
              cols={
                n === 2
                  ? ["Mã hồ sơ", "Nguồn", "Việc tiếp theo", "Trạng thái"]
                  : [
                      n === 3 ? "Mã khách hàng" : "Mã hồ sơ",
                      "Nguồn",
                      "Vốn cơ sở",
                      "Rủi ro gốc",
                      "Khuyến nghị AI",
                      "Vốn đề xuất",
                      "Trạng thái",
                    ]
              }
              items={shown.map((r) =>
                n === 2
                  ? [r.case_ref, origin(r), label(r.action), label(r.state)]
                  : [
                      r.case_ref,
                      origin(r),
                      money(r.principal),
                      pct(r.pd),
                      label(r.action),
                      money(r.proposed),
                      r.task === "CLAIMED" ? "Đã nhận duyệt" : label(r.state),
                    ],
              )}
              onRow={(i) => {
                const r = shown[i];
                router.push(
                  path(
                    n === 8 ? 10 : n === 3 ? 4 : nextStep(r, manager),
                    String(r.sk_id_curr),
                  ),
                );
              }}
            />
          ) : (
            <p>Không có hồ sơ phù hợp. Thử thay đổi bộ lọc.</p>
          )}
          {overview ? (
            <a className="btn" href="/reviews">
              Xem hàng đợi
            </a>
          ) : (
            <div className="actions pager">
              <span>
                {shown.length} hồ sơ · Trang {cursor.length}
              </span>
              <button
                className="btn"
                disabled={cursor.length === 1}
                onClick={() => page(cursor.slice(0, -1))}
              >
                Trang trước
              </button>
              <button
                className="btn"
                disabled={!data?.next}
                onClick={() => data?.next && page([...cursor, data.next])}
              >
                Trang tiếp
              </button>
            </div>
          )}
        </Card>
        {n === 2 && (
          <Card heading="Theo dõi công việc">
            <div className="stack">
              {[
                ["NEEDS_INFO", "returned"],
                ["IN_REVIEW", "waiting"],
                ["APPROVED", "approved"],
                ["OFFERED", "offered"],
              ].map(([state, key]) => (
                <button
                  key={state}
                  className={
                    "btn " + (filters.state === state ? "primary" : "")
                  }
                  onClick={() => update({ state, q: "", action: "" })}
                >
                  {label(state)} · {fmt(t?.[key])}
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>
      {n === 8 && (
        <section className="insights">
          <Card heading="Khuyến nghị AI">
            <p>Trên trang đang xem</p>
            {["KEEP", "REDUCE", "REVIEW"].map((x, i) => {
              const count = shown.filter((r) => r.action.startsWith(x)).length;
              return (
                <div className="trend" key={x}>
                  {["Giữ nguyên", "Giảm vốn", "Thẩm định"][i]}
                  <progress value={count} max={shown.length || 1} />
                  {count}
                </div>
              );
            })}
          </Card>
          <Card heading="Hồ sơ chờ xử lý">
            <h2>{fmt(t?.waiting)}</h2>
            <p>Toàn chi nhánh</p>
            <a href="/reports/profit">Lợi nhuận kỳ vọng</a>
          </Card>
          <Card heading="Sau thẩm định">
            <p>Chờ tư vấn · {fmt(t?.approved)}</p>
            <p>Chờ phản hồi · {fmt(t?.offered)}</p>
            <a href="/reports/ai">Chất lượng mô hình</a>
          </Card>
        </section>
      )}
    </>
  );
}
