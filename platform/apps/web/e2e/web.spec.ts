import { expect, test } from "@playwright/test";
import screens from "../src/config/screens.json";

test("Tìm và so sánh kết quả E8", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Vào hệ thống" }).click();
  await page.getByPlaceholder("Nhập SK_ID_CURR").fill("100992");
  await page
    .getByText("HC-100992", { exact: true })
    .first()
    .click({ timeout: 25000 });
  await expect(page.getByText("183.384", { exact: true })).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("link", { name: "So sánh phương án" }).click();
  await expect(page.getByText("14.321,34", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await page.reload();
  await expect(page.getByText("14.321,34", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await page.request.delete("/api/v1/session");
});
for (const [role, ids] of [
  ["MANAGER", [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]],
  ["EXECUTIVE", [16, 17, 18, 19]],
  ["ADMIN", [20, 21, 22]],
] as const) {
  test(role + " kết nối API", async ({ page }) => {
    test.setTimeout(200000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.url().includes("/api/v1/") && r.status() >= 400)
        errors.push(r.url());
    });
    expect(
      (await page.request.post("/api/v1/session", { data: { role } })).ok(),
    ).toBeTruthy();
    for (const i of ids) {
      const s = Object.values(screens)[i - 1];
      await page.goto(s.route.replace(":id", "100992"));
      await expect(page.locator("h1")).toHaveText(s.name, { timeout: 20000 });
      await page.waitForLoadState("networkidle");
      await expect(page.locator("main")).not.toContainText(
        /Đang tải|Đang tính|Không thể xử lý|không có quyền/,
      );
      if (i === 17) await expect(page.locator("tbody tr")).toHaveCount(3);
      if (i === 8) await expect(page.locator("tbody tr")).toHaveCount(20);
      expect(errors).toEqual([]);
    }
    await page.request.delete("/api/v1/session");
  });
}
test("Tra cứu trên điện thoại", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.post("/api/v1/session", { data: { role: "OFFICER" } });
  for (const path of [
    "/cases",
    "/cases/100992/analysis",
    "/runs/100992/compare",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main .panel").first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  }
  await page.request.delete("/api/v1/session");
});

test("Form NB01 nhập đủ cột và bỏ qua nhãn đích", async ({ page }) => {
  await page.request.post("/api/v1/session", { data: { role: "OFFICER" } });
  await page.goto("/customers");
  await page.getByText("Hồ sơ mới · AI", { exact: true }).click();
  await page.getByText("+ Tạo hồ sơ mới", { exact: true }).click();
  await expect(page.locator("[name^='feature:']")).toHaveCount(111, {
    timeout: 20000,
  });
  await expect(page.locator("[name=periods]")).toHaveCount(0);
  await page.locator("[name=reference]").fill("CHECK-JSON");
  await page.locator("input[type=file]").setInputFiles({
    name: "input.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        AMT_CREDIT: 450000,
        AMT_INCOME_TOTAL: 180000,
        AMT_GOODS_PRICE: 450000,
        AMT_ANNUITY: 22500,
        FLAG_OWN_CAR: "Y",
        DAYS_BIRTH: -13000,
        TARGET: 1,
        PTI: 99,
        EXT_SOURCE_2: 0.532341,
      }),
    ),
  });
  await expect(page.locator("[name=credit]")).toHaveValue("450000");
  await expect(page.locator('[name="feature:FLAG_OWN_CAR"]')).toHaveValue("Y");
  await expect(page.locator('[name="feature:DAYS_BIRTH"]')).toHaveValue(
    "-13000",
  );
  await expect(page.locator('[name="ext2"]')).toHaveValue("0.532341");
  await expect(
    page.locator('[name="feature:PTI"],[name="feature:TARGET"]'),
  ).toHaveCount(0);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await page
      .locator("summary")
      .filter({ hasText: "Thông tin khách hàng" })
      .click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.request.delete("/api/v1/session");
});

test("SK_ID_CURR tự điền hồ sơ và dự báo mà không lưu", async ({ page }) => {
  await page.request.post("/api/v1/session", { data: { role: "OFFICER" } });
  let writes = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/applications"))
      writes++;
  });
  await page.goto("/customers");
  await page.getByText("Hồ sơ mới · AI", { exact: true }).click();
  await page.getByText("+ Tạo hồ sơ mới", { exact: true }).click();
  const search = page.getByPlaceholder("Nhập mã 6 chữ số");
  await search.fill("10099");
  await page
    .getByRole("button", { name: "100992 · TEST" })
    .click({ timeout: 15000 });
  await expect(page.locator("[name=credit]")).toHaveValue("203760", {
    timeout: 20000,
  });
  await expect(page.locator("[name=income]")).toHaveValue("135000");
  await expect(page.locator("[name=history_id]")).toHaveValue("100992");
  await expect(page.getByText("41,02%", { exact: true })).toBeVisible();
  await expect(page.getByText("24 tháng", { exact: true })).toBeVisible();
  await expect(
    page.getByText("183.384", { exact: true }).first(),
  ).toBeVisible();
  await page.locator("[name=income]").fill("200000");
  await expect(page.getByText("41,02%", { exact: true })).toHaveCount(0);
  await search.fill("999999");
  await expect(page.getByText(/Không tìm thấy hồ sơ Cash Loans/)).toBeVisible();
  await expect(page.locator("[name=credit]")).toHaveCount(0);
  expect(writes).toBe(0);
  await page.request.delete("/api/v1/session");
});
