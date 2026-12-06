import { defineConfig, devices } from "@playwright/test";
import os from "node:os";
import path from "node:path";

// One fresh database per run. Set once in the runner process; workers and the
// web server inherit it, so tests and app always point at the same file.
process.env.SHELF_DB ??= path.join(os.tmpdir(), `shelf-e2e-${process.pid}-${Date.now()}.db`);
const PORT = Number(process.env.E2E_PORT ?? 3300);
// Live mode: E2E_BASE_URL=https://your-app.example npm run e2e -- --grep @live
// Tests a deployed site: no local server, and only tests tagged @live (read-only, no seeding).
const LIVE_URL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  // Playwright empties outputDir at the start of every run. Keeping it off
  // test-results/ means the screenshots a reviewer is pointed at still exist.
  outputDir: "test-results/pw-output",
  // Against a deployed site, ONLY @live tests may run, even if someone forgets --grep.
  grep: LIVE_URL ? /@live/ : undefined,
  globalTeardown: "./e2e/teardown.ts",
  fullyParallel: false, // one shared database per run
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: LIVE_URL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Bundled Chromium by default. Set PW_CHANNEL=chrome to use an installed Chrome
    // (see Gotchas: browser download blocked in some environments).
    channel: process.env.PW_CHANNEL || undefined,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: LIVE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false, // never test against a stale server
        timeout: 180_000,
        env: { SHELF_DB: process.env.SHELF_DB },
      },
});
