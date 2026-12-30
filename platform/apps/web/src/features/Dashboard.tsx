import { Illustration } from "./Illustration";
import { useUser } from "@/components/Session";
import { Directory } from "./Directory";
import { money } from "@/lib/currency";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmt, path, label, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Table, Note, Info } from "@/components/UI";
import { Stats } from "@/components/Shell";
type Metric = Record<string, string>;
export type Report = {
  counts: { split: string; action: string; n: number }[];
  reports: Record<string, Metric[]>;
  imported_at: string;
};
export function Totals({ report, split }: { report: Report; split: string }) {
  const sum = (a: string) =>
    fmt(
      report.counts
        .filter(
          (c) =>
            (split === "all" || split === c.split) && c.action.startsWith(a),
        )
        .reduce((s, c) => s + c.n, 0),
    );
  return (
    <Stats
      values={[
        ["Tổng hồ sơ", sum("")],
        ["Giữ nguyên", sum("KEEP")],
        ["Giảm vốn", sum("REDUCE")],
        ["Cần thẩm định", sum("REVIEW")],
      ]}
    />
  );
}
function Reports({ n }: { n: number }) {
  const split: string = "all";
  const { data: r, error } = useData<Report>(path(n));
  if (!r) return <p role="status">{error || "Đang tính chỉ số…"}</p>;
  const rows = r.counts.filter((x) => split === "all" || x.split === split);
  const sum = rows.reduce((s, c) => s + c.n, 0);
  const { profit, quality, coverage, metrics } = r.reports;
  return (
    <>
      <Totals report={r} split={split} />
      <Card
        heading={
          n === 16 || n === 19
            ? "Danh mục hồ sơ Home Credit và hồ sơ mới"
            : "Nguồn NB06 · Nhập ngày " +
              new Date(r.imported_at).toLocaleDateString("vi-VN")
        }
      >
        {n === 17 ? (
          <>
            <h3>Lợi nhuận kỳ vọng · E9</h3>
            <Table
              cols={[
                "Thay đổi PD",
                "Hồ sơ",
                "Hợp đồng gốc",
                "Sau khuyến nghị",
                "Chênh lệch",
              ]}
              items={profit
                .filter(
                  (x) =>
                    x["Mẫu"].toLowerCase() ===
                    (split === "all" ? "toàn bộ" : split),
                )
                .map((x) => [
                  x["Mức thay đổi PD áp dụng (%)"] + "%",
                  fmt(x["Số hồ sơ"]),
                  money(x["Hợp đồng gốc"]),
                  money(x["Sau khuyến nghị"]),
                  money(x["Chênh lệch"]),
                ])}
            />
            <p>Ước tính theo kịch bản. Chưa có dòng tiền thực thu.</p>
          </>
        ) : n === 18 ? (
          <>
            <h3>Đánh giá mô hình · E1</h3>
            <Table
              cols={[
                "Mô hình",
                "AUC Dev OOF",
                "AUC Test",
                "Brier Test",
                "AP Test",
              ]}
              items={quality.map((x) => [
                x.model_label,
                fmt(x.oof_auc, 4),
                fmt(x.test_auc, 4),
                fmt(x.test_brier, 4),
                fmt(x.test_ap, 4),
              ])}
            />
            <h3>Chỉ số danh mục · E7</h3>
            <Table
              cols={["Chỉ số", "Tập", "Mẫu số", "Ước lượng", "CI 95%"]}
              items={metrics
                .filter((x) => split === "all" || x.split === split)
                .map((x) => [
                  x.metric,
                  x.split,
                  fmt(x.n_denominator),
                  fmt(x.estimate, 5),
                  fmt(x.ci95_low, 4) + " – " + fmt(x.ci95_high, 4),
                ])}
            />
            <h3>Độ phủ · E3</h3>
            <div className="coverage">
              {coverage.map((x, i) => (
                <div key={i} className="trend">
                  {label(x.action)}
                  <progress
                    value={Number(x.n_support)}
                    max={Math.max(
                      1,
                      ...coverage.map((y) => Number(y.n_support)),
                    )}
                  />
                  <b>{fmt(x.n_support)}</b>
                </div>
              ))}
            </div>
            <Table
              cols={["Phương án", "Tập", "Có hỗ trợ", "Đối chiếu", "Đã chọn"]}
              items={coverage
                .filter((x) => split === "all" || x.split === split)
                .map((x) => [
                  label(x.action),
                  x.split,
                  fmt(x.n_support),
                  fmt(x.n_compared),
                  fmt(x.n_selected),
                ])}
            />
          </>
        ) : (
          <>
            <h3>Phân bố khuyến nghị</h3>
            {n === 16 ? (
              rows.map((c) => (
                <div className="dist" key={c.action + c.split}>
                  <strong>{label(c.action)}</strong>
                  <progress value={c.n} max={sum} />
                  <span>
                    {fmt(c.n)} · {pct(c.n / sum)}
                  </span>
                </div>
              ))
            ) : (
              <Table
                cols={["Nhóm", "Số hồ sơ", "Tỷ lệ"]}
                items={rows.map((c) => [
                  label(c.action),
                  fmt(c.n),
                  pct(c.n / sum),
                ])}
              />
            )}
          </>
        )}
      </Card>
    </>
  );
}
function System({ n }: { n: number }) {
  const { data, error } = useData<
    (Metric & { manifest: Record<string, string[]> })[]
  >(path(n));
  if (!data) return <p>{error || "Đang tải…"}</p>;
  if (!data.length) return <p>Chưa có dữ liệu.</p>;
  const a = data[0];
  if (n === 22)
    return (
      <Stats
        values={[
          ["Hồ sơ", fmt(a.records)],
          ["Tác vụ lỗi", fmt(a.failed)],
          ["Sự kiện chờ", fmt(a.pending)],
          ["Nhật ký", fmt(a.events)],
        ]}
      />
    );
  return n === 20 ? (
    <Card heading="Tài khoản hệ thống">
      <Table
        cols={["Tên hiển thị", "Vai trò", "Đơn vị", "Trạng thái"]}
        items={data.map((x) => [
          x.display_name,
          x.role,
          x.unit,
          x.active ? "Hoạt động" : "Đã khóa",
        ])}
      />
    </Card>
  ) : (
    <Card heading={a.manifest_uri + " · " + a.status}>
      <p>SHA-256 · {a.digest}</p>
      <Table
        cols={["Nguồn", "Tệp kết quả", "SHA-256 (12 ký tự đầu)"]}
        items={Object.entries(a.manifest).map(([k, x]) => [
          k,
          x[1].split("/").at(-1)!,
          x[2].slice(0, 12),
        ])}
      />
    </Card>
  );
}
type Page = { n: number; sk?: string };
function History({ n, sk }: Page) {
  const router = useRouter();
  const [query, search] = useState(""),
    [offset, move] = useState(0);
  const q = n === 14 ? sk || "" : query;
  const { data, error } = useData<{ total: number; items: Metric[] }>(
    "/history-summary?" +
      new URLSearchParams({
        q,
        overdue: String(n === 15),
        offset: String(offset),
      }),
  );
  const r = data?.items[0];
  if (n === 14)
    return (
      <>
        <Card heading={"Tín dụng đã ghi nhận · HC-" + sk}>
          {r ? (
            <div className="pair">
              <Info
                list={[
                  "Khoản đang mở",
                  fmt(r.active),
                  "Khoản đã đóng",
                  fmt(r.closed),
                  "Dư nợ ghi nhận",
                  money(r.debt),
                  "Số tiền quá hạn",
                  money(r.overdue),
                  "Số ngày quá hạn tối đa tại Bureau",
                  fmt(r.dpd),
                ]}
              />
              <Info
                list={[
                  "Bản ghi trả góp",
                  fmt(r.records),
                  "Lần trả trễ",
                  fmt(r.late_count),
                  "Lâu nhất (ngày)",
                  fmt(r.late_max),
                  "Hồ sơ từng được duyệt",
                  fmt(r.approved),
                  "Hồ sơ từng bị từ chối",
                  fmt(r.refused),
                ]}
              />
            </div>
          ) : (
            <p>
              {error ||
                (data
                  ? "Không có hồ sơ tương ứng trong NB01."
                  : "Đang tải lịch sử…")}
            </p>
          )}
          <p>
            Nguồn · Bureau, Installments và Previous Application tại thời điểm
            lập hồ sơ. Chưa có lịch thanh toán sau giải ngân.
          </p>
        </Card>
        <a className="btn" href="/loans">
          Xem danh mục
        </a>
      </>
    );
  return (
    <>
      <Card
        heading={
          n === 15
            ? "Khách hàng có khoản quá hạn tại Bureau"
            : "Dư nợ theo khách hàng"
        }
      >
        <p>
          Nguồn · NB01, dữ liệu lịch sử tại thời điểm lập hồ sơ. Các khoản vay
          mới trong ứng dụng chưa được giải ngân.
        </p>
        <div className="filters search">
          <label>
            Mã khách hàng
            <input
              value={query}
              type="search"
              placeholder="Nhập mã 6 chữ số"
              inputMode="numeric"
              onChange={(e) => {
                move(0);
                search(e.target.value.replace(/\D/g, "").slice(0, 6));
              }}
            />
          </label>
        </div>
        {data?.items.length ? (
          <Table
            cols={[
              "Khách hàng",
              "Đang mở",
              "Đã đóng",
              "Dư nợ",
              "Tiền quá hạn",
              "Trễ tối đa (ngày)",
            ]}
            items={data.items.map((x) => [
              "HC-" + x.sk,
              fmt(x.active),
              fmt(x.closed),
              money(x.debt),
              money(x.overdue),
              fmt(x.dpd),
            ])}
            onRow={(i) => router.push(path(14, String(data.items[i].sk)))}
          />
        ) : (
          <p>
            {error || (data ? "Không có hồ sơ phù hợp." : "Đang tải lịch sử…")}
          </p>
        )}
        <div className="actions pager">
          <span>
            {fmt(data?.total)} hồ sơ · Trang {offset / 10 + 1}
          </span>
          <button
            className="btn"
            disabled={!offset}
            onClick={() => move(offset - 10)}
          >
            Trang trước
          </button>
          <button
            className="btn"
            disabled={!data || offset + 10 >= data.total}
            onClick={() => move(offset + 10)}
          >
            Trang tiếp
          </button>
        </div>
      </Card>
      <details>
        <summary>Xem ví dụ giao dịch mô phỏng</summary>
        <Illustration n={n} />
      </details>
    </>
  );
}
function Core({ n, sk }: Page) {
  const router = useRouter();
  const { data, error } = useData<{ items: Metric[]; schedule?: Metric[] }>(
    path(n, sk),
  );
  if (!data) return <p role="status">{error || "Đang kiểm tra…"}</p>;
  if (!data.items.length)
    return n === 14 && sk === "2068" ? (
      <Illustration n={14} />
    ) : (
      <History n={n} sk={sk} />
    );
  return (
    <>
      <Card heading={n === 14 ? "Thông tin giải ngân" : "Tối đa 100 bản ghi"}>
        <Table
          cols={[
            "Mã khoản vay",
            "Vốn",
            "Đơn vị",
            "Dư nợ",
            "Ngày trễ",
            "Trạng thái",
          ]}
          items={data.items.map((x) => [
            x.core_ref,
            money(x.principal),
            "VND",
            money(x.outstanding),
            fmt(x.dpd),
            x.status,
          ])}
          onRow={
            n === 14
              ? undefined
              : (i) => router.push(path(14, String(data.items[i].sk_id_curr)))
          }
        />
      </Card>
      {n === 14 && (
        <Card heading="Lịch thanh toán">
          {data.schedule?.length ? (
            <Table
              cols={["Ngày hạn", "Gốc", "Lãi"]}
              items={data.schedule.map((x) => [
                x.due_on,
                money(x.due_principal),
                money(x.due_interest),
              ])}
            />
          ) : (
            <p>Chưa có lịch trả.</p>
          )}
        </Card>
      )}
    </>
  );
}
export function Dashboard({ n, sk }: Page) {
  const user = useUser();
  if (n === 16 && user.role === "MANAGER")
    return (
      <>
        <Directory n={8} overview />
        <details>
          <summary>Phân bố khuyến nghị toàn chi nhánh</summary>
          <Reports n={16} />
        </details>
      </>
    );
  if (n >= 17)
    return (
      <>
        {n >= 20 ? <System n={n} /> : <Reports n={n} />}
        <details>
          <summary>Xem minh họa bằng số liệu mẫu</summary>
          <Illustration n={n} />
        </details>
      </>
    );
  return n === 16 ? <Reports n={16} /> : <Core n={n} sk={sk} />;
}
