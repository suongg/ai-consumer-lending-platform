import { test, expect } from "@playwright/test";
test("Account editor, role changes, locking and Google settings", async ({
  page,
}) => {
  const items: Record<string, unknown>[] = [];
  let client_id = "";
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()).pathname;
    if (url.endsWith("/me"))
      return route.fulfill({ json: { role: "ADMIN", display_name: "Test" } });
    if (req.method() === "GET" && url.endsWith("/staff"))
      return route.fulfill({ json: { self: "admin", items, client_id } });
    if (req.method() === "POST" && url.endsWith("/staff")) {
      const body = req.postDataJSON();
      expect(body.role).toBe("OFFICER");
      items.push({
        id: "example",
        username: body.username,
        display_name: body.display_name,
        role: body.role,
        email: body.email,
        active: true,
        revision: 1,
      });
    } else if (req.method() === "PATCH" && url.endsWith("/staff/example")) {
      const body = req.postDataJSON();
      expect(body.revision).toBe(items[0].revision);
      Object.assign(items[0], body, { revision: body.revision + 1 });
    } else if (url.endsWith("/settings/google"))
      client_id = req.postDataJSON().client_id;
    else return route.abort();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/admin/access");
  const dialog = page.getByRole("dialog");
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Tạo tài khoản");
  for (const [key, value] of Object.entries({
    username: "ui_example",
    password: "sample-only-password",
    display_name: "Example",
    email: "test@example.com",
  }))
    await dialog.locator("[name=" + key + "]").fill(value);
  await click("Lưu");
  await click("Phân quyền");
  await dialog.locator("select").selectOption("MANAGER");
  await click("Lưu");
  await expect(page.locator(".iamRow")).toContainText("Quản lý");
  await click("Khóa");
  await click("Khóa tài khoản");
  await expect(page.locator(".iamRow")).toContainText("Đã khóa");
  await click("Mở khóa");
  await click("Mở khóa tài khoản");
  await expect(page.locator(".iamRow")).toContainText("Hoạt động");
  await click("Cấu hình Google");
  await dialog.locator("input").fill("123-test.apps.googleusercontent.com");
  await click("Lưu");
  await expect(page.getByText(/Đã cấu hình/)).toBeVisible();
});
