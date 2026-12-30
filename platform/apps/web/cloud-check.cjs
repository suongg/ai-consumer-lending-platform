// Run only against the project's verified frontend with the owner's local keys.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const screens = Object.values(require("./src/config/screens.json"));
const origin = process.env.LENDING_WEB_URL;
assert(/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin));
const roles = Object.fromEntries(
  fs
    .readFileSync(path.resolve(__dirname, "../../data/cloud-roles.txt"), "utf8")
    .trim()
    .split(/\r?\n/)
    .map((row) => row.split(" ")),
);
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage({ baseURL: origin, reducedMotion: "reduce" });
  p.setDefaultTimeout(60000);
  const api = "/api/v1";
  const errors = [];
  try {
    await p.goto("/login");
    await p.locator("[name=access_key]").waitFor();
    assert.equal((await p.request.get(api + "/customers")).status(), 401);
    assert.equal(
      (
        await p.request.post(api + "/session", { data: { role: "ADMIN" } })
      ).status(),
      403,
    );
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.url().includes("/api/v1/") && r.status() >= 400)
        errors.push(new URL(r.url()).pathname + " " + r.status());
    });
    let count = 1;
    for (const [role, ids] of [
      ["OFFICER", [2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15]],
      ["MANAGER", [8, 10, 16]],
      ["EXECUTIVE", [17, 18, 19]],
      ["ADMIN", [20, 21, 22]],
    ]) {
      await p.goto("/login");
      assert.equal(new URL(p.url()).origin, origin);
      await p.selectOption("select", role);
      await p.fill("[name=access_key]", roles[role]);
      await p.getByRole("button", { name: "Vào hệ thống" }).click();
      await p.waitForURL((u) => u.pathname !== "/login");
      assert.equal(
        (await (await p.request.get(api + "/me")).json()).role,
        role,
      );
      if (role === "OFFICER") {
        const res = await p.request.get(api + "/applications/catalog/100992");
        assert.equal(res.status(), 200);
        const x = await res.json();
        assert.equal(Object.keys(x.columns).length, 198);
        assert.equal(x.prediction.term.term_point, 24);
        assert.equal(x.prediction.recommended, 183384);
        assert.equal(Math.round(x.prediction.pd * 10000), 4102);
        console.log("AI and catalog match 100992");
      }
      for (const n of ids) {
        const s = screens[n - 1];
        await p.goto(s.route.replace(":id", "100992"));
        await p.getByRole("heading", { name: s.name, level: 1 }).waitFor();
        await p.waitForLoadState("networkidle");
        assert.doesNotMatch(
          await p.locator("main").innerText(),
          /Không thể xử lý|Đang tải|Chưa kết nối|không có quyền/i,
        );
        count++;
      }
      assert.deepEqual(errors, []);
      await p.request.delete(api + "/session");
      console.log(role, ids.length, "screens passed");
    }
    assert.equal(count, 22);
    console.log("All 22 screens passed");
  } finally {
    await browser.close();
  }
})();
