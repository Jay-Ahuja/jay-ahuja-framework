import type { DB } from "./db";

export const SAMPLE_BOOKS: { title: string; author: string; read: boolean }[] = [
  { title: "The Pragmatic Programmer", author: "David Thomas, Andrew Hunt", read: true },
  { title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", read: false },
  { title: "The Design of Everyday Things", author: "Don Norman", read: true },
  { title: "Thinking in Systems", author: "Donella Meadows", read: false },
];

/** Replace all books with the sample set. */
export function seed(db: DB): void {
  db.exec("DELETE FROM books");
  const insert = db.prepare("INSERT INTO books (title, author, read_at) VALUES (?, ?, ?)");
  for (const b of SAMPLE_BOOKS) insert.run(b.title, b.author, b.read ? "2026-11-01" : null);
}

/** Empty the database between tests. */
export function reset(db: DB): void {
  db.exec("DELETE FROM books");
}
