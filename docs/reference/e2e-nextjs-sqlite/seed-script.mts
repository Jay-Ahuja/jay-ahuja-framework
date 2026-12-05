// npm run db:seed [-- <dbfile>] — sample data through the app's own migrations.
import { openDb, dbPath } from "../lib/db.ts";
import { seed } from "../lib/seed.ts";

const file = process.argv[2] ?? dbPath();
seed(openDb(file));
console.log(`Seeded ${file}`);
