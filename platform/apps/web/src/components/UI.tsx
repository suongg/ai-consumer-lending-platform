import { ReactNode, Fragment } from "react";
function rows(list: string[], size: number) {
  return Array.from({ length: list.length / size }, (_, i) =>
    list.slice(i * size, i * size + size),
  );
}
export function Card({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <article className="panel">
      <h2>{heading}</h2>
      {children}
    </article>
  );
}
export function Info({ list }: { list: string[] }) {
  return (
    <dl>
      {rows(list, 2).map(([key, value], i) => (
        <Fragment key={i}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
export function Note({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <div className="callout">
      <strong>{heading}</strong>
      <p>{children}</p>
    </div>
  );
}
export function Timeline({ events }: { events: string[][] }) {
  return (
    <ol className="timeline">
      {events.map(([time, name, description], i) => (
        <li key={i}>
          <small>{time}</small>
          <strong>{name}</strong>
          {description && <p>{description}</p>}
        </li>
      ))}
    </ol>
  );
}
const numeric = (s: string) =>
  /tiền|rủi ro|thu|thiếu|vốn|trả|dư nợ|triệu|regret|hạn mức|tỷ lệ|số khoản/i.test(
    s,
  )
    ? "numeric"
    : "";
const tone = (s: string) =>
  /Quá hạn|ngày$|Thiếu dữ liệu|Chậm|Cần theo|khóa/.test(s)
    ? "warning"
    : /Thẩm định|Chờ|Bổ sung/i.test(s)
      ? "reviewing"
      : /Đủ căn|Giữ nguyên|Đã trả|Sẵn sàng|Hoạt động/.test(s)
        ? "good"
        : "";
export function Table({
  cols,
  items,
  chosen,
  onRow,
}: {
  cols: string[];
  items: string[][];
  chosen?: number;
  onRow?: (i: number, row: string[]) => void;
}) {
  return (
    <div className="gridtable">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th scope="col" key={c} className={numeric(c)}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((r, i) => (
            <tr
              key={i}
              data-do={onRow ? "row" : undefined}
              className={i === chosen ? "chosen" : ""}
              onClick={() => onRow?.(i, r)}
            >
              {r.map((cell, j) => (
                <td key={j} data-label={cols[j]} className={numeric(cols[j])}>
                  {j === 0 && onRow ? (
                    <button type="button">{cell}</button>
                  ) : j === cols.length - 1 ? (
                    <span className={"pill " + tone(cell)}>{cell}</span>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
