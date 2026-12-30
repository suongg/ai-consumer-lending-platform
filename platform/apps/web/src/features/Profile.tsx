import { money, dong, original } from "@/lib/currency";
import { useState } from "react";
import { Case, api, fmt, pct, label, path } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Info, Table, Note, Timeline } from "@/components/UI";
import { Stats } from "@/components/Shell";
import { useUser } from "@/components/Session";
import Link from "next/link";

const ratios = [0, 50, 60, 70, 80, 90, 100];
const accepted = (r: Case) =>
  ["APPROVED", "OFFERED", "ACCEPTED", "REFUSED"].includes(r.state);
const ratio = (r: Case) =>
  r.proposed === null
    ? null
    : Math.round((100 * Number(r.proposed)) / Number(r.principal));
const num = (x: string | number | null) => Number(x);
function Actions({
  r,
  n,
  refresh,
  choice,
}: {
  r: Case;
  n: number;
  refresh: () => void;
  choice: number | null;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [decision, decide] = useState("officer");
  const sk = String(r.sk_id_curr),
    user = useUser();
  const ops = r.allowed_actions.filter((op) =>
    n === 6
      ? op === "draft"
      : n === 9
        ? op === "propose"
        : n === 10
          ? ["claim", "return", "approve", "decline"].includes(op)
          : ["present", "accept", "later", "refuse"].includes(op),
  );
  const proposal =
    choice === null
      ? r.proposed
      : Math.round(+r.principal * choice * 100) / 10000;
  const approval = decision === "ai" ? r.proposed : r.submitted;
  if (!ops.length)
    return (
      <Card heading={n === 11 ? "Phản hồi của khách hàng" : "Bước tiếp theo"}>
        <Note heading={label(r.state)}>
          {r.response
            ? "Phản hồi đã được ghi nhận."
            : r.state === "IN_REVIEW"
              ? "Quản lý cần nhận hồ sơ để thẩm định."
              : r.state === "NEEDS_INFO"
                ? "Bổ sung ghi chú và gửi lại đề xuất."
                : r.state === "APPROVED"
                  ? "Nhân viên tín dụng mở phương án vay để tư vấn."
                  : "Xem lịch sử để kiểm tra trạng thái hồ sơ."}
        </Note>
        {r.state === "IN_REVIEW" && user.role === "MANAGER" && (
          <Link className="btn primary" href={path(10, sk)}>
            Thẩm định
          </Link>
        )}
        {accepted(r) && n !== 11 && (
          <Link className="btn primary" href={path(11, sk)}>
            Tư vấn khoản vay
          </Link>
        )}
        <Link className="btn" href={path(12, sk)}>
          Lịch sử hồ sơ
        </Link>
        {user.role === "OFFICER" && r.allowed_actions.includes("propose") && (
          <Link className="btn primary" href={path(9, sk)}>
            So sánh phương án
          </Link>
        )}
      </Card>
    );
  return (
    <Card
      heading={
        n === 10
          ? "Ghi quyết định"
          : n === 11
            ? "Phản hồi của khách hàng"
            : n === 9
              ? "Đề xuất của nhân viên"
              : "Bổ sung thông tin"
      }
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const action = (
            (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
          )?.value;
          if (!ops.includes(action) || busy) return;
          const reason = String(form.get("reason") || "").trim();
          if (!reason && ![11].includes(n) && action !== "claim") {
            fail("Vui lòng nhập lý do xử lý.");
            return;
          }
          set(true);
          fail("");
          try {
            await api("/cases/" + sk + "/commands", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "If-Match": String(r.revision),
                "Idempotency-Key": crypto.randomUUID(),
              },
              body: JSON.stringify({
                action,
                reason: reason || label(action),
                amount:
                  action === "propose" || action === "approve"
                    ? original(Number(form.get("amount")))
                    : null,
              }),
            });
            refresh();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            set(false);
          }
        }}
      >
        {n === 10 && ops.includes("approve") && (
          <div className="stack">
            {[
              ["officer", "Theo nhân viên · " + money(r.submitted)],
              ["ai", "Theo AI · " + money(r.proposed)],
              ["custom", "Điều chỉnh số tiền"],
            ].map(([k, t]) => (
              <label className="choice" key={k}>
                <input
                  type="radio"
                  name="selection"
                  value={k}
                  disabled={k === "ai" && !Number(r.proposed)}
                  checked={decision === k}
                  onChange={() => decide(k)}
                />
                {t}
              </label>
            ))}
          </div>
        )}
        {(n === 9 || ops.includes("approve")) && (
          <label>
            {n === 9 ? "Số tiền trình duyệt" : "Số tiền duyệt"} (VND)
            <input
              key={decision + "-" + choice}
              name="amount"
              type="number"
              min={n === 9 ? 0 : 1}
              max={dong(r.principal)}
              step="1"
              required
              readOnly={n === 10 && decision !== "custom"}
              defaultValue={dong(n === 9 ? proposal : approval)}
            />
          </label>
        )}
        {n === 11 ? (
          <Note
            heading={
              r.state === "APPROVED"
                ? "Tư vấn phương án đã duyệt"
                : "Khách hàng chọn phương án nào?"
            }
          >
            Khoản trả là ước tính theo tỷ lệ vốn. Chưa có lãi suất xác nhận.
          </Note>
        ) : (
          !ops.includes("claim") && (
            <label>
              {n === 10 ? "Căn cứ quyết định" : "Ghi chú và lý do"}
              <input
                name="reason"
                required
                maxLength={1000}
                defaultValue={n === 6 || n === 9 ? r.note || "" : ""}
                placeholder="Nhập lý do để lưu vào lịch sử"
              />
            </label>
          )
        )}
        {n === 9 && (
          <Note heading="Căn cứ để chuyển quản lý">
            Phương án AI đề xuất {money(r.proposed)}. Quản lý sẽ xem xét số tiền
            và lý do bạn gửi.
          </Note>
        )}
        {n === 10 && !r.submitted && (
          <p>Chưa có đề xuất cấp vốn. Có thể yêu cầu nhân viên bổ sung.</p>
        )}
        {ops.map((op, i) => (
          <button
            key={op}
            className={"btn " + (!i ? "primary" : "")}
            disabled={busy}
            value={op}
            formNoValidate={op === "return" || op === "decline"}
          >
            {label(op)}
          </button>
        ))}
        {error && <p role="alert">{error}</p>}
      </form>
    </Card>
  );
}

function Links({ r }: { r: Case }) {
  const manager = useUser().role === "MANAGER";
  const sk = String(r.sk_id_curr);
  const links =
    manager && r.state === "IN_REVIEW"
      ? [9, 10]
      : accepted(r)
        ? [12, 11]
        : r.allowed_actions.includes("propose")
          ? [6, 12, 9]
          : [7, 12];
  return (
    <div className="actions">
      {links.map((i, j) => (
        <Link
          className={"btn " + (j === links.length - 1 ? "primary" : "")}
          key={i}
          href={path(i, sk)}
        >
          {i === 11
            ? "Tư vấn khoản vay"
            : i === 6
              ? "Bổ sung"
              : i === 9
                ? "So sánh phương án"
                : i === 10
                  ? "Thẩm định"
                  : i === 7
                    ? "Xem phân tích"
                    : "Lịch sử"}
        </Link>
      ))}
    </div>
  );
}

export function Profile({ n, sk }: { n: number; sk: string }) {
  const [v, reload] = useState(0),
    [choice, select] = useState<number | null>(() => {
      if (n !== 9 || typeof window === "undefined") return null;
      const v = new URLSearchParams(location.search).get("rate");
      return v && ratios.includes(Number(v)) ? Number(v) : null;
    });
  const { data: r, error } = useData<Case>(
    "/cases/" + encodeURIComponent(sk) + "?v=" + v,
  );
  if (!r)
    return (
      <article className="panel" role="status">
        {error || "Đang tải hồ sơ…"}
      </article>
    );
  const d = r.detail,
    amount = accepted(r) ? r.amount : null,
    rate = ratio(r);
  const pick = choice ?? rate;
  const payment = (x: number | null) =>
    x === null || !d.payment_base ? "—" : money((d.payment_base * x) / 100);
  const requested = d.requested ?? num(r.principal);
  const gap = (x: string | null) =>
    x === null ? "—" : money(Math.max(0, requested - num(x)));
  const stats =
    n === 4 || n === 6
      ? [
          ["Mã hồ sơ", r.case_ref],
          ["Nhu cầu", money(requested)],
          ["Vốn cơ sở", money(r.principal)],
          ["Kỳ hạn", fmt(d.term) + " tháng"],
        ]
      : n === 11
        ? [
            ["Số tiền nhận", money(amount)],
            ["Nhu cầu ban đầu", money(requested)],
            ["Còn thiếu", gap(amount)],
            ["Kỳ hạn ước tính", fmt(d.term) + " tháng"],
          ]
        : n === 10
          ? [
              ["AI khuyến nghị", money(r.proposed)],
              ["Nhân viên đề xuất", money(r.submitted)],
              ["Rủi ro gốc", pct(r.pd)],
              ["Trạng thái", label(r.state)],
            ]
          : n === 12
            ? [
                ["Phiên bản hồ sơ", String(r.revision)],
                ["Số lần xử lý", fmt(r.history.length)],
                ["Số tiền đã duyệt", money(amount)],
                ["Phản hồi", r.response ? label(r.response) : "Chưa ghi nhận"],
              ]
            : [
                ["Rủi ro gốc", pct(r.pd)],
                ["Mức AI đề xuất", money(r.proposed)],
                ["Tỷ lệ trên vốn cơ sở", rate === null ? "—" : rate + "%"],
                ["Thiếu so với nhu cầu", gap(r.proposed)],
              ];
  const commands = (
    <Actions
      key={r.revision}
      n={n}
      r={r}
      refresh={() => reload(v + 1)}
      choice={choice}
    />
  );
  const facts = (
    <Card
      heading={
        n === 4
          ? "Thông tin khách hàng"
          : n === 10
            ? "Căn cứ thẩm định"
            : "Thông tin hồ sơ"
      }
    >
      <Info
        list={[
          "Mã hồ sơ",
          r.case_ref,
          "Trạng thái",
          label(r.state),
          "Nhu cầu",
          money(requested),
          "Vốn cơ sở",
          money(r.principal),
          d.income == null ? "Thu nhập năm (mẫu)" : "Thu nhập năm",
          money(d.income ?? 140000 + (Number(sk) % 25) * 5000),
          "Kỳ hạn ước tính",
          fmt(d.term) + " tháng",
          "Trả mỗi kỳ gốc",
          money(d.payment_base),
          "Đề xuất nhân viên",
          money(r.submitted),
          "Lý do",
          r.note || "—",
          "Căn cứ quyết định",
          r.basis || "—",
        ]}
      />
      <Links r={r} />
    </Card>
  );
  const explanation = (
    <Card heading="Căn cứ khuyến nghị">
      <h2>
        {label(r.action)} · {money(r.proposed)}
      </h2>
      <Note
        heading={
          rate === null ? "Cần thẩm định" : "Mức có regret tối đa thấp nhất"
        }
      >
        {d.scenarios} kịch bản · Kỳ hạn ước tính {fmt(d.term)} tháng.{" "}
        {rate === null
          ? "Chưa đủ căn cứ để chọn mức cấp."
          : "Chỉ so sánh các mức đủ dữ liệu."}
      </Note>
      {d.vs_keep?.some((x) => x != null) && (
        <p>
          So với giữ nguyên · {d.vs_keep.map((x) => fmt(x)).join(" / ")} (thắng,
          thua, hòa)
        </p>
      )}
      <Links r={r} />
    </Card>
  );
  return (
    <>
      <Stats values={stats} />
      {v > 0 && (
        <p className="saved" role="status">
          Đã lưu · {r.task === "CLAIMED" ? "Đã nhận duyệt" : label(r.state)} ·
          Phiên bản {r.revision}
        </p>
      )}
      <div className={"pair stage-" + n}>
        {n === 7 ? (
          <>
            <Card heading="Các mức cấp được xem xét">
              <Table
                cols={[
                  "Mức cấp",
                  "Số tiền",
                  "Trả mỗi kỳ",
                  "Regret tối đa",
                  "Căn cứ",
                ]}
                items={ratios.map((x, i) => [
                  x ? x + "%" : "Không cấp",
                  money((+r.principal * x) / 100),
                  payment(x),
                  money(d.regrets[i]),
                  x === rate
                    ? "AI đề xuất"
                    : d.regrets[i] == null
                      ? "Thiếu dữ liệu"
                      : "Đủ căn cứ",
                ])}
                chosen={ratios.indexOf(pick ?? -1)}
                onRow={(i) => select(ratios[i])}
              />
            </Card>
            <div className="stack">
              {explanation}
              {choice !== null && (
                <Card heading={"Đang xem · " + choice + "%"}>
                  <Info
                    list={[
                      "Số tiền",
                      money((+r.principal * choice) / 100),
                      "Mỗi kỳ",
                      payment(choice),
                    ]}
                  />
                  <Link
                    className="btn primary"
                    href={path(9, sk) + "?rate=" + choice}
                  >
                    So sánh mức này
                  </Link>
                </Card>
              )}
            </div>
          </>
        ) : n === 9 ? (
          <>
            <Card heading="Đối chiếu khoản vay">
              <label>
                Phương án đang chọn
                <select
                  value={pick ?? ""}
                  onChange={(e) => select(+e.target.value)}
                >
                  <option disabled value="">
                    Chọn mức cấp
                  </option>
                  {ratios.map((x) => (
                    <option value={x} key={x}>
                      {x}%
                    </option>
                  ))}
                </select>
              </label>
              <Table
                cols={["Tiêu chí", "Cơ sở", "AI đề xuất", "Đang chọn"]}
                items={[
                  [
                    "Tỷ lệ",
                    "100%",
                    rate === null ? "—" : rate + "%",
                    pick === null ? "—" : pick + "%",
                  ],
                  [
                    "Số tiền",
                    money(r.principal),
                    money(r.proposed),
                    pick === null ? "—" : money((+r.principal * pick) / 100),
                  ],
                  ["Mỗi tháng", payment(100), payment(rate), payment(pick)],
                  [
                    "Regret tối đa",
                    money(d.regrets?.[6]),
                    money(d.regrets[ratios.indexOf(rate ?? -1)]),
                    money(d.regrets[ratios.indexOf(pick ?? -1)]),
                  ],
                ]}
              />
              <Note heading={label(r.action)}>
                {d.regrets[ratios.indexOf(pick ?? -1)] == null
                  ? "Mức đang chọn thiếu dữ liệu so sánh."
                  : "Mức đang chọn có dữ liệu đối chiếu."}
              </Note>
            </Card>
            {commands}
          </>
        ) : n === 11 ? (
          <>
            <Card heading="So sánh trước khi lựa chọn">
              <Table
                cols={["Khoản mục", "Ban đầu", "Đề nghị mới"]}
                items={[
                  ["Số tiền vay", money(r.principal), money(amount)],
                  [
                    "Khoản trả mỗi tháng",
                    money(d.payment_base),
                    money(r.payment),
                  ],
                  ["Lãi suất", "Chưa xác nhận", "Chưa xác nhận"],
                  ["Kỳ hạn", fmt(d.term) + " tháng", fmt(d.term) + " tháng"],
                  ["Còn thiếu", gap(r.principal), gap(amount)],
                ]}
              />
              <Note heading="Báo giá mô phỏng">
                Đơn vị VND · Chưa phát sinh giao dịch giải ngân.
              </Note>
            </Card>
            {commands}
          </>
        ) : n === 12 ? (
          <>
            <Card heading="Dòng thời gian">
              {r.history.length ? (
                <Timeline
                  events={r.history.map((e) => [
                    new Date(e.occurred_at).toLocaleString("vi-VN"),
                    label(e.after_ref.split(" / ")[0]) +
                      " · " +
                      (e.actor.endsWith("MANAGER")
                        ? "Quản lý"
                        : "Nhân viên tín dụng"),
                    e.reason,
                  ])}
                />
              ) : (
                <p>Chưa có thao tác xử lý.</p>
              )}
            </Card>
            {facts}
          </>
        ) : (
          <>
            {facts}
            {n === 4 ? (
              <Card heading="Hoạt động gần đây">
                <Note heading={label(r.state)}>
                  {r.case_ref} · {label(r.action)}
                </Note>
                <Timeline
                  events={r.history
                    .slice(-4)
                    .map((e) => [
                      new Date(e.occurred_at).toLocaleDateString("vi-VN"),
                      label(e.after_ref.split(" / ")[0]),
                      e.reason,
                    ])}
                />
                <Links r={r} />
              </Card>
            ) : n === 10 || n === 6 ? (
              commands
            ) : (
              explanation
            )}
          </>
        )}
      </div>
    </>
  );
}
