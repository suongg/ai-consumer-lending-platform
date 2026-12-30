import { test, expect } from "@playwright/test";
test("Google sign-in uses the selected portal and accepts the server role", async ({
  page,
}) => {
  await page.route("**/api/v1/google/config", (route) =>
    route.fulfill({
      json: {
        client_id: "123-local.apps.googleusercontent.com",
        nonce: "check",
      },
    }),
  );
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{id:{
initialize(config){this.config=config},
renderButton(el){if(this.config.nonce!=="check")throw Error("nonce");let b=document.createElement("button");b.innerText="Google test";b.onclick=()=>this.config.callback({credential:"test"});el.appendChild(b)}
}}}`,
    }),
  );
  let calls = 0;
  await page.route("**/api/v1/google/session", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      credential: "test",
      portal: "quan-tri",
    });
    calls++;
    await route.fulfill(
      calls === 1 ? { status: 401, json: {} } : { json: { role: "ADMIN" } },
    );
  });
  await page.route("**/admin/access", (route) => route.fulfill({ body: "ok" }));
  await page.goto("/login/quan-tri");
  await page.getByText("Google test").click();
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await page.getByText("Google test").click();
  await page.waitForURL("**/admin/access");
  expect(calls).toBe(2);
});
