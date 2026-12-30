import { useState } from "react";
import { useData } from "@/lib/api/useData";

type Schema = {
  columns: string[];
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
export function FeatureInputs({ busy }: { busy: boolean }) {
  const { data, error } = useData<Schema>("/applications/schema");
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
    "Lịch sử tín dụng · NB01",
  ];
  const group = (k: string) =>
    data.columns.indexOf(k) >= 126
      ? 3
      : /^FLAG_DOCUMENT|^AMT_REQ/.test(k)
        ? 2
        : /_AVG$|_MODE$|_MEDI$|REGION|CITY/.test(k)
          ? 1
          : 0;
  const keys = data.columns.filter(
    (k) => !data.derived.includes(k) && !(k in data.base),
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
        đọc trong trình duyệt. Bỏ trống trường chưa biết. Các biến lịch sử cần
        số liệu đã tổng hợp.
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
                      v == null ? "" : String(v),
                    ] as const;
                  },
                );
                for (const [field, v] of updates) field.value = v;
                set(
                  "Đã nhập " +
                    updates.filter(([, v]) => v !== "").length +
                    " trường. Mã định danh và nhãn gốc được bỏ qua.",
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
                      <select name={"feature:" + k}>
                        <option value="">Chưa có</option>
                        {data.categories[k].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        name={"feature:" + k}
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
