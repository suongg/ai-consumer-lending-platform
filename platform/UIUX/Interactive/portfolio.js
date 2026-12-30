"use strict";
const el = (id) => document.getElementById(id);
const labels = {
  KEEP: "Giữ nguyên",
  REDUCE_90: "Cấp 90%",
  REDUCE_80: "Cấp 80%",
  REDUCE_70: "Cấp 70%",
  REVIEW: "Thẩm định",
  NO_LOAN: "Không cấp",
};
const fmt = (x) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const money = (x) => (x == null ? "—" : fmt(Math.round(x * 1000)) + " ₫");
const node = (tag, text) => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
const dialog = document.querySelector("dialog");
let all = [],
  shown = [],
  start = 0;
const size = 8;
for (const [k, v] of Object.entries(labels)) el("group").add(new Option(v, k));
function metrics({ counts, total }) {
  el("source").textContent =
    fmt(total) + " hồ sơ vay tiền mặt · Kết quả đã lưu từ notebook";
  el("metrics").replaceChildren();
  const reduced = Object.entries(counts).reduce(
    (s, [k, n]) => (k.startsWith("REDUCE_") ? s + n : s),
    0,
  );
  for (const [title, value] of [
    ["Giữ nguyên", counts.KEEP],
    ["Giảm vốn", reduced],
    ["Cần thẩm định", counts.REVIEW],
    ["Không cấp", counts.NO_LOAN],
  ]) {
    const card = node("div", title);
    card.append(node("b", fmt(value || 0)));
    el("metrics").append(card);
  }
}
metrics(portfolioSummary);
function detail([
  id,
  base,
  income,
  payment,
  goods,
  pd,
  action,
  amount,
  term,
  final,
]) {
  el("title").textContent = "HC-" + id;
  const dl = document.querySelector("dl");
  dl.replaceChildren();
  for (const [name, value] of [
    ["Thu nhập năm", money(income)],
    ["Giá trị hàng hóa", money(goods)],
    ["Vốn cơ sở", money(base)],
    ["Trả mỗi kỳ gốc", money(payment)],
    ["Rủi ro dự báo", fmt(pd * 100) + "%"],
    ["Kỳ hạn dự báo", term == null ? "—" : fmt(term) + " tháng"],
    ["Khuyến nghị", labels[action]],
    ["Vốn đề xuất", money(amount)],
    ["Trả mỗi kỳ đề xuất", money(final)],
  ]) {
    dl.append(node("dt", name), node("dd", value));
  }
  dialog.showModal();
}
function render() {
  const rows = el("rows");
  rows.replaceChildren();
  for (const row of shown.slice(start, start + size)) {
    const [id, credit, , , , pd, action, amount] = row;
    const button = node("button", "");
    button.className = "row";
    for (const [name, val] of [
      ["Hồ sơ", "HC-" + id],
      ["Vốn cơ sở", money(credit)],
      ["Rủi ro", fmt(pd * 100) + "%"],
      ["Khuyến nghị", labels[action]],
      ["Đề xuất", money(amount)],
    ]) {
      const span = node("span", "");
      span.append(node("small", name), document.createTextNode(val));
      button.append(span);
    }
    button.onclick = () => detail(row);
    rows.append(button);
  }
  el("page").textContent = shown.length
    ? fmt(start + 1) +
      " – " +
      fmt(Math.min(start + size, shown.length)) +
      " / " +
      fmt(shown.length) +
      " hồ sơ"
    : "Không có kết quả";
  el("prev").disabled = start === 0;
  el("next").disabled = start + size >= shown.length;
}
function filter() {
  const q = el("q").value.trim(),
    group = el("group").value;
  shown = all.filter(
    (r) => (!group || r[6] === group) && (!q || String(r[0]).startsWith(q)),
  );
  start = 0;
  render();
}
function reset() {
  el("q").value = "";
  el("group").value = "";
  filter();
}
function clear() {
  all = [];
  shown = [];
  dialog.close();
  el("title").textContent = "";
  document.querySelector("dl").replaceChildren();
  el("file").value = "";
  el("status").textContent = "";
  el("clear").hidden = el("list").hidden = true;
  reset();
  metrics(portfolioSummary);
}
el("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  clear();
  el("file").disabled = true;
  el("status").textContent = "Đang kiểm tra tệp trên thiết bị…";
  try {
    if (file.size > 25000000) throw Error();
    const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
    let bytes = 0;
    const parts = [];
    for await (const part of stream) {
      bytes += part.byteLength;
      if (bytes > 64000000) throw Error();
      parts.push(part);
    }
    const data = JSON.parse(await new Blob(parts).text());
    if (
      data.schema !== "home-credit-v1" ||
      !Array.isArray(data.rows) ||
      !data.rows.length
    )
      throw Error();
    const counts = {};
    let last = 0;
    for (const row of data.rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 10 ||
        !Number.isInteger(row[0]) ||
        row[0] <= last ||
        row[0] < 100000 ||
        row[0] > 999999 ||
        !Number.isFinite(row[5]) ||
        row[5] < 0 ||
        row[5] > 1 ||
        typeof row[6] !== "string" ||
        !Object.hasOwn(labels, row[6]) ||
        !row.every(
          (v, i) => i === 6 || v === null || (Number.isFinite(v) && v >= 0),
        )
      )
        throw Error();
      last = row[0];
      counts[row[6]] = (counts[row[6]] || 0) + 1;
    }
    all = data.rows;
    metrics({ counts, total: all.length });
    reset();
    el("clear").hidden = el("list").hidden = false;
    el("status").textContent =
      "Đã mở " + fmt(all.length) + " hồ sơ trên thiết bị.";
    el("q").focus();
  } catch {
    clear();
    el("status").textContent =
      "Không đọc được tệp. Chọn đúng home-credit.json.gz và dùng Chrome hoặc Edge phiên bản mới.";
  } finally {
    el("file").disabled = false;
  }
};
el("clear").onclick = clear;
el("reset").onclick = reset;
el("q").oninput = el("group").onchange = filter;
el("next").onclick = () => {
  start += size;
  render();
};
el("prev").onclick = () => {
  start -= size;
  render();
};
el("close").onclick = () => dialog.close();
window.addEventListener("pagehide", clear);
