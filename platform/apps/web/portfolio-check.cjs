const { chromium } = require("@playwright/test");
const path = require("node:path");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 360, height: 810 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      process.env.PORTFOLIO_URL || "http://127.0.0.1:3210/demo/portfolio.html",
      { waitUntil: "networkidle" },
    );
    const text = (id) => p.locator(id).innerText();
    assert.match(await text("#source"), /278.232/);
    const outgoing = [];
    p.on("request", (r) => outgoing.push(r.method()));
    await p.context().setOffline(true);
    await p.setInputFiles("#file", {
      name: "invalid.gz",
      mimeType: "application/gzip",
      buffer: Buffer.from("invalid"),
    });
    await p.getByText(/Không đọc được/).waitFor();
    await p.setInputFiles(
      "#file",
      path.resolve(__dirname, "../../data/home-credit.json.gz"),
    );
    await p.locator("#list").waitFor({ timeout: 20000 });
    assert.match(await text("#status"), /278.232/);
    await p.click("#next");
    assert.match(await text("#page"), /^9 /);
    await p.selectOption("#group", "REVIEW");
    assert.match(await text("#page"), /60.461/);
    await p.click("#reset");
    await p.fill("#q", "100992");
    await p.click(".row");
    const detail = await text("dialog");
    for (const value of [
      "135.000.000 ₫",
      "203.760.000 ₫",
      "183.384.000 ₫",
      "41,02%",
      "24 tháng",
    ])
      assert.ok(detail.includes(value), value);
    await p.keyboard.press("Escape");
    for (const width of [360, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.click("#clear");
    assert.equal(await p.locator(".row").count(), 0);
    assert.equal(await p.locator("dl").innerText(), "");
    assert.deepEqual(errors, []);
    assert.deepEqual(outgoing, []);
    console.log(
      "PASS: 278232 rows, offline file import, invalid file, pagination, review, 100992, 3 widths, close. No outgoing requests after page load.",
    );
  } finally {
    await b.close();
  }
})();
