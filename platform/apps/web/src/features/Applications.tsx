import { money, dong, original } from "@/lib/currency";
import { useRouter } from "next/navigation";
import { FeatureInputs } from "./FeatureInputs";
import { useState, useRef } from "react";
import { api, label, fmt, pct } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Note, Table, Info } from "@/components/UI";

type Preview = RecordData & {
  sk: number;
  split: string;
  columns: Record<string, string | number | null>;
  warning?: string;
};
type RecordData = {
  workflow_id: number;
  reference: string;
  inputs: Record<string, number>;
  prediction: {
    pd: number;
    history_source?: string;
    history_groups?: string[];
    term?: {
      term_point: number;
      term_lower: number;
      term_upper: number;
      feasible_probability_mass: number;
      term_support_ok: boolean;
    };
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
  NB04_MMR: "Phương án được đề xuất sau khi so sánh các kỳ hạn khả thi.",
  TERM_SUPPORT: "Dữ liệu lịch sử chưa đủ hỗ trợ kỳ hạn này.",
  TERM_MASS: "Xác suất kỳ hạn khả thi dưới 80%.",
  TERM_PAYMENT: "Kỳ hạn và khoản trả không phù hợp với các kịch bản lãi suất.",
  OUTSIDE_SUPPORT: "Hồ sơ nằm ngoài vùng dữ liệu có đủ mẫu so sánh.",
  PRICING_SUPPORT: "Không đủ dữ liệu khi thay đổi giá khoản vay.",
  FIXED_TERM_MMR:
    "Chọn mức có tổn thất cơ hội lớn nhất thấp nhất trong các phương án đủ dữ liệu.",
};
const fields = [
  ["credit", "Số tiền đề nghị"],
  ["income", "Thu nhập năm"],
  ["goods", "Giá trị hàng hóa"],
  ["payment", "Khoản trả mỗi tháng"],
];
export function Applications() {
  const router = useRouter();

  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  const key = useRef("");
  const [query, search] = useState("");
  const [dirty, mark] = useState(false);
  const catalog = useData<{ id: number; split: string }[]>(
    "/applications/catalog?q=" + query,
  );
  const selected = query.length === 6;
  const { data: preview, error: previewError } = useData<Preview>(
    selected ? "/applications/catalog/" + query : "/applications/catalog?q=",
  );
  const current =
    selected && preview?.sk === Number(query) ? preview : undefined;
  function changeId(id: string) {
    key.current = "";
    fail("");
    mark(false);
    search(id);
  }

  return (
    <div className="stack">
      <Card heading="Thông tin khách hàng">
        <label>
          Tra cứu mã khách hàng
          <input
            type="search"
            inputMode="numeric"
            placeholder="Nhập mã 6 chữ số"
            value={query}
            disabled={busy}
            onChange={(e) =>
              changeId(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
            }
          />
        </label>
        {!selected && (
          <div className="actions" style={{ marginTop: 12 }}>
            {catalog.data?.slice(0, 6).map((x) => (
              <button
                className="btn"
                key={x.id}
                onClick={() => changeId(String(x.id))}
              >
                HC-{x.id}
              </button>
            ))}
            {catalog.data?.length === 0 && <p>Không tìm thấy mã phù hợp.</p>}
            {catalog.error && <p role="alert">{catalog.error}</p>}
          </div>
        )}
        {query && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => changeId("")}
          >
            Nhập thủ công
          </button>
        )}
        <p role="status">
          {selected
            ? previewError ||
              current?.warning ||
              (current
                ? "HC-" +
                  query +
                  " · " +
                  (dirty
                    ? "Đã chỉnh sửa, hãy chạy lại khi lưu."
                    : "Đã điền và phân tích. Chưa lưu hồ sơ mới.")
                : "Đang ghép lịch sử và dự báo…")
            : "Chọn một mã để tự điền và dự báo. Để trống nếu nhập thủ công. Đổi mã sẽ thay thế nội dung đang nhập."}
        </p>
      </Card>
      {current?.prediction && !dirty && <Results result={current} />}
      {(!selected || current) && (
        <Card
          heading={
            current
              ? "Thông tin đã điền · " + current.reference
              : "Dự báo rủi ro và khuyến nghị khoản vay"
          }
        >
          <p>
            Nhập số tiền bằng VND. Hệ thống ước tính kỳ hạn từ số tiền đề nghị
            và khoản trả hằng tháng.
          </p>
          <form
            key={current?.sk ?? "manual"}
            onChange={(e) => {
              if (!(
                e.target instanceof HTMLInputElement &&
                e.target.type === "search"
              )) {
                key.current = "";
                mark(true);
              }
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!e.currentTarget.querySelector("[data-schema-ready]")) {
                fail("Chưa tải được biểu mẫu. Vui lòng thử lại.");
                return;
              }
              const values = new FormData(e.currentTarget);
              const body: Record<string, unknown> = {};
              const features: Record<string, string | number> = {};
              for (const [k, x] of values) {
                if (k === "historyMode" || k === "rawHistory") continue;
                if (k.startsWith("feature:")) {
                  if (x !== "")
                    features[k.slice(8)] =
                      e.currentTarget.elements.namedItem(k) instanceof
                      HTMLSelectElement
                        ? String(x)
                        : Number(x);
                } else
                  body[k] = k === "reference" ? x : x === "" ? null : Number(x);
              }
              for (const [k] of fields)
                if (typeof body[k] === "number")
                  body[k] = original(Number(body[k]));
              body.features = features;
              set(true);
              fail("");
              key.current ||= crypto.randomUUID();
              try {
                if (values.get("historyMode") === "empty")
                  body.no_history = true;
                if (values.get("historyMode") === "raw") {
                  const file = values.get("rawHistory") as File;
                  if (file.size > 8000000)
                    throw Error("Giới hạn 8 MB cho giao dịch gốc.");
                  const raw = JSON.parse(await file.text());
                  if (!raw || typeof raw !== "object" || Array.isArray(raw))
                    throw Error("Tệp phải chứa 6 bảng giao dịch.");
                  body.history = raw;
                }
                const r = await api<RecordData>("/applications", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": key.current,
                  },
                  body: JSON.stringify(body),
                });
                router.push("/cases/" + r.workflow_id + "/analysis");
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
                  defaultValue={current?.reference}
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
                    defaultValue={dong(current?.inputs[k])}
                    required
                    min={10}
                    step="1"
                    max={1e15}
                  />
                </label>
              ))}
            </fieldset>
            <details>
              <summary>Điểm nguồn ngoài (tùy chọn)</summary>
              <div className="fields">
                {[1, 2, 3].map((i) => (
                  <label key={i}>
                    Điểm tín dụng nguồn {i} (0–1)
                    <input
                      disabled={busy}
                      type="number"
                      name={"ext" + i}
                      defaultValue={current?.inputs["ext" + i] ?? ""}
                      min="0"
                      max="1"
                      step="any"
                    />
                  </label>
                ))}
              </div>
            </details>
            <FeatureInputs
              busy={busy}
              initial={current?.columns}
              sk={current?.sk}
            />

            {error && <p role="alert">{error}</p>}
            <button className="btn primary" disabled={busy}>
              {busy ? "Đang phân tích…" : "Lưu và dự báo"}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}
function Results({ result }: { result: RecordData }) {
  const p = result.prediction;
  return (
    <>
      {" "}
      {result && p && (
        <>
          <Card heading={"Kết quả · " + result.reference}>
            <div className="fields">
              <Info
                list={[
                  "Kỳ hạn ước tính",
                  fmt(p.term?.term_point ?? result.inputs.periods) + " tháng",
                  "Khoảng dự báo 90%",
                  p.term
                    ? p.term.term_lower + " – " + p.term.term_upper + " tháng"
                    : "—",
                  "Xác suất kỳ hạn khả thi",
                  p.term ? pct(p.term.feasible_probability_mass) : "—",
                  "Xác suất vỡ nợ",
                  pct(p.pd),
                  "Khuyến nghị",
                  label(p.action),
                  "Vốn khuyến nghị",
                  money(p.recommended),
                  "Số kịch bản",
                  fmt(p.scenarios),
                  "Nguồn lịch sử",
                  (
                    {
                      RAW_CUSTOMER: "Giao dịch từ tệp",
                      RAW_NB01: "Lịch sử giao dịch",
                      NB01_SNAPSHOT: "Lịch sử đã tổng hợp",
                      NO_HISTORY: "Chưa có giao dịch",
                      UNKNOWN: "Chưa có thông tin",
                    } as Record<string, string>
                  )[p.history_source || ""] || "Phiên bản trước",
                  "Thông tin đã có",
                  p.features + " / " + p.total,
                ]}
              />
              <Info
                list={fields.flatMap(([k, t]) => [t, money(result.inputs[k])])}
              />
            </div>
            <Note
              heading={
                p.action === "REVIEW"
                  ? "Cần thẩm định thủ công"
                  : p.term
                    ? "Kết quả ước tính"
                    : "Kỳ hạn nhập tay"
              }
            >
              {reasons[p.reason]} Cần thẩm định trước khi phê duyệt.
            </Note>
          </Card>
          {p.alternatives.length > 0 && (
            <Card heading="So sánh phương án">
              <Table
                cols={["Tỷ lệ", "Số tiền", "Tổn thất cơ hội tối đa", "Độ phủ"]}
                items={p.alternatives.map((x) => [
                  x.percent + "%",
                  money((result.inputs.credit * x.percent) / 100),
                  money(x.regret),
                  x.regret === null ? "Thiếu dữ liệu" : "Đủ so sánh",
                ])}
              />
            </Card>
          )}
        </>
      )}
    </>
  );
}
