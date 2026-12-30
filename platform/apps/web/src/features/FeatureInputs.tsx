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
  NAME_TYPE_SUITE: "Người đi cùng",
  NAME_FAMILY_STATUS: "Tình trạng hôn nhân",
  CODE_GENDER: "Giới tính",
  REGION_POPULATION_RELATIVE: "Tỷ trọng dân số khu vực",
  DAYS_REGISTRATION: "Ngày thay đổi đăng ký cư trú (số âm)",
  DAYS_ID_PUBLISH: "Ngày cấp giấy tờ (số âm)",
  OWN_CAR_AGE: "Tuổi xe (năm)",
  FLAG_MOBIL: "Có số di động",
  FLAG_EMP_PHONE: "Có số liên hệ tại nơi làm việc",
  FLAG_WORK_PHONE: "Có điện thoại cơ quan",
  FLAG_CONT_MOBILE: "Có thể liên lạc qua di động",
  FLAG_PHONE: "Có điện thoại cố định",
  FLAG_EMAIL: "Có email",
  REGION_RATING_CLIENT: "Xếp hạng khu vực",
  REGION_RATING_CLIENT_W_CITY: "Xếp hạng khu vực theo thành phố",
  WEEKDAY_APPR_PROCESS_START: "Thứ nộp hồ sơ",
  HOUR_APPR_PROCESS_START: "Giờ nộp hồ sơ",
  REG_REGION_NOT_LIVE_REGION: "Khác vùng đăng ký và sinh sống",
  REG_REGION_NOT_WORK_REGION: "Khác vùng đăng ký và làm việc",
  LIVE_REGION_NOT_WORK_REGION: "Khác vùng sinh sống và làm việc",
  REG_CITY_NOT_LIVE_CITY: "Khác thành phố đăng ký và sinh sống",
  REG_CITY_NOT_WORK_CITY: "Khác thành phố đăng ký và làm việc",
  LIVE_CITY_NOT_WORK_CITY: "Khác thành phố sinh sống và làm việc",
  ORGANIZATION_TYPE: "Loại hình tổ chức",
  FONDKAPREMONT_MODE: "Quỹ sửa chữa",
  HOUSETYPE_MODE: "Loại nhà",
  TOTALAREA_MODE: "Tổng diện tích",
  WALLSMATERIAL_MODE: "Vật liệu tường",
  EMERGENCYSTATE_MODE: "Tình trạng khẩn cấp của tòa nhà",
  DAYS_LAST_PHONE_CHANGE: "Ngày đổi điện thoại gần nhất (số âm)",
  OBS_30_CNT_SOCIAL_CIRCLE:
    "Số người có khoản vay quá hạn 30 ngày trong nhóm quen biết",
  OBS_60_CNT_SOCIAL_CIRCLE:
    "Số người có khoản vay quá hạn 60 ngày trong nhóm quen biết",
  DEF_30_CNT_SOCIAL_CIRCLE:
    "Số người mất khả năng trả nợ sau 30 ngày trong nhóm quen biết",
  DEF_60_CNT_SOCIAL_CIRCLE:
    "Số người mất khả năng trả nợ sau 60 ngày trong nhóm quen biết",
  AMT_CREDIT: "Số tiền vay",
  AMT_GOODS_PRICE: "Giá trị hàng hóa",
  AMT_ANNUITY: "Khoản trả mỗi kỳ",
  AMT_INCOME_TOTAL: "Thu nhập",
  EXT_SOURCE_1: "Điểm tín dụng nguồn 1",
  EXT_SOURCE_2: "Điểm tín dụng nguồn 2",
  EXT_SOURCE_3: "Điểm tín dụng nguồn 3",
};
for (const [key, name] of Object.entries({
  APARTMENTS: "Số căn hộ",
  BASEMENTAREA: "Diện tích tầng hầm",
  YEARS_BEGINEXPLUATATION: "Thời gian sử dụng",
  YEARS_BUILD: "Tuổi công trình",
  COMMONAREA: "Diện tích chung",
  ELEVATORS: "Số thang máy",
  ENTRANCES: "Số lối vào",
  FLOORSMAX: "Số tầng tối đa",
  FLOORSMIN: "Số tầng tối thiểu",
  LANDAREA: "Diện tích đất",
  LIVINGAPARTMENTS: "Số căn hộ để ở",
  LIVINGAREA: "Diện tích ở",
  NONLIVINGAPARTMENTS: "Số căn hộ ngoài mục đích ở",
  NONLIVINGAREA: "Diện tích ngoài mục đích ở",
})) {
  for (const [suffix, kind] of Object.entries({
    AVG: "trung bình",
    MODE: "phổ biến nhất",
    MEDI: "trung vị",
  }))
    labels[key + "_" + suffix] = name + " · " + kind;
}
for (let i = 2; i <= 21; i++)
  labels["FLAG_DOCUMENT_" + i] = "Có giấy tờ loại " + i;
for (const [key, name] of Object.entries({
  HOUR: "giờ",
  DAY: "ngày",
  WEEK: "tuần",
  MON: "tháng",
  QRT: "quý",
  YEAR: "năm",
}))
  labels["AMT_REQ_CREDIT_BUREAU_" + key] =
    "Số lượt tra cứu tín dụng theo " + name;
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
        <p role="status">{error || "Đang tải biểu mẫu…"}</p>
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
      <h3>Thông tin bổ sung</h3>
      <p>
        Nhập theo nhóm hoặc tải lên một hồ sơ JSON. Bỏ trống thông tin chưa
        biết. Số tiền trong tệp tính theo nghìn đồng.
      </p>
      <div className="fields">
        <label>
          Nhập hồ sơ từ tệp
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
                  throw Error("Cần một hồ sơ có đủ bốn số tiền hợp lệ.");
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
                      throw Error(
                        "Giá trị không hợp lệ ở " + (labels[k] || "hồ sơ"),
                      );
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
                    " trường. Chọn nguồn lịch sử bên dưới để bổ sung thông tin.",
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
            placeholder="VD: Sở hữu nhà đất"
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
        <h3>Lịch sử tín dụng</h3>
        <label>
          Nguồn lịch sử
          <select
            name="historyMode"
            value={source}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="unknown">Chưa có thông tin</option>
            <option value="id">Tra cứu theo mã khách hàng</option>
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
            <small>Tệp gồm 6 bảng giao dịch, tối đa 20.000 dòng và 8 MB.</small>
          </>
        )}
        {source === "unknown" && (
          <small>Các trường lịch sử sẽ được giữ trống.</small>
        )}
      </section>
      {groups.map((title, i) => {
        const list = keys.filter((k) => group(k) === i);
        const match = (k: string) =>
          (labels[k] || "").toLowerCase().includes(search.trim().toLowerCase());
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
                    {labels[k] || "Thông tin bổ sung"}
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
    </fieldset>
  );
}
