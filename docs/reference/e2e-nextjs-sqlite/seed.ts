import type { DB } from "./db";

export const SAMPLE_BOOKS: { title: string; author: string; read: boolean }[] = [
  { title: "The Pragmatic Programmer", author: "David Thomas, Andrew Hunt", read: true },
  { title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", read: false },
  { title: "The Design of Everyday Things", author: "Don Norman", read: true },
  { title: "Thinking in Systems", author: "Donella Meadows", read: false },
];

/**
 * Add one book and return its id. Tests create records through helpers like this one (one per
 * main table), never inline INSERTs, so a new required field only has to be added here.
 */
export function addBook(
  db: DB,
  { title, author = "", readAt = null }: { title: string; author?: string; readAt?: string | null },
): number {
  const result = db
    .prepare("INSERT INTO books (title, author, read_at) VALUES (?, ?, ?)")
    .run(title, author, readAt);
  return Number(result.lastInsertRowid);
}

/** Replace all books with the sample set. */
export function seed(db: DB): void {
  reset(db);
  for (const b of SAMPLE_BOOKS)
    addBook(db, { title: b.title, author: b.author, readAt: b.read ? "2026-11-01" : null });
}

/** Empty the database between tests. */
export function reset(db: DB): void {
  db.exec("DELETE FROM books");
}
