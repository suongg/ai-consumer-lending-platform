import { Applications } from "./Applications";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Row, path, fmt, label, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Table } from "@/components/UI";

import { Totals, Report } from "./Dashboard";
export function Directory({ n }: { n: number }) {
  const router = useRouter();
  const [fresh, toggle] = useState(false);
  const [cursor, page] = useState([0]),
    [filters, filter] = useState({
      split: "all",
      q: "",
      action: "",
      state: "",
    });
  const update = (changes: Partial<typeof filters>) => {
    page([0]);
    filter({ ...filters, ...changes });
  };
  const { data, error } = useData<{ items: Row[]; next: number | null }>(
    path(n) +
      "?" +
      new URLSearchParams({ ...filters, cursor: String(cursor.at(-1)) }),
  );
  const totals = useData<Report>("/reports/summary");
  return (
    <>
      {" "}
      <div className="actions">
        <button
          className={"btn " + (!fresh ? "primary" : "")}
          onClick={() => toggle(false)}
        >
          Notebook · Replay
        </button>
        <button
          className={"btn " + (fresh ? "primary" : "")}
          onClick={() => toggle(true)}
        >
          Hồ sơ mới · AI
        </button>
      </div>
      {fresh ? (
        <Applications />
      ) : (
        <>
          {totals.data && <Totals report={totals.data} split={filters.split} />}
          <Card
            heading={
              n === 8
                ? "Hồ sơ đang thẩm định"
                : n === 3
                  ? "Tìm khách hàng theo mã"
                  : n === 2
                    ? "Theo dõi xử lý"
                    : "Danh sách hồ sơ"
            }
          >
            <div className="filters search">
              <label>
                Mã hồ sơ
                <input
                  placeholder="Nhập SK_ID_CURR"
                  inputMode="numeric"
                  maxLength={6}
                  value={filters.q}
                  onChange={(e) =>
                    update({ q: e.target.value.replace(/\D/g, "") })
                  }
                />
              </label>
              <label>
                Tập dữ liệu
                <select
                  value={filters.split}
                  onChange={(e) => update({ split: e.target.value })}
                >
                  <option value="all">Dev và Test</option>
                  <option value="test">Test</option>
                  <option value="dev">Dev</option>
                </select>
              </label>
              <label>
                Khuyến nghị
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
              {n !== 8 && (
                <label>
                  Trạng thái
                  <select
                    value={filters.state}
                    onChange={(e) => update({ state: e.target.value })}
                  >
                    <option value="">Tất cả</option>
                    {[
                      "READY",
                      "IN_REVIEW",
                      "NEEDS_INFO",
                      "APPROVED",
                      "DECLINED",
                      "OFFERED",
                      "ACCEPTED",
                      "REFUSED",
                    ].map((k) => (
                      <option key={k} value={k}>
                        {label(k)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {!data ? (
              <p role="status">{error || "Đang tải hồ sơ…"}</p>
            ) : data.items.length ? (
              <Table
                cols={[
                  "Mã hồ sơ",
                  "Tập",
                  "Vốn gốc",
                  "Rủi ro PD",
                  "Khuyến nghị",
                  "Vốn đề xuất",
                  "Trạng thái",
                ]}
                items={data.items.map((r) => [
                  "HC-" + r.sk_id_curr,
                  r.split.toUpperCase(),
                  fmt(r.principal),
                  pct(r.pd),
                  label(r.action),
                  fmt(r.proposed),
                  r.task === "CLAIMED" ? "Đã nhận duyệt" : label(r.state),
                ])}
                onRow={(i) =>
                  router.push(
                    path(
                      n === 8 ? 10 : n === 3 ? 4 : 7,
                      String(data.items[i].sk_id_curr),
                    ),
                  )
                }
              />
            ) : (
              <p>Không có hồ sơ phù hợp. Thử thay đổi bộ lọc.</p>
            )}
            <div className="actions">
              <button
                className="btn"
                disabled={cursor.length === 1}
                onClick={() => page(cursor.slice(0, -1))}
              >
                Trang trước
              </button>
              Trang {cursor.length}
              <button
                className="btn"
                disabled={!data?.next}
                onClick={() => data?.next && page([...cursor, data.next])}
              >
                Trang tiếp
              </button>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
