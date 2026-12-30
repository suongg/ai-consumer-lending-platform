// Run only against the project's verified frontend with the owner's local keys.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const screens = Object.values(require("./src/config/screens.json"));
const origin = process.env.LENDING_WEB_URL;
assert.equal(origin, "https://lending-hc-web.vercel.app");
const portals = {
  OFFICER: "nhan-vien",
  MANAGER: "quan-ly",
  EXECUTIVE: "lanh-dao",
  ADMIN: "quan-tri",
};
const roles = Object.fromEntries(
  fs
    .readFileSync(
      path.resolve(__dirname, "../../data/cloud-accounts.txt"),
      "utf8",
    )
    .trim()
    .split(/\r?\n/)
    .map((row) => {
      const [role, username, password] = row.split(" ");
      return [role, { username, password }];
    }),
);
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage({ baseURL: origin, reducedMotion: "reduce" });
  p.setDefaultTimeout(60000);
  const api = "/api/v1";
  const errors = [];
  try {
    await p.goto("/login");
    await p.locator("[name=username]").waitFor();
    assert.equal(await p.locator('select,a[href^="/demo"]').count(), 0);
    for (const link of ["/demo/index.html", "/demo/portfolio.html"]) {
      const r = await p.request.get(link);
      assert.equal(new URL(r.url()).pathname, "/login");
    }
    assert.equal((await p.request.get(api + "/customers")).status(), 401);
    assert.equal(
      (
        await p.request.post(api + "/session", { data: { role: "ADMIN" } })
      ).status(),
      422,
    );
    assert.equal(
      (
        await p.request.post(api + "/session", {
          data: { ...roles.OFFICER, portal: "quan-tri" },
        })
      ).status(),
      401,
    );
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.url().includes("/api/v1/") && r.status() >= 400)
        errors.push(new URL(r.url()).pathname + " " + r.status());
    });
    const adminOnly = process.argv.includes("--admin-only");
    let count = 1;
    for (const [role, ids] of [
      ["OFFICER", [2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15]],
      ["MANAGER", [8, 10, 16]],
      ["EXECUTIVE", [17, 18, 19]],
      ["ADMIN", [20, 21, 22]],
    ]) {
      if (adminOnly && role !== "ADMIN") continue;
      await p.goto("/login/" + portals[role]);
      assert.equal(new URL(p.url()).origin, origin);
      await p.fill("[name=username]", roles[role].username);
      await p.fill("[name=password]", roles[role].password);
      await p.getByRole("button", { name: "Vào hệ thống" }).click();
      await p.waitForURL((u) => !u.pathname.startsWith("/login"));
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
        await p.goto("/customers");
        await p.getByText("Tạo hồ sơ vay", { exact: true }).click();
        await p.locator("[data-schema-ready]").waitFor({ state: "attached" });
        assert.equal(await p.locator('[name^="feature:"]').count(), 111);
        const form = await p
          .locator("form")
          .filter({ has: p.locator("[data-schema-ready]") })
          .textContent();
        assert.match(form, /Sở hữu nhà đất/);
        assert.doesNotMatch(
          form,
          /FLAG_OWN_REALTY|DAYS_BIRTH|SK_ID_CURR|EXT_SOURCE_|Chỉ dùng để nghiên cứu/,
        );
      }
      for (const n of ids) {
        const s = screens[n - 1];
        await p.goto(s.route.replace(":id", "100992"));
        await p.getByRole("heading", { name: s.name, level: 1 }).waitFor();
        await p.waitForLoadState("networkidle");
        assert.doesNotMatch(
          await p.locator("main").innerText(),
          /Kết quả nghiên cứu đã lưu|Chỉ dùng để nghiên cứu|FLAG_OWN_REALTY|Không thể xử lý|Đang tải|Chưa kết nối|không có quyền/i,
        );
        if (n === 20) {
          const click = async (name) =>
            p.getByRole("button", { name, exact: true }).first().click();
          const modal = p.getByRole("dialog");
          await p.getByText("Tài khoản hệ thống", { exact: true }).waitFor();
          assert.equal((await p.locator(".iamRow").count()) >= 4, true);
          for (const width of [390, 1366]) {
            await p.setViewportSize({ width, height: 820 });
            for (const button of [
              "Tạo tài khoản",
              "Phân quyền",
              "Khóa",
              "Cấu hình Google",
            ]) {
              await click(button);
              await modal.waitFor();
              assert.equal(
                await modal.evaluate(
                  (el) => el.scrollWidth <= el.clientWidth + 1,
                ),
                true,
                button + " overflow " + width,
              );
              if (button === "Cấu hình Google")
                assert.match(
                  await modal.locator("input").inputValue(),
                  /^$|\.apps\.googleusercontent\.com$/,
                );
              if (button === "Tạo tài khoản")
                assert.equal(await modal.locator("select option").count(), 4);
              if (button === "Khóa") await click("Hủy");
              else await p.keyboard.press("Escape");
              await modal.waitFor({ state: "hidden" });
            }
          }
          console.log("Admin controls passed at 390 and 1366");
        }
        count++;
      }
      assert.deepEqual(errors, []);
      await p.request.delete(api + "/session");
      console.log(role, ids.length, "screens passed");
    }
    assert.equal(count, adminOnly ? 4 : 22);
    console.log(adminOnly ? "Login and admin passed" : "All 22 screens passed");
  } finally {
    await browser.close();
  }
})();
