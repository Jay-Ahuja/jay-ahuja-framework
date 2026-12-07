// npm run screens -- <path-and-query> <name> [--seed]
// Full-page screenshots of one page, for a reviewer, without a throwaway test or a hand-started server.
// Builds if the source changed since the last build, starts the app on a free port against a temp
// database (seeded with --seed), saves test-results/screenshots/<name>-<width>.png at each viewport,
// then stops the server and deletes the database. test-results/screenshots/ is outside Playwright's
// outputDir, so `npm run e2e` doesn't empty it.
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const DB_ENV = "SHELF_DB"; // adapt: the app's database env var
const VIEWPORTS = [375, 1280]; // adapt: the app's real viewport widths
const HEIGHT = 800;

const args = process.argv.slice(2);
const seed = args.includes("--seed");
const [target, name] = args.filter((a) => a !== "--seed");
if (!target?.startsWith("/") || !name) {
  console.error(
    "Usage: npm run screens -- <path-and-query> <name> [--seed]   e.g. npm run screens -- /books home",
  );
  process.exit(1);
}

// Build when there's no build yet, or any file git knows about is newer than it.
const buildId = ".next/BUILD_ID";
const builtAt = fs.existsSync(buildId) ? fs.statSync(buildId).mtimeMs : 0;
const sources = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => f && fs.existsSync(f));
if (sources.some((f) => fs.statSync(f).mtimeMs > builtAt)) {
  console.log("Building…");
  execFileSync("npm", ["run", "build"], { stdio: "inherit" });
}

const db = path.join(os.tmpdir(), `screens-${process.pid}-${Date.now()}.db`);
const env = { ...process.env, [DB_ENV]: db };
if (seed) execFileSync("npm", ["run", "db:seed", "--", db], { stdio: "inherit", env });

const port = await new Promise((resolve) => {
  const s = net.createServer().listen(0, () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});
const base = `http://localhost:${port}`;
// Own process group, so stopping it also stops the server npm started.
const server = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  env,
  detached: true,
  stdio: "ignore",
});

let browser;
try {
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (server.exitCode !== null) throw new Error(`the server exited (code ${server.exitCode})`);
    try {
      await fetch(base);
      break;
    } catch {
      if (Date.now() > deadline) throw new Error(`the server didn't answer on ${base} within 60s`);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
  fs.mkdirSync("test-results/screenshots", { recursive: true });
  for (const width of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height: HEIGHT } });
    const response = await page.goto(base + target, { waitUntil: "networkidle" });
    if (!response?.ok()) console.warn(`warning: ${target} answered ${response?.status()}`);
    const file = `test-results/screenshots/${name}-${width}.png`;
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
    await page.close();
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise((r) => server.once("exit", r));
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      // already stopped
    }
    await Promise.race([stopped, new Promise((r) => setTimeout(r, 5_000))]);
  }
  // Delete the database only after the server that had it open is gone.
  for (const f of [db, `${db}-wal`, `${db}-shm`]) fs.rmSync(f, { force: true });
}
