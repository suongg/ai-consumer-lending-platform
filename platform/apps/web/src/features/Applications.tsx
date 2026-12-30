import { useState, useRef } from "react";
import { api, label, fmt, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Note, Table, Info } from "@/components/UI";
import { useUser } from "@/components/Session";

type RecordData = {
  reference: string;
  inputs: Record<string, number>;
  prediction: {
    pd: number;
    features: number;
    total: number;
    scenarios: number;
    action: string;
    reason: string;
    recommended: number | null;
    alternatives: { percent: number; regret: number | null }[];
  };
};
const reasons: Record<string, string> = {
  TERM_PAYMENT: "Kỳ hạn và khoản trả không phù hợp với các kịch bản lãi suất.",
  OUTSIDE_SUPPORT: "Hồ sơ nằm ngoài vùng dữ liệu Dev có đủ mẫu so sánh.",
  PRICING_SUPPORT: "Không đủ dữ liệu khi thay đổi giá khoản vay.",
  FIXED_TERM_MMR:
    "Chọn mức có tổn thất cơ hội lớn nhất thấp nhất trong các phương án đủ dữ liệu.",
};
const fields = [
  ["credit", "Số tiền đề nghị"],
  ["income", "Thu nhập năm"],
  ["goods", "Giá trị hàng hóa"],
  ["payment", "Khoản trả mỗi tháng"],
  ["periods", "Kỳ hạn (tháng)"],
];
export function Applications() {
  const officer = useUser().role === "OFFICER";
  const [mode, view] = useState<"list" | "create" | "result">("list");
  const [result, show] = useState<RecordData | null>(null);
  const [error, fail] = useState(""),
    [busy, set] = useState(false),
    [revision, refresh] = useState(0);
  const key = useRef("");
  const { data, error: loadError } = useData<RecordData[]>(
    "/applications?v=" + revision,
  );
  const p = result?.prediction;
  return (
    <div className="stack">
      <div className="actions">
        {officer && (
          <button
            className="btn primary"
            onClick={() => {
              view("create");
              fail("");
              key.current = "";
            }}
          >
            + Tạo hồ sơ mới
          </button>
        )}
        <button className="btn" onClick={() => view("list")}>
          Hồ sơ đã dự báo
        </button>
      </div>
      {mode === "create" && (
        <Card heading="Dự báo rủi ro và khuyến nghị khoản vay">
          <p>
            Nhập mã ẩn danh và số tiền theo đơn vị Home Credit (HC_UNIT). Không
            dùng tên thật, CCCD hay số tiền VND.
          </p>
          <form
            onChange={() => (key.current = "")}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const values = new FormData(e.currentTarget);
              const body = Object.fromEntries(
                [...values].map(([k, x]) => [
                  k,
                  k === "reference" ? x : x === "" ? null : Number(x),
                ]),
              );
              set(true);
              fail("");
              key.current ||= crypto.randomUUID();
              try {
                const r = await api<RecordData>("/applications", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": key.current,
                  },
                  body: JSON.stringify(body),
                });
                show(r);
                view("result");
                refresh((v) => v + 1);
              } catch (e) {
                fail((e as Error).message);
              } finally {
                set(false);
              }
            }}
          >
            <fieldset
              disabled={busy}
              className="fields"
              style={{ border: 0, padding: 0, minWidth: 0 }}
            >
              <label>
                Mã khách hàng
                <input
                  name="reference"
                  placeholder="VD: KH001"
                  required
                  pattern="[a-zA-Z0-9_\\-]{3,40}"
                  title="3–40 ký tự chữ, số, gạch dưới hoặc gạch ngang"
                />
              </label>
              {fields.map(([k, t]) => (
                <label key={k}>
                  {t}
                  <input
                    type="number"
                    name={k}
                    required
                    min={k === "periods" ? 1 : 0.01}
                    step={k === "periods" ? 1 : 0.01}
                    max={k === "periods" ? 480 : 1e12}
                  />
                </label>
              ))}
            </fieldset>
            <details>
              <summary>Điểm nguồn ngoài (tùy chọn)</summary>
              <div className="fields">
                {[1, 2, 3].map((i) => (
                  <label key={i}>
                    EXT_SOURCE_{i} (0–1)
                    <input
                      disabled={busy}
                      type="number"
                      name={"ext" + i}
                      min="0"
                      max="1"
                      step="any"
                    />
                  </label>
                ))}
              </div>
            </details>
            <Note heading="Chỉ dùng để nghiên cứu">
              LightGBM sử dụng các trường đã nhập và để thiếu các trường còn
              lại. Chưa kiểm định độ chính xác trên biểu mẫu rút gọn.
            </Note>
            {error && <p role="alert">{error}</p>}
            <button className="btn primary" disabled={busy}>
              {busy ? "Đang phân tích…" : "Lưu và dự báo"}
            </button>
          </form>
        </Card>
      )}
      {mode === "list" && (
        <Card heading="100 hồ sơ mới nhất · INFERENCE">
          {!data ? (
            <p>{loadError || "Đang tải…"}</p>
          ) : !data.length ? (
            <p>Chưa có hồ sơ mới. Dữ liệu notebook được lưu riêng.</p>
          ) : (
            <Table
              cols={[
                "Mã",
                "Vốn đề nghị",
                "Rủi ro PD",
                "Vốn khuyến nghị",
                "Phương án",
              ]}
              items={data.map((r) => [
                r.reference,
                fmt(r.inputs.credit),
                pct(r.prediction.pd),
                fmt(r.prediction.recommended),
                label(r.prediction.action),
              ])}
              onRow={(i) => {
                show(data[i]);
                view("result");
              }}
            />
          )}
        </Card>
      )}
      {mode === "result" && result && p && (
        <>
          <Card heading={"Kết quả · " + result.reference}>
            <div className="fields">
              <Info
                list={[
                  "PD ước tính",
                  pct(p.pd),
                  "Khuyến nghị",
                  label(p.action),
                  "Vốn khuyến nghị",
                  fmt(p.recommended),
                  "Số kịch bản",
                  fmt(p.scenarios),
                  "Đặc trưng có giá trị",
                  p.features + " / " + p.total,
                ]}
              />
              <Info
                list={fields.flatMap(([k, t]) => [t, fmt(result.inputs[k])])}
              />
            </div>
            <Note
              heading={
                p.action === "REVIEW"
                  ? "Cần thẩm định thủ công"
                  : "Khuyến nghị thử nghiệm · Kỳ hạn cố định"
              }
            >
              {reasons[p.reason]} Mô hình thiếu nhiều đặc trưng so với tập huấn
              luyện. Không sử dụng làm quyết định tín dụng.
            </Note>
          </Card>
          {p.alternatives.length > 0 && (
            <Card heading="So sánh phương án · NB04 điều chỉnh">
              <Table
                cols={["Tỷ lệ", "Số tiền", "Regret tối đa", "Độ phủ"]}
                items={p.alternatives.map((x) => [
                  x.percent + "%",
                  fmt((result.inputs.credit * x.percent) / 100),
                  fmt(x.regret),
                  x.regret === null ? "Thiếu dữ liệu" : "Đủ so sánh",
                ])}
              />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
