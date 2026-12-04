import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "evidence/playwright-results.json" }]],
  use: { baseURL: "http://127.0.0.1:3215", browserName: "chromium", channel: "chrome", viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  webServer: { command: "npm run start -- -p 3215", url: "http://127.0.0.1:3215", reuseExistingServer: true, timeout: 60_000 },
});

