import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  testIgnore: process.env.SMARTTRIP_BROWSER_DEV ? undefined : "**/*-dev.spec.ts",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/playwright-results.json" }]],
  use: { baseURL: process.env.SMARTTRIP_BROWSER_DEV ? "http://localhost:3000" : "http://127.0.0.1:3215", browserName: "chromium", channel: "chrome", viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  webServer: { command: process.env.SMARTTRIP_BROWSER_DEV ? "npm run dev -- -p 3000" : "npm run start -- -p 3215", url: process.env.SMARTTRIP_BROWSER_DEV ? "http://localhost:3000" : "http://127.0.0.1:3215", reuseExistingServer: true, timeout: 60_000 },
});
