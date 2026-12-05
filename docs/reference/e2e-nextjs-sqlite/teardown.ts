import fs from "node:fs";

/** Delete this run's temporary database. */
export default function teardown() {
  const file = process.env.SHELF_DB;
  if (!file || !file.includes("shelf-e2e-")) return; // never touch a real database
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
}
