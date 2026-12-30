import { useState, useRef } from "react";
import Link from "next/link";
import samples from "@/config/illustrations.json";
import { Stats } from "@/components/Shell";
import { Card, Table, Info, Note } from "@/components/UI";

function rows(a: string[], start: number, w: number, n: number) {
  return Array.from({ length: n }, (_, i) =>
    a.slice(start + i * w, start + (i + 1) * w),
  );
}
export function Illustration({ n }: { n: number }) {
  const a = (samples as Record<number, string[]>)[n];
  const [q, find] = useState(""),
    [filter, setFilter] = useState(""),
    [selected, choose] = useState(n === 14 ? 3 : 1),
    [sum, toggle] = useState(false),
    [pending, request] = useState<string[]>([]);
  const modal = useRef<HTMLDialogElement>(null);
  const [record, open] = useState<string[]>([]);
  function show(items: string[]) {
    open(items);
    modal.current?.showModal();
  }
  const grid = (start: number, w: number, count: number) => {
    const data = rows(a, start + w, w, count),
      cols = a.slice(start, start + w);
    return (
      <Table
        cols={cols}
        items={data}
        chosen={selected}
        onRow={(i, row) => {
          choose(i);
          if (n !== 19) show(row.flatMap((v, j) => [cols[j], v]));
        }}
      />
    );
  };
  const note = (i: number) => <Note heading={a[i]}>{a[i + 1]}</Note>;
  function content() {
    if ([13, 15, 20].includes(n)) {
      const w = n === 20 ? 6 : 7,
        cols = a.slice(18, 18 + w),
        list = rows(a, 18 + w, w, 8);
      const shown = list
        .map((r) =>
          pending.includes(r[0]) ? [...r.slice(0, -1), "Chờ duyệt"] : r,
        )
        .filter(
          (r) =>
            r
              .join(" ")
              .toLocaleLowerCase("vi")
              .includes(q.trim().toLocaleLowerCase("vi")) &&
            (!filter || r.at(-1) === filter),
        );
      return (
        <Card heading={a[14]}>
          <div className="filters search">
            <label>
              Tìm kiếm
              <input
                type="search"
                placeholder={a[15]}
                value={q}
                onChange={(e) => find(e.target.value)}
              />
            </label>
            <label>
              {cols.at(-1)}
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Tất cả</option>
                {Array.from(
                  new Set(
                    list
                      .map((r) => r[w - 1])
                      .concat(pending.length ? ["Chờ duyệt"] : []),
                  ),
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button
              className="btn"
              onClick={() => {
                find("");
                setFilter("");
              }}
            >
              Đặt lại
            </button>
          </div>
          <Table
            cols={cols}
            items={shown}
            onRow={(_, row) => show(row.flatMap((v, j) => [cols[j], v]))}
          />
          <p role="status">
            {shown.length ? shown.length + " dòng mẫu" : "Không có kết quả"}
          </p>
        </Card>
      );
    }
    if (n === 14)
      return (
        <div className="pair">
          <Card heading={a[14]}>
            {grid(15, 5, 6)}
            <p>
              {a[50]} · {a[51]}
            </p>
            <progress aria-label={a[50]} value={60} max={100} />
          </Card>
          <Card heading={a[52]}>
            <Info list={a.slice(53, 63)} />
            {note(63)}
            <Link className="btn primary" href="/alerts">
              Mở cảnh báo
            </Link>
          </Card>
        </div>
      );
    if (n === 17) {
      const days = rows(a, 21, 2, 7);
      const values = days.map(([v], i) =>
        sum
          ? days.slice(0, i + 1).reduce((s, [x]) => s + Number(x), 0)
          : Number(v),
      );
      return (
        <div className="pair">
          <Card heading={a[14]}>
            <button
              className="btn"
              aria-pressed={sum}
              onClick={() => toggle(!sum)}
            >
              {sum ? "Xem theo ngày" : "Xem lũy kế"}
            </button>
            {days.map(([, date], i) => (
              <button
                key={date}
                className="trend"
                onClick={() =>
                  show([
                    "Ngày",
                    date,
                    sum ? "Lũy kế" : "Lợi nhuận",
                    values[i] + " triệu ₫",
                  ])
                }
              >
                {date}
                <progress value={values[i]} max={Math.max(...values)} />
                <b>{values[i]} triệu ₫</b>
              </button>
            ))}
            {note(35)}
          </Card>
          <Card heading={a[37]}>
            <Info list={a.slice(38, 50)} />
            <Link className="btn primary" href="/reports/cohorts">
              {a[51]}
            </Link>
          </Card>
        </div>
      );
    }
    if (n === 18)
      return (
        <div className="pair">
          <Card heading={a[14]}>
            <p>{a[15]}</p>
            {[45760, 21005, 3282, 120, 0, 0].map((count, i) => (
              <button
                className="trend"
                key={i}
                onClick={() =>
                  show([
                    "Mức cấp",
                    100 - i * 10 + "%",
                    "Hồ sơ",
                    count.toLocaleString("vi-VN"),
                  ])
                }
              >
                {100 - i * 10}%<progress max={55647} value={count} />
                <b>{count.toLocaleString("vi-VN")} hồ sơ</b>
              </button>
            ))}
            {note(35)}
          </Card>
          <Card heading={a[37]}>
            <Info list={a.slice(39, 47)} />
            <h3>{a[47]}</h3>
            <Info list={a.slice(48, 52)} />
            {note(52)}
          </Card>
        </div>
      );
    if (n === 19) {
      const row = rows(a, 19, 4, 6)[selected],
        diff = Number(row[3].replace("%", "").replace(",", ".")) - 2.5;
      return (
        <div className="pair">
          <Card heading={a[14]}>
            {grid(15, 4, 6)}
            {note(43)}
          </Card>
          <Card heading={row[0]}>
            <Info
              list={[
                "Số khoản",
                row[1],
                a[47],
                row[2],
                a[49],
                row[3],
                a[51],
                a[52],
                a[53],
                diff.toLocaleString("vi-VN", {
                  maximumFractionDigits: 1,
                  signDisplay: "exceptZero",
                }) + " điểm %",
              ]}
            />
            {note(55)}
            <Link className="btn primary" href="/alerts">
              {a[57]}
            </Link>
          </Card>
        </div>
      );
    }
    if (n === 21)
      return (
        <div className="pair">
          <Card heading={a[14]}>
            <Info list={a.slice(15, 27)} />
            <h3>{a[27]}</h3>
            {grid(28, 4, 2)}
          </Card>
          <Card heading={a[40]}>
            <Info list={a.slice(41, 49)} />
            {note(49)}
            <button className="btn" disabled>
              {a[51]}
            </button>
            <p>{a[52]}</p>
          </Card>
        </div>
      );
    return (
      <div className="pair">
        <Card heading={a[14]}>
          {grid(15, 4, 5)}
          {note(39)}
        </Card>
        <Card heading={a[41]}>
          <h3>{a[42]}</h3>
          <Info list={a.slice(45, 53)} />
          <p>{a[53]}</p>
          <button
            className="btn primary"
            onClick={() => show([a[42], a[44], ...a.slice(45, 53)])}
          >
            Xem tác vụ lỗi
          </button>
        </Card>
      </div>
    );
  }
  return (
    <>
      <Stats values={rows(a, 6, 2, 4)} />
      {content()}
      <p className="note">
        Số liệu minh họa · {a[3]} · Thao tác mẫu chỉ lưu trên màn hình này.
      </p>
      <dialog ref={modal} aria-label="Chi tiết minh họa">
        <form method="dialog" className="stack">
          <h2>{record[1]} · Mô phỏng</h2>
          <Info list={record} />
          {record[1] === "KV-2068" && (
            <Link className="btn primary" href="/loans/2068">
              Xem lịch thanh toán
            </Link>
          )}
          {n === 20 && !pending.includes(record[1]) && (
            <button
              className="btn primary"
              onClick={() => request([...pending, record[1]])}
            >
              Tạo yêu cầu đổi trạng thái mẫu
            </button>
          )}
          <button className="btn">Đóng</button>
        </form>
      </dialog>
    </>
  );
}
