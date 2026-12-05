import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/lib/db";

// Smallest page the reference smoke tests need: one h1, an empty state, and a live count.
export default function Home() {
  return (
    <main>
      <h1>Shelf</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Books />
      </Suspense>
    </main>
  );
}

async function Books() {
  await connection(); // without this, Next prerenders the count at build time (see the reference README)
  const { n } = getDb().prepare("SELECT COUNT(*) AS n FROM books").get() as { n: number };
  if (n === 0) return <p>No books yet</p>;
  return <p data-testid="book-count">{n === 1 ? "1 book" : `${n} books`}</p>;
}
