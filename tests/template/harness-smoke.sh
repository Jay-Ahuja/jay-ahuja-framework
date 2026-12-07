#!/usr/bin/env bash
# Weekly smoke test: does the reference harness in docs/reference/ still work on a fresh, latest Next.js app?
# Scaffolds an app, applies the reference files the way their README says, then runs every check.
#   bash tests/template/harness-smoke.sh            (set PW_CHANNEL=chrome to use an installed Chrome)
set -euo pipefail
TEMPLATE="$(cd "$(dirname "$0")/../.." && pwd)"
REF="$TEMPLATE/docs/reference/e2e-nextjs-sqlite"
PRE="$TEMPLATE/docs/reference/pre-commit"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
step() { printf '\n== %s\n' "$*"; }

step "Scaffold the latest Next.js"
cd "$WORK"
npx --yes create-next-app@latest app --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --yes >/dev/null
cd app
git init -q && git config user.email smoke@example.com && git config user.name smoke
NEXT_VERSION="$(node -p 'require("next/package.json").version')"
echo "Next.js $NEXT_VERSION"

step "Overlay the fixture app"
cp -R "$TEMPLATE/tests/template/fixture-app/app" "$TEMPLATE/tests/template/fixture-app/lib" .

step "Apply docs/reference as its README says"
mkdir -p e2e scripts .githooks
cp "$REF/playwright.config.ts" "$REF/tsconfig.build.json" "$REF/vitest.config.mts" .
cp "$REF/fixtures.ts" "$REF/teardown.ts" "$REF/smoke.spec.ts" e2e/
cp "$REF/seed.ts" lib/seed.ts
cp "$REF/seed-script.mts" scripts/seed.mts
cp "$REF/screens.mjs" scripts/screens.mjs
cp "$PRE/pre-commit" .githooks/ && chmod +x .githooks/pre-commit
cp "$PRE/.prettierrc.json" "$PRE/.prettierignore" .
node - <<'JS'
const fs = require("fs");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
pkg.type = "module";
pkg.engines = { node: ">=22.13" };
Object.assign(pkg.scripts, {
  lint: "eslint --max-warnings=0",
  typecheck: "next typegen && tsc --noEmit",
  test: "vitest run --passWithNoTests",
  e2e: "playwright test",
  "db:seed": "node scripts/seed.mts",
  screens: "node scripts/screens.mjs",
  prepare: "git config core.hooksPath .githooks || true",
  format: "prettier --write .",
  "format:check": "prettier --check .",
  check: "npm run format:check && npm run lint && npm run typecheck && npm test",
});
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
const ts = JSON.parse(fs.readFileSync("tsconfig.json", "utf8"));
ts.compilerOptions.allowImportingTsExtensions = true;
fs.writeFileSync("tsconfig.json", JSON.stringify(ts, null, 2) + "\n");
let cfg = fs.readFileSync("next.config.ts", "utf8");
cfg = cfg.replace(/(const nextConfig: NextConfig = \{)/, '$1\n  typescript: { tsconfigPath: "tsconfig.build.json" },');
if (!cfg.includes("tsconfigPath")) throw new Error("could not set typescript.tsconfigPath in next.config.ts");
fs.writeFileSync("next.config.ts", cfg);
JS
npm install --silent -D @types/node@^22 vitest@latest @playwright/test@latest prettier@latest
npm install --silent
if [ -z "${PW_CHANNEL:-}" ]; then npx playwright install --with-deps chromium >/dev/null; fi
rm -f public/*.svg
npm run --silent format >/dev/null

step "check (format, lint 0 warnings, typecheck, unit tests)"
npm run --silent check

step "build"
npm run --silent build

step "e2e twice in a row (order independence)"
npx playwright test --repeat-each=2

step "screens: seeded screenshots at every viewport, no server or database left behind"
npm run --silent screens -- / home --seed
for w in 375 1280; do test -s "test-results/screenshots/home-$w.png" || { echo "screens did not save home-$w.png"; exit 1; }; done
if ls "${TMPDIR:-/tmp}"/screens-*.db >/dev/null 2>&1; then echo "screens left a temp database behind"; exit 1; fi

step "live mode: only @live tests may run, and they never touch a database"
PORT=4777
LIVE_DB="$WORK/live.db"
SHELF_DB="$LIVE_DB" npx next start -p "$PORT" >/dev/null 2>&1 &
SERVER=$!
for _ in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT" && break; sleep 0.5; done
OUT="$(E2E_BASE_URL="http://localhost:$PORT" npx playwright test 2>&1)"
kill "$SERVER"
echo "$OUT" | tail -3
echo "$OUT" | grep -q "1 passed" || { echo "live mode ran the wrong tests"; exit 1; }

step "pre-commit blocks a badly formatted file"
git add -A && git commit -qm init
printf 'export const x   =   1\n' > lib/ugly.ts && git add lib/ugly.ts
if git commit -qm ugly 2>/dev/null; then echo "pre-commit let a formatting error through"; exit 1; fi

printf '\nHarness smoke: PASS on Next.js %s\n' "$NEXT_VERSION"
