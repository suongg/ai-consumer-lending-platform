import { useState } from "react";
import { Case, api, fmt, pct, label, path } from "@/lib/api/client";
import { useData } from "@/lib/api/useData";
import { Card, Info, Table, Note, Timeline } from "@/components/UI";
import { Stats } from "@/components/Shell";
import Link from "next/link";

function Commands({
  r,
  refresh,
  n,
}: {
  r: Case;
  refresh: () => void;
  n: number;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const ops = r.allowed_actions.filter((op) =>
    n === 6
      ? op === "draft"
      : n === 9
        ? op === "propose"
        : n === 10
          ? ["claim", "return", "approve", "decline"].includes(op)
          : ["present", "accept", "refuse"].includes(op),
  );
  if (!ops.length)
    return (
      <Note heading={label(r.state)}>
        Không có thao tác cho vai trò và trạng thái này.{" "}
        {n === 11
          ? "Chỉ trình bày khi số tiền đã duyệt khớp kết quả có kỳ hạn và khoản trả trong E8."
          : n === 10 && !r.amount
            ? "Hồ sơ chưa có đề xuất cấp vốn. Quản lý có thể yêu cầu bổ sung sau khi nhận duyệt."
            : "Kiểm tra lịch sử để xem bước gần nhất."}
      </Note>
    );
  return (
    <Card heading="Ghi nhận xử lý">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const action = (
            (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
          )?.value;
          if (!ops.includes(action)) return;
          set(true);
          fail("");
          try {
            await api("/cases/" + r.sk_id_curr + "/commands", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "If-Match": String(r.revision),
                "Idempotency-Key": crypto.randomUUID(),
              },
              body: JSON.stringify({
                action,
                reason: form.get("reason") || label(action),
                amount: form.get("amount"),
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
        {n === 9 && (
          <label>
            Số tiền trình duyệt (HC_UNIT)
            <input
              type="number"
              name="amount"
              required
              min="0"
              step="0.0001"
              max={r.principal}
              defaultValue={r.proposed ?? ""}
            />
          </label>
        )}
        <label>
          {n === 6 ? "Ghi chú" : "Lý do xử lý"}
          <input
            name="reason"
            required={![11].includes(n) && !ops.includes("claim")}
            maxLength={1000}
            defaultValue={n === 6 || n === 9 ? r.note || "" : ""}
            placeholder="Nhập nội dung để lưu vào lịch sử"
          />
        </label>
        <div className="actions">
          {ops.map((op, i) => (
            <button
              key={op}
              className={"btn " + (!i ? "primary" : "")}
              disabled={busy}
              value={op}
            >
              {label(op)}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </Card>
  );
}

export function Profile({ n, sk }: { n: number; sk: string }) {
  const [v, reload] = useState(0),
    [choice, select] = useState<number | null>(null);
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
    ratios = [0, 50, 60, 70, 80, 90, 100];
  const selected =
    choice ??
    ratios.indexOf(
      r.action === "KEEP"
        ? 100
        : r.action === "NO_LOAN"
          ? 0
          : Number(r.action.split("_")[1]),
    );
  const values =
    n === 11
      ? [
          [
            "Số tiền đã duyệt",
            ["APPROVED", "OFFERED", "ACCEPTED", "REFUSED"].includes(r.state)
              ? fmt(r.amount)
              : "—",
          ],
          ["Kỳ ước tính", fmt(d.term)],
          [
            "Trả mỗi kỳ",
            r.amount === r.proposed && r.amount ? fmt(d.payment_final) : "—",
          ],
          ["Trạng thái", label(r.state)],
        ]
      : [
          ["Vốn gốc", fmt(r.principal)],
          ["Rủi ro gốc", pct(r.pd)],
          ["Khuyến nghị", label(r.action)],
          ["Vốn sau khuyến nghị", fmt(r.proposed)],
        ];
  return (
    <>
      <Stats values={values} />
      {v > 0 && <p role="status">Đã lưu · Phiên bản {r.revision}</p>}
      {n === 12 ? (
        <Card heading="Nhật ký xử lý">
          {r.history.length ? (
            <Timeline
              events={r.history.map((e) => [
                new Date(e.occurred_at).toLocaleString("vi-VN"),
                label(e.after_ref.split(" / ")[0]) + " · " + e.actor,
                e.reason,
              ])}
            />
          ) : (
            <p>Chưa có thay đổi sau khi nhập hồ sơ.</p>
          )}
        </Card>
      ) : null}
      {n === 9 && (
        <Card heading="So sánh mức cấp vốn">
          <Table
            cols={["Tỷ lệ", "Vốn tương ứng", "Regret tối đa", "Bằng chứng"]}
            items={ratios.map((p, i) => [
              p + "%",
              fmt((+r.principal * p) / 100),
              fmt(d.regrets[i]),
              d.regrets[i] == null
                ? "Chưa có dữ liệu"
                : i === selected
                  ? "Đang xem"
                  : "Có kết quả",
            ])}
            chosen={selected}
            onRow={(i) => select(i)}
          />
          {selected >= 0 && (
            <p>
              Đang xem mức {ratios[selected]}% ·{" "}
              {d.regrets[selected] == null
                ? "Không có so sánh trong notebook"
                : "Regret tối đa " + fmt(d.regrets[selected])}
              . Lựa chọn này chỉ dùng để đối chiếu.
            </p>
          )}
        </Card>
      )}
      {n === 11 ? (
        <Note heading="Phương án tham khảo">
          Số kỳ và khoản trả là ước tính từ notebook. Chưa có lãi suất xác nhận
          hoặc hợp đồng giải ngân.
        </Note>
      ) : (
        <div className="fields">
          <Card heading={"Hồ sơ HC-" + sk}>
            <Info
              list={[
                "Tập dữ liệu",
                r.split.toUpperCase(),
                "Nhu cầu ban đầu",
                fmt(d.requested),
                "Kỳ ước tính",
                fmt(d.term),
                "Khoảng ước tính",
                fmt(d.term_lower) + " – " + fmt(d.term_upper),
                "Trả mỗi kỳ gốc",
                fmt(d.payment_base),
                "Trả mỗi kỳ đề xuất",
                fmt(d.payment_final),
                "Rủi ro sau điều chỉnh",
                pct(d.pd_final),
              ]}
            />
          </Card>
          <Card heading={"Xử lý · Phiên bản " + r.revision}>
            <Info
              list={[
                "Trạng thái",
                label(r.state),
                "Thẩm định",
                r.task === "OPEN"
                  ? "Chưa nhận"
                  : r.task === "CLAIMED"
                    ? "Đã nhận"
                    : "—",
                "Số tiền trình",
                fmt(r.amount),
                "Ghi chú",
                r.note || "—",
                "Căn cứ",
                r.basis || "—",
              ]}
            />
            <Link className="btn" href={path(12, sk)}>
              Xem lịch sử
            </Link>
          </Card>
        </div>
      )}
      {[7, 9, 10].includes(n) && (
        <Card heading={"Bằng chứng · " + fmt(d.scenarios) + " kịch bản"}>
          <Table
            cols={["So với", "Thắng", "Thua", "Hòa"]}
            items={[
              ["Giữ nguyên", ...d.vs_keep.map((x) => fmt(x))],
              ["Không cấp", ...d.vs_no_loan.map((x) => fmt(x))],
            ]}
          />
          <p>
            {d.reason} · {d.assessment || "—"} · Chính sách tham chiếu{" "}
            {label(d.reference_action)}
          </p>
        </Card>
      )}
      {[6, 9, 10, 11].includes(n) && (
        <Commands key={r.revision} r={r} n={n} refresh={() => reload(v + 1)} />
      )}
    </>
  );
}
