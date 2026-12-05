#!/usr/bin/env node
// Three-way template sync: compares each template-managed file across
//   base   = the template version this app was created from (or last synced to)
//   theirs = the template version you're syncing to
//   ours   = the app's current file
// and sorts it into what's safe to apply and what needs judgment. Used by /template-sync.
//
//   node scripts/template-sync.mjs --template <git URL or local clone> [--from v3.3.0] [--to v3.4.0] [--apply] [--json]
//
// --from defaults to the version in CLAUDE.md ("Template: <url> v3.3.0"); --to defaults to the newest v* tag.
// Without --apply nothing is written. With --apply only *safe* changes are written; everything that needs a
// decision goes to .template-sync/ for review (3-way merge drafts, upstream diffs for merged files).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

const APP = path.resolve(opt("app") ?? ".");
const OUT = path.join(APP, ".template-sync");
const git = (cwd, ...a) =>
  execFileSync("git", a, { cwd, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const fail = (msg) => {
  console.error(`template-sync: ${msg}`);
  process.exit(2);
};

// --- template source ---
let template = opt("template");
if (!template)
  fail("--template <git URL or local path> is required (it's in CLAUDE.md: 'Template: <url> vX.Y.Z').");
if (!fs.existsSync(template)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "template-sync-"));
  execFileSync("git", ["clone", "--quiet", template, dir], { stdio: "inherit" });
  template = dir;
}
template = path.resolve(template);

// --- versions ---
const semver = (t) => t.replace(/^v/, "").split(".").map(Number);
const cmp = (a, b) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
const tags = git(template, "tag", "-l", "v*")
  .toString()
  .split("\n")
  .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
  .sort(cmp);
if (tags.length === 0) fail("the template has no vX.Y.Z tags.");

let from = opt("from");
if (!from) {
  const claude = path.join(APP, "CLAUDE.md");
  const m = fs.existsSync(claude) && /Template:.*?\b(v\d+\.\d+\.\d+)\b/.exec(fs.readFileSync(claude, "utf8"));
  if (!m) fail("no --from given and no 'Template: <url> vX.Y.Z' line in CLAUDE.md.");
  from = m[1];
}
const to = opt("to") ?? tags.at(-1);
for (const t of [from, to])
  if (!tags.includes(t)) fail(`tag ${t} not found in the template (have: ${tags.join(", ")}).`);
if (cmp(from, to) > 0) fail(`--from ${from} is newer than --to ${to}.`);

// --- manifest (read at the target version) ---
const show = (tag, file) => {
  try {
    return git(template, "show", `${tag}:${file}`);
  } catch {
    return null; // file doesn't exist at that version
  }
};
const manifestRaw = show(to, "template.json");
if (!manifestRaw) fail(`template.json missing at ${to}.`);
const manifest = JSON.parse(manifestRaw.toString());
const under = (file, prefixes) => prefixes.some((p) => (p.endsWith("/") ? file.startsWith(p) : file === p));
const lsTree = (tag) =>
  git(template, "ls-tree", "-r", "--name-only", tag).toString().split("\n").filter(Boolean);
const excluded = (f) => under(f, manifest.templateOnly ?? []) || under(f, manifest.removedAtBootstrap ?? []);

const files = new Set();
for (const tag of [from, to])
  for (const f of lsTree(tag)) if (under(f, manifest.managed) && !excluded(f)) files.add(f);
const readOurs = (f) => {
  const p = path.join(APP, f);
  return fs.existsSync(p) ? fs.readFileSync(p) : null;
};
const same = (a, b) => (a === null && b === null) || (a !== null && b !== null && Buffer.compare(a, b) === 0);
// Formatters (Prettier in apps) re-pad tables, re-wrap and re-space text. That isn't an edit, so text files are
// also compared with whitespace and table padding ignored.
const TEXT = /\.(md|json|ya?ml|m?js|ts|tsx|sh|txt)$|(^|\/)\.[a-z]+ignore$|(^|\/)pre-commit$/;
const norm = (buf) =>
  buf
    .toString("utf8")
    .replace(/\s+/g, " ")
    .replace(/ ?\| ?/g, "|")
    .replace(/-{3,}/g, "---")
    .trim();
const sameContent = (f, a, b) =>
  same(a, b) || (a !== null && b !== null && TEXT.test(f) && norm(a) === norm(b));

// --- classify managed files ---
const report = { from, to, template: opt("template"), safe: [], conflicts: [], merged: [], skipped: [] };
for (const f of [...files].sort()) {
  const base = show(from, f);
  const theirs = show(to, f);
  const ours = readOurs(f);
  const entry = { file: f };
  if (same(base, theirs)) continue; // template didn't change it
  if (sameContent(f, ours, theirs)) {
    report.skipped.push({ ...entry, why: "already up to date" });
  } else if (sameContent(f, ours, base)) {
    const formattingOnly = !same(ours, base);
    report.safe.push({
      ...entry,
      action: theirs === null ? "delete" : base === null ? "add" : "update",
      ...(formattingOnly && { formattingOnly }),
    });
  } else if (ours === null && base !== null) {
    report.conflicts.push({ ...entry, why: "you deleted it; the template changed it" });
  } else if (ours !== null && base === null && theirs !== null) {
    report.conflicts.push({ ...entry, why: "the template added a file where you already have one" });
  } else if (theirs === null) {
    report.conflicts.push({ ...entry, why: "the template removed it; you changed it" });
  } else {
    report.conflicts.push({ ...entry, why: "both you and the template changed it" });
  }
}

// --- merged files: report the upstream diff; Claude applies it into the app's own version ---
for (const f of manifest.merged ?? []) {
  const base = show(from, f);
  const theirs = show(to, f);
  if (same(base, theirs)) continue;
  report.merged.push({ file: f });
}

// --- apply ---
if (flag("apply")) {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const { file, action } of report.safe) {
    const p = path.join(APP, file);
    if (action === "delete") fs.rmSync(p, { force: true });
    else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, show(to, file));
    }
  }
  const stash = (file, suffix, content) => {
    const p = path.join(OUT, `${file}.${suffix}`);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content ?? "");
    return path.relative(APP, p);
  };
  for (const c of report.conflicts) {
    const base = show(from, c.file);
    const theirs = show(to, c.file);
    const ours = readOurs(c.file);
    c.base = stash(c.file, "base", base);
    c.theirs = stash(c.file, "theirs", theirs);
    if (base && theirs && ours) {
      // A 3-way merge draft with conflict markers where the edits overlap.
      const draft = stash(c.file, "merged", "");
      const oursCopy = stash(c.file, "ours", ours);
      try {
        execFileSync(
          "git",
          ["merge-file", "-p", "-L", "yours", "-L", from, "-L", to, oursCopy, c.base, c.theirs],
          {
            cwd: APP,
            stdio: ["ignore", fs.openSync(path.join(APP, draft), "w"), "ignore"],
          },
        );
        c.mergedCleanly = true;
      } catch (e) {
        c.mergedCleanly = false;
        c.conflictHunks = e.status;
      }
      c.draft = draft;
    }
  }
  for (const m of report.merged) {
    const base = show(from, m.file);
    const theirs = show(to, m.file);
    const a = stash(m.file, "base", base);
    const b = stash(m.file, "theirs", theirs);
    let diff = "";
    try {
      execFileSync("git", ["diff", "--no-index", "--", a, b], { cwd: APP });
    } catch (e) {
      diff = e.stdout?.toString() ?? "";
    }
    m.upstreamDiff = stash(m.file, "upstream.diff", diff);
  }
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
}

// --- output ---
if (flag("json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const line = (s) => console.log(s);
  line(`Template sync ${from} → ${to}${flag("apply") ? " (applied safe changes)" : " (dry run)"}`);
  line(`  safe to apply (you never changed these): ${report.safe.length}`);
  for (const s of report.safe)
    line(
      `    ${s.action.padEnd(6)} ${s.file}${s.formattingOnly ? "  (your copy differed only in formatting)" : ""}`,
    );
  line(`  need a decision (you changed them too): ${report.conflicts.length}`);
  for (const c of report.conflicts)
    line(
      `    ${c.file}: ${c.why}${c.mergedCleanly === true ? " (draft merged cleanly)" : c.mergedCleanly === false ? ` (draft has conflicts)` : ""}`,
    );
  line(`  merge upstream changes into your own copy: ${report.merged.length}`);
  for (const m of report.merged) line(`    ${m.file}`);
  if (report.skipped.length) line(`  already up to date: ${report.skipped.length}`);
  if (flag("apply") && (report.conflicts.length || report.merged.length))
    line(`  Review material: .template-sync/ (delete it when done)`);
}
