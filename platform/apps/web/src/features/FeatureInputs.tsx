import { dong } from "@/lib/currency";
import { useState } from "react";
import { useData } from "@/lib/api/useData";

type Schema = {
  columns: string[];
  history: string[];
  sources: Record<string, string>;
  categories: Record<string, string[]>;
  base: Record<string, string>;
  derived: string[];
};
const labels: Record<string, string> = {
  DAYS_BIRTH: "Ngày sinh so với ngày nộp (số âm)",
  DAYS_EMPLOYED: "Ngày bắt đầu làm việc (số âm)",
  CNT_CHILDREN: "Số con",
  CNT_FAM_MEMBERS: "Thành viên gia đình",
  NAME_INCOME_TYPE: "Nguồn thu nhập",
  OCCUPATION_TYPE: "Nghề nghiệp",
  NAME_EDUCATION_TYPE: "Học vấn",
  NAME_HOUSING_TYPE: "Nhà ở",
  FLAG_OWN_CAR: "Sở hữu xe",
  FLAG_OWN_REALTY: "Sở hữu nhà đất",
};
export function FeatureInputs({
  busy,
  initial,
  sk,
}: {
  busy: boolean;
  initial?: Record<string, string | number | null>;
  sk?: number;
}) {
  const { data, error } = useData<Schema>("/applications/schema");
  const [source, choose] = useState(sk ? "id" : "unknown");
  const [search, filter] = useState(""),
    [status, set] = useState(""),
    [invalid, block] = useState(false);
  if (!data)
    return (
      <fieldset>
        <p role="status">{error || "Đang tải cấu trúc NB01…"}</p>
      </fieldset>
    );
  const groups = [
    "Thông tin khách hàng",
    "Nhà ở và khu vực",
    "Giấy tờ và tra cứu tín dụng",
  ];
  const group = (k: string) =>
    /^FLAG_DOCUMENT|^AMT_REQ/.test(k)
      ? 2
      : /_AVG$|_MODE$|_MEDI$|REGION|CITY/.test(k)
        ? 1
        : 0;
  const keys = data.columns.filter(
    (k) =>
      !data.history.includes(k) &&
      !data.derived.includes(k) &&
      !(k in data.base),
  );
  return (
    <fieldset
      disabled={busy}
      style={{ border: 0, minWidth: 0, padding: 0, margin: 0 }}
      className="stack"
    >
      <input type="hidden" data-schema-ready="true" />
      <h3>Đặc trưng bổ sung · NB01</h3>
      <p>
        Nhập theo nhóm hoặc chọn tệp JSON một dòng có tên cột NB01. Tệp chỉ được
        đọc trong trình duyệt. Bỏ trống trường chưa biết. Hệ thống bỏ qua các
        biến lịch sử tính sẵn trong tệp này.
      </p>
      <div className="fields">
        <label>
          Nhập JSON từ NB01
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0],
                form = e.target.form;
              if (!file || !form) return;
              const input = e.target;
              try {
                if (file.size > 150000)
                  throw Error("Tệp quá lớn. Chỉ chọn một hồ sơ.");
                const row = JSON.parse(await file.text());
                if (
                  !row ||
                  typeof row !== "object" ||
                  Array.isArray(row) ||
                  ![
                    "AMT_CREDIT",
                    "AMT_GOODS_PRICE",
                    "AMT_INCOME_TOTAL",
                    "AMT_ANNUITY",
                  ].every((k) => Number.isFinite(row[k]) && row[k] > 0)
                )
                  throw Error("Cần một dòng NB01 có đủ bốn số tiền hợp lệ.");
                const updates = [...keys, ...Object.keys(data.base)].map(
                  (k) => {
                    let v = row[k];
                    if (
                      v === "XNA" ||
                      (k === "NAME_FAMILY_STATUS" && v === "Unknown")
                    )
                      v = null;
                    if (
                      v != null &&
                      (data.categories[k]
                        ? !data.categories[k].includes(v)
                        : !Number.isFinite(v))
                    )
                      throw Error("Giá trị không hợp lệ ở " + k);
                    return [
                      form.elements.namedItem(
                        data.base[k] || "feature:" + k,
                      ) as HTMLInputElement,
                      v == null
                        ? ""
                        : String(
                            ["credit", "income", "goods", "payment"].includes(
                              data.base[k],
                            )
                              ? dong(v)
                              : v,
                          ),
                    ] as const;
                  },
                );
                for (const [field, v] of updates) field.value = v;
                choose("unknown");
                set(
                  "Đã nhập " +
                    updates.filter(([, v]) => v !== "").length +
                    " trường. Chọn nguồn lịch sử bên dưới để bổ sung 72 biến.",
                );
                block(false);
              } catch (err) {
                input.value = "";
                set((err as Error).message);
                block(true);
              }
            }}
          />
        </label>
        <label>
          Tìm tên trường
          <input
            type="search"
            placeholder="VD: DAYS_BIRTH"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        </label>
      </div>
      {status && <p role={invalid ? "alert" : "status"}>{status}</p>}
      <section
        className="stack"
        style={{ background: "#f1f6ff", borderRadius: 14, padding: 16 }}
      >
        <h3>Lịch sử tín dụng · 72 đặc trưng tự động</h3>
        <label>
          Nguồn lịch sử
          <select
            name="historyMode"
            value={source}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="unknown">Chưa có thông tin</option>
            <option value="id">Tra cứu theo SK_ID_CURR</option>
            <option value="raw">Giao dịch gốc của một khách hàng</option>
            <option value="empty">Đã xác nhận chưa có giao dịch</option>
          </select>
        </label>
        {source === "id" && (
          <label>
            Mã lịch sử Home Credit
            <input
              name="history_id"
              defaultValue={sk}
              type="number"
              min="1"
              max="2147483647"
              required
              placeholder="VD: 100992"
            />
            <small>Chỉ dùng mã của chính hồ sơ đang nhập.</small>
          </label>
        )}
        {source === "raw" && (
          <>
            <label>
              JSON giao dịch gốc
              <input name="rawHistory" type="file" accept=".json" required />
            </label>
            <details>
              <summary>Cấu trúc 6 bảng nguồn</summary>
              <p>
                Mỗi khóa chứa một mảng giao dịch. Dùng [] nếu bảng không có bản
                ghi. Tối đa 20.000 dòng, 8 MB.
              </p>
              {Object.entries(data.sources).map(([key, fields]) => (
                <p key={key} style={{ overflowWrap: "anywhere" }}>
                  <strong>{key}</strong> · {fields}
                </p>
              ))}
            </details>
          </>
        )}
        {source === "unknown" && (
          <small>Các trường lịch sử sẽ được giữ trống.</small>
        )}
      </section>
      {groups.map((title, i) => {
        const list = keys.filter((k) => group(k) === i);
        const match = (k: string) =>
          (k + " " + (labels[k] || ""))
            .toLowerCase()
            .includes(search.trim().toLowerCase());
        return (
          <details
            key={title}
            open={search ? list.some(match) : undefined}
            hidden={!list.some(match)}
          >
            <summary>
              {title} · {list.filter(match).length}
            </summary>
            <div className="fields">
              {list.map((k) => (
                <div
                  key={k}
                  hidden={!match(k)}
                  style={{ minWidth: 0, overflowWrap: "anywhere" }}
                >
                  <label>
                    {labels[k] || k}
                    {labels[k] && <small>{k}</small>}
                    {data.categories[k] ? (
                      <select
                        name={"feature:" + k}
                        defaultValue={initial?.[k] ?? ""}
                      >
                        <option value="">Chưa có</option>
                        {data.categories[k].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        name={"feature:" + k}
                        defaultValue={initial?.[k] ?? ""}
                        step="any"
                        placeholder="Chưa có"
                      />
                    )}
                  </label>
                </div>
              ))}
            </div>
          </details>
        );
      })}
      <details>
        <summary>{data.derived.length} biến do hệ thống tính lại</summary>
        <p>{data.derived.join(" · ")}</p>
      </details>
    </fieldset>
  );
}
