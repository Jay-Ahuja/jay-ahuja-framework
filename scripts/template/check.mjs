#!/usr/bin/env node
// Consistency checks for the template itself (run by template CI): node scripts/template/check.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const errors = [];
const err = (file, msg) => errors.push(`${path.relative(ROOT, file) || file}: ${msg}`);
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if ([".git", "node_modules", "test-results"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const files = walk(".");

// --- 1. Skill and agent frontmatter ---------------------------------------------------------
const KNOWN = new Set([
  "name",
  "description",
  "argument-hint",
  "disable-model-invocation",
  "user-invocable",
  "allowed-tools",
  "tools",
  "model",
  "when_to_use",
]);
const fmCache = new Map();
function frontmatter(file) {
  if (fmCache.has(file)) return fmCache.get(file);
  const fm = parseFrontmatter(file);
  fmCache.set(file, fm);
  return fm;
}
function parseFrontmatter(file) {
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return (err(file, "missing --- frontmatter --- at the top"), null);
  const fm = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (!kv) return (err(file, `frontmatter line isn't "key: value": ${line}`), null);
    let [, key, value] = kv;
    if (!KNOWN.has(key)) err(file, `unknown frontmatter field "${key}" (typo?)`);
    const quoted = /^(["']).*\1$/.test(value);
    // YAML pitfalls: a bare value starting with [ or { becomes a list/map; ": " or " #" inside changes its meaning.
    if (!quoted && (/^[[{&*!|>%@`]/.test(value) || value.includes(": ") || value.includes(" #")))
      err(file, `"${key}" must be quoted: YAML would not read it as plain text (${value.slice(0, 40)}…)`);
    fm[key] = quoted ? value.slice(1, -1) : value;
  }
  return fm;
}
const skills = fs.readdirSync(path.join(ROOT, ".claude/skills"));
for (const dir of skills) {
  const file = `.claude/skills/${dir}/SKILL.md`;
  if (!exists(file)) {
    err(file, "missing");
    continue;
  }
  const fm = frontmatter(file);
  if (!fm) continue;
  if (fm.name !== dir) err(file, `name "${fm.name}" must match its folder "${dir}"`);
  if (!fm.description) err(file, "description is required (it decides when the skill is used)");
  else if (fm.description.length > 1024)
    err(file, `description is ${fm.description.length} chars (max 1024)`);
  for (const b of ["disable-model-invocation", "user-invocable"])
    if (b in fm && !["true", "false"].includes(fm[b])) err(file, `${b} must be true or false`);
  if (fm["user-invocable"] === "false" && fm["disable-model-invocation"] === "true")
    err(file, "neither you nor Claude could ever run this skill");
}
for (const f of files.filter((f) => f.startsWith(".claude/agents/"))) frontmatter(f);

// --- 2. Slash commands mentioned anywhere must exist (built-ins excepted) -------------------
// Rules are read on every task they match. Each retro tends to add one, and a long file gets followed less reliably,
// so these caps make a new rule displace or merge with an old one. Words exclude frontmatter.
const WORD_CAPS = {
  "AGENTS.md": 800,
  "CLAUDE.md": 60, // an import; the rules belong in AGENTS.md
  ".claude/rules/testing.md": 720,
  ".claude/rules/frontend.md": 300,
  ".claude/rules/backend.md": 300,
};
for (const [file, cap] of Object.entries(WORD_CAPS)) {
  if (!exists(file)) continue;
  const body = fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words > cap)
    err(
      file,
      `${words} words, over the cap of ${cap}. Merge or sharpen an existing rule instead of adding one (see /retro).`,
    );
}

const BUILTIN = new Set([
  "clear",
  "compact",
  "plugin",
  "help",
  "config",
  "init",
  "model",
  "agents",
  "hooks",
  "permissions",
]);
const userSkills = new Set(
  skills.filter(
    (d) =>
      exists(`.claude/skills/${d}/SKILL.md`) &&
      frontmatter(`.claude/skills/${d}/SKILL.md`)?.["user-invocable"] !== "false",
  ),
);
// plugins/ is built from the files checked here, and written for apps, where other paths exist. See section 7.
// A spec names commands and files that don't exist until it's built.
const mdFiles = files.filter(
  (f) => f.endsWith(".md") && !f.startsWith("plugins/") && !/^docs\/specs\/\d/.test(f),
);
for (const f of mdFiles) {
  const text = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const [, cmd] of text.matchAll(/`\/([a-z][a-z-]+)[\s`]/g)) {
    if (!BUILTIN.has(cmd) && !userSkills.has(cmd)) err(f, `mentions /${cmd}, which isn't a skill here`);
  }
}

// --- 3. Paths mentioned in backticks and relative links must exist -------------------------
// Paths that only exist inside an app (created by bootstrap, /build, /deploy, …) are fine.
const APP_PATHS = [
  /^docs\/specs\/\d/,
  /^docs\/tasks\/\d/,
  /^docs\/reviews\//,
  /^docs\/retro-for-template\.md$/,
  /^docs\/images\/.*-\d{4}/,
  /^scripts\/deploy-wizard\.sh$/,
  /^scripts\/screens\.mjs$/,
  /^e2e\//,
  /^\.githooks\//,
  /^test-results\//,
  /^prototypes\//,
  /^lib\//,
  /^app\//,
  /^components\//,
  /^data\//,
  /^\.template-sync\//,
  /^\.github\/workflows\/ci\.yml$/,
];
const PLACEHOLDER = /[<>*{}$]|NN|YYYY|\.\.\./;
for (const f of mdFiles) {
  if (f.startsWith("docs/reference/") && f.endsWith("README.md")) continue; // describes files as they land in an app
  const text = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const [, p] of text.matchAll(/`((?:\.claude|docs|scripts|tests|\.github)\/[^`\s]+)`/g)) {
    if (PLACEHOLDER.test(p) || APP_PATHS.some((r) => r.test(p))) continue;
    if (!exists(p.replace(/[.,:;]$/, ""))) err(f, `refers to \`${p}\`, which doesn't exist`);
  }
  for (const [, link] of text.matchAll(/\]\(((?!https?:|#|mailto:)[^)\s]+)\)/g)) {
    const target = path.normalize(path.join(path.dirname(f), link.split("#")[0]));
    if (!exists(target)) err(f, `broken link to ${link}`);
  }
}

// --- 4. settings.json, hooks, manifest, version ---------------------------------------------
let settings;
try {
  settings = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude/settings.json"), "utf8"));
} catch (e) {
  err(".claude/settings.json", `invalid JSON: ${e.message}`);
}
for (const group of settings?.hooks?.PreToolUse ?? [])
  for (const h of group.hooks ?? []) {
    const m = /\$\{CLAUDE_PROJECT_DIR\}\/([^"\s]+)/.exec(h.command ?? "");
    if (m && !exists(m[1])) err(".claude/settings.json", `hook script ${m[1]} doesn't exist`);
  }
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "template.json"), "utf8"));
for (const key of ["templateOnly", "removedAtBootstrap", "managed", "merged", "generated"])
  for (const p of manifest[key] ?? [])
    if (!exists(p)) err("template.json", `${key} lists ${p}, which doesn't exist`);
const version = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
const top = /^## \[(\d+\.\d+\.\d+)\]/m.exec(fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8"));
if (!top) err("CHANGELOG.md", 'no "## [x.y.z] - date" entry found');
else if (top[1] !== version) err("VERSION", `is ${version} but the newest CHANGELOG entry is ${top[1]}`);

// --- 5. Nothing the template ships may be ignored by git (or it silently never reaches GitHub) ---
try {
  const ignored = execFileSync(
    "git",
    [
      "ls-files",
      "--others",
      "--ignored",
      "--exclude-standard",
      "--",
      ".claude",
      "docs",
      "scripts",
      "tests",
      ".github",
      "plugins",
      ".claude-plugin",
      ".agents",
    ],
    { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] },
  )
    .toString()
    .split("\n")
    .filter(Boolean);
  for (const f of ignored) err(f, "is ignored by .gitignore, so it would never be committed or reach GitHub");
} catch {
  // not a git checkout (e.g. an unzipped copy): nothing to check
}

// --- 6. The Codex and Antigravity copies match .claude/ --------------------------------------
try {
  execFileSync("node", [path.join(ROOT, "scripts/agent-files.mjs"), "--app", ROOT, "--check"], {
    stdio: "pipe",
  });
} catch (e) {
  errors.push(e.stderr.toString().trim());
}

// --- 7. The plugins match the files they're built from ----------------------------------------
try {
  execFileSync("node", [path.join(ROOT, "scripts/template/plugins.mjs"), "--check"], { stdio: "pipe" });
} catch (e) {
  errors.push(e.stderr.toString().trim());
}

// --- report ---------------------------------------------------------------------------------
if (errors.length) {
  console.error(`template check: ${errors.length} problem(s)\n` + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log(`template check: ok (${skills.length} skills, ${mdFiles.length} docs, version ${version})`);
