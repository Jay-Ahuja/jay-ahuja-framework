import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type DB = DatabaseSync;

// Each entry runs once, in order. Append new migrations; never edit old ones.
const MIGRATIONS: string[] = [
  `CREATE TABLE books (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     author TEXT NOT NULL DEFAULT '',
     read_at TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
];

export function migrate(db: DB): void {
  const { user_version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}

/** Open and migrate a database. ":memory:" for unit tests. */
export function openDb(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 2000");
  migrate(db);
  return db;
}

export const dbPath = () => process.env.SHELF_DB ?? path.join(process.cwd(), "data", "shelf.db");

let shared: DB | undefined;
export function getDb(): DB {
  shared ??= openDb(dbPath());
  return shared;
}
