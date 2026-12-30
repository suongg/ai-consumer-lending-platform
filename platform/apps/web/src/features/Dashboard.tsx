import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmt, path, label, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Table, Note } from "@/components/UI";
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
        ["Tổng mẫu · " + split.toUpperCase(), sum("")],
        ["Giữ nguyên", sum("KEEP")],
        ["Giảm vốn", sum("REDUCE")],
        ["Cần thẩm định", sum("REVIEW")],
      ]}
    />
  );
}
function Reports({ n }: { n: number }) {
  const [split, set] = useState("test");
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
          "Nguồn NB06 · Nhập ngày " +
          new Date(r.imported_at).toLocaleDateString("vi-VN")
        }
      >
        <div className="actions">
          {["test", "dev", "all"].map((s) => (
            <button
              key={s}
              className={"btn " + (split === s ? "primary" : "")}
              onClick={() => set(s)}
            >
              {s === "all" ? "Toàn bộ" : s.toUpperCase()}
            </button>
          ))}
        </div>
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
                  fmt(x["Hợp đồng gốc"]),
                  fmt(x["Sau khuyến nghị"]),
                  fmt(x["Chênh lệch"]),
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
            <h3>Phân bố khuyến nghị · E8</h3>
            {n === 16 ? (
              rows.map((c) => (
                <div className="dist" key={c.action + c.split}>
                  <strong>
                    {c.split.toUpperCase()} · {label(c.action)}
                  </strong>
                  <progress value={c.n} max={sum} />
                  <span>
                    {fmt(c.n)} · {pct(c.n / sum)}
                  </span>
                </div>
              ))
            ) : (
              <Table
                cols={["Nhóm", "Tập", "Số hồ sơ", "Tỷ lệ trong mẫu"]}
                items={rows.map((c) => [
                  label(c.action),
                  c.split,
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
    <Card heading="Tài khoản cục bộ">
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
function Core({ n, sk }: Page) {
  const router = useRouter();
  const { data, error } = useData<{ items: Metric[]; schedule?: Metric[] }>(
    path(n, sk),
  );
  if (!data) return <p role="status">{error || "Đang kiểm tra…"}</p>;
  if (!data.items.length)
    return (
      <Note heading="Chưa có dữ liệu Core">
        Không có {n === 15 ? "cảnh báo" : "khoản vay"} tương ứng trong
        PostgreSQL. Bộ replay không chứa lịch giải ngân hoặc thu nợ.
      </Note>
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
            fmt(x.principal),
            x.unit,
            fmt(x.outstanding),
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
                fmt(x.due_principal),
                fmt(x.due_interest),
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
  return n >= 20 ? (
    <System n={n} />
  ) : n >= 16 ? (
    <Reports n={n} />
  ) : (
    <Core n={n} sk={sk} />
  );
}
