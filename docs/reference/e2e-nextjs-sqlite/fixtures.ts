import { test as base, expect } from "@playwright/test";
import { openDb, type DB } from "../lib/db";
import { reset, seed } from "../lib/seed";

/**
 * `db`: the same database file the app server uses, opened through the app's own
 * migrations. Automatic: EVERY test starts with an empty database, whether or not it
 * asks for `db` (so tests never depend on run order). Call seed(db) for sample data.
 * `consoleErrors`: fails the test if the page logs a console error.
 */
export const test = base.extend<{ db: DB; consoleErrors: string[] }>({
  db: [
    async ({}, provide) => {
      if (process.env.E2E_BASE_URL) {
        // Live mode: never touch any database. A @live test that asks for `db` fails loudly.
        await provide(
          new Proxy({} as DB, {
            get() {
              throw new Error("The db fixture is disabled against a deployed site (E2E_BASE_URL).");
            },
          }),
        );
        return;
      }
      const db = openDb(process.env.SHELF_DB!);
      reset(db);
      await provide(db);
      db.close();
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, provide) => {
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await provide(errors);
      expect(errors, "console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect, seed };
