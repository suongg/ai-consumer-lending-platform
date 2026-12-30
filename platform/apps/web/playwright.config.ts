import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3210";
export default defineConfig({
  testDir: "e2e",
  workers: 2,
  timeout: 90000,
  expect: { timeout: 5000 },
  use: {
    baseURL,
    channel: process.platform === "win32" ? "chrome" : undefined,
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3210",
    url: baseURL,
    reuseExistingServer: true,
  },
});
