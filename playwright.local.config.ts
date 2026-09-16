import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${process.env.LOCAL_BROWSER_PORT || 3100}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/local-dev.cjs --smoke",
    url: `http://127.0.0.1:${process.env.LOCAL_BROWSER_PORT || 3100}/api/settings`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
