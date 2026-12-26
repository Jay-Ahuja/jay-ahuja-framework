// Tests for the plugin builds (scripts/template/plugins.mjs) and the setup script they carry.
// Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const AGENTS = ["claude", "codex", "antigravity"];
// template-sync can't update an app whose skills come from a plugin. build-spec's sessions are Claude Code's or Codex's
// (docs/specs/01-unattended-build.md), so Antigravity's plugin doesn't have it.
const LEFT_OUT = {
  claude: ["template-sync"],
  codex: ["template-sync"],
  antigravity: ["template-sync", "build-spec"],
};
const SKILLS = fs.readdirSync(path.join(ROOT, ".claude/skills"));
const SHIPPED = (agent) => SKILLS.filter((s) => !LEFT_OUT[agent].includes(s));
/** How each agent's plugin writes a command. */
const TYPED = { claude: "/callista:", codex: "$callista:", antigravity: "/" };

const temp = (t, name) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const walk = (dir, at = "") =>
  fs
    .readdirSync(path.join(dir, at), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(dir, path.join(at, e.name)) : [path.join(at, e.name)]))
    .sort();
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const json = (...p) => JSON.parse(read(...p));
const plugin = (agent) => path.join(ROOT, "plugins", agent);
const skill = (agent, name) => read(plugin(agent), "skills", name, "SKILL.md");

// A copy of what the build reads, so a test can change a source file.
function copyOfTemplate(t) {
  const dir = temp(t, "plugins");
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  for (const f of files.split("\n").filter((f) => f && !f.startsWith("tests/")))
    if (fs.existsSync(path.join(ROOT, f))) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }
  return dir;
}
const build = (dir, ...args) =>
  spawnSync("node", [path.join(dir, "scripts/template/plugins.mjs"), ...args], { encoding: "utf8" });
function change(file, from, to) {
  const text = fs.readFileSync(file, "utf8");
  assert.equal(text.split(from).length, 2, `${file} has exactly one "${from}"`);
  fs.writeFileSync(
    file,
    text.replace(from, () => to),
  );
}

// --- what a build holds ------------------------------------------------------------------------
for (const agent of AGENTS) {
  test(`${agent}: every skill except ${LEFT_OUT[agent].join(" and ")}, and the manifest has the template's version`, () => {
    assert.deepEqual(fs.readdirSync(path.join(plugin(agent), "skills")).sort(), SHIPPED(agent).sort());
    const manifest = json(plugin(agent), agent === "claude" ? ".claude-plugin/plugin.json" : "plugin.json");
    assert.equal(manifest.name, "callista");
    assert.equal(manifest.version, read(ROOT, "VERSION").trim());
    assert.equal(read(plugin(agent), "LICENSE"), read(ROOT, "LICENSE"));
  });

  test(`${agent}: every bundled file a skill points at is there, and nothing points at the template's folders`, () => {
    const dir = agent === "claude" ? "${CLAUDE_SKILL_DIR}" : "<skill>";
    let found = 0;
    for (const name of SHIPPED(agent)) {
      const text = skill(agent, name);
      for (const [, p] of text.matchAll(/(?:\$\{CLAUDE_SKILL_DIR\}|<skill>)\/([\w./-]*[\w/])/g)) {
        found++;
        assert.ok(fs.existsSync(path.join(plugin(agent), "skills", name, p)), `${name} points at ${p}`);
      }
      assert.ok(!text.includes(agent === "claude" ? "<skill>" : "${CLAUDE"), `${name}: another agent's path`);
      assert.ok(!text.includes(`${dir}/${dir}`), `${name}: the folder is there twice`);
      const rest = text.replaceAll(new RegExp(`${dir.replace(/[${}]/g, "\\$&")}/[\\w./-]+`, "g"), "");
      assert.doesNotMatch(
        rest,
        /docs\/reference|(specs|tasks)\/TEMPLATE|agent-files|cross-review\.mjs|template-pr\.mjs|build-spec\.mjs|template\.json|template-sync/,
        name,
      );
      if (agent === "antigravity") assert.doesNotMatch(text, /build-spec/, name);
    }
    assert.ok(found >= 8, `only ${found} bundled paths found`);
  });

  test(`${agent}: bundled files are the template's own`, () => {
    const at = path.join(plugin(agent), "skills");
    const same = {
      "build/scripts/cross-review.mjs": "scripts/cross-review.mjs",
      "retro/scripts/template-pr.mjs": "scripts/template-pr.mjs",
      "deploy/references/deploy-wizard.sh": "docs/reference/deploy-wizard.sh",
      "bootstrap-project/references/e2e-vite-indexeddb/testHooks.ts":
        "docs/reference/e2e-vite-indexeddb/testHooks.ts",
      "bootstrap-project/references/e2e-nextjs-sqlite/seed.ts": "docs/reference/e2e-nextjs-sqlite/seed.ts",
      "bootstrap-project/references/pre-commit/pre-commit": "docs/reference/pre-commit/pre-commit",
    };
    for (const [ours, source] of Object.entries(same)) assert.equal(read(at, ours), read(ROOT, source), ours);
    const hook = fs.statSync(path.join(at, "bootstrap-project/references/pre-commit/pre-commit"));
    assert.ok(hook.mode & 0o100, "the pre-commit hook stays executable");
  });
}

test("commands are written the way each agent takes them", () => {
  const bare = new RegExp(`(^|[^\\w./<$-])[/$](${SKILLS.join("|")})(?![\\w/-])`, "m");
  const all = (agent) =>
    walk(plugin(agent))
      .filter((f) => /\.(md|toml)(\.tmpl)?$/.test(f)) // what an agent reads as instructions; code stays the template's
      .map((f) => [f, read(plugin(agent), f)]);
  for (const agent of ["claude", "codex"])
    for (const [f, text] of all(agent)) assert.doesNotMatch(text, bare, `${agent}/${f}`);
  assert.match(skill("claude", "interview"), /`\/callista:build <spec path> milestone 1`/);
  assert.match(skill("codex", "interview"), /`\$callista:build <spec path> milestone 1`/);
  assert.match(skill("antigravity", "interview"), /`\/build <spec path> milestone 1`/);
  for (const [f, text] of all("antigravity")) assert.doesNotMatch(text, /callista:/, f);
  assert.match(skill("claude", "build"), /Spawn the `callista:reviewer` subagent/);
  assert.match(skill("codex", "build"), /Spawn the `reviewer` subagent/);
});

test("interview offers /build-spec when it hands off, in each plugin that has it", () => {
  assert.match(
    read(ROOT, ".claude/skills/interview/SKILL.md"),
    /`\/build-spec <spec path>`, which only the user can start/,
  );
  for (const agent of ["claude", "codex"])
    assert.ok(
      skill(agent, "interview").includes(
        `\`${TYPED[agent]}build-spec <spec path>\`, which only the user can start`,
      ),
      agent,
    );
  assert.doesNotMatch(skill("antigravity", "interview"), /build-spec/);
});

for (const agent of ["claude", "codex"])
  test(`${agent}: build-spec comes with its script, the template's own, and gives the command that runs that one`, () => {
    const at = path.join(plugin(agent), "skills/build-spec");
    assert.equal(read(at, "scripts/build-spec.mjs"), read(ROOT, "scripts/build-spec.mjs"));
    const dir = agent === "claude" ? "${CLAUDE_SKILL_DIR}" : "<skill>";
    const text = skill(agent, "build-spec");
    const flags = agent === "claude" ? "[--from <n>]" : "--agent codex [--from <n>]"; // its script is for one agent
    assert.ok(text.includes(`\nnode "${dir}/scripts/build-spec.mjs" <spec path> ${flags}\n`));
    assert.doesNotMatch(text, agent === "claude" ? /--agent|Codex's|`codex`/ : /Claude Code's|`claude`/);
    // Claude Code puts the folder in for ${CLAUDE_SKILL_DIR} in a skill's text, not in its description.
    const [, description] = /^description: (.*)$/m.exec(text);
    assert.doesNotMatch(description, /build-spec\.mjs|CLAUDE_SKILL_DIR|<skill>/);
    assert.ok(text.includes(`\`${TYPED[agent]}interview <spec path>\``), "in the agent's own words");
    // The command a run prints names this version's folder, which an update can take away.
    assert.match(
      read(plugin(agent), "README.md"),
      new RegExp(
        `To go on with a run after an update, ask \`\\${TYPED[agent]}build-spec\` for its command again`,
      ),
    );
  });

test("skills stand down in a project that isn't set up; setup leaves the mark they look for", (t) => {
  for (const agent of AGENTS) {
    for (const name of SHIPPED(agent)) {
      const says = skill(agent, name).includes("**If AGENTS.md has no `Template:` line");
      assert.equal(says, !["bootstrap-project", "explain-code"].includes(name), `${agent}/${name}`);
    }
    const app = temp(t, "project");
    setup(agent, app);
    assert.match(read(app, "AGENTS.md"), /^Template: /m);
  }
});

test("bootstrap and interview both set the project up in full, whichever comes first", () => {
  for (const agent of AGENTS)
    for (const name of ["bootstrap-project", "interview"]) {
      const start = skill(agent, name).split(/^1\. /m)[0];
      for (const step of ["`git init`", "setup.mjs", "kept yours", "`Template:` line"])
        assert.ok(start.includes(step), `${agent}/${name}: ${step}`);
    }
});

test("claude: an app that another agent's plugin set up gets the settings it lacks", () => {
  // Not only build: /interview on its own goes on in a project that's already set up.
  for (const name of SHIPPED("claude").filter((s) => !["explain-code", "bootstrap-project"].includes(s)))
    assert.match(skill("claude", name), /If only `\.claude\/settings\.json` is missing/, name);
  for (const agent of ["codex", "antigravity"])
    assert.doesNotMatch(skill(agent, "build"), /If only `\.claude\/settings/);
});

test("a skill explains <skill> when it uses it, and only then", () => {
  for (const agent of ["codex", "antigravity"])
    for (const name of SHIPPED(agent)) {
      const text = skill(agent, name);
      assert.equal(text.includes("`<skill>` is the folder"), text.includes("<skill>/"), `${agent}/${name}`);
    }
});

test("the second review runs in an app that a plugin set up, with the reviewer's instructions, or the app's own if it has them", (t) => {
  const rule = "You are a strict, read-only code reviewer.";
  for (const agent of AGENTS) {
    const dir = temp(t, "second-review");
    const app = path.join(dir, "app");
    const git = (...a) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: app });
    fs.mkdirSync(app);
    git("init", "-q");
    setup(agent, app);
    git("add", "-A");
    git("commit", "-qm", "base");
    fs.writeFileSync(path.join(app, "new.txt"), "a change\n");
    fs.mkdirSync(path.join(dir, "bin"));
    // Takes the prompt on stdin and prints its reply, like claude 2.1.354 (see cross-review.test.mjs).
    fs.writeFileSync(
      path.join(dir, "bin/claude"),
      `#!/usr/bin/env node
if (process.argv[2] === "--version") { console.log("stand-in 1.0"); process.exit(0); }
const prompt = require("fs").readFileSync(0, "utf8");
console.log("- **Verdict:** ship\\n- told to be strict: " + prompt.includes(${JSON.stringify(rule)}) + ", the app's way: " + prompt.includes("Review it our way."));
`,
      { mode: 0o755 },
    );
    const script = path.join(plugin(agent), "skills/build/scripts/cross-review.mjs");
    const review = () => {
      const r = spawnSync("node", [script, "claude", "--base", "HEAD"], {
        cwd: app,
        input: "Goal: a change",
        encoding: "utf8",
        env: { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}` },
      });
      assert.equal(r.status, 0, `${agent}: ${r.stderr}`);
      return r.stdout;
    };
    assert.match(review(), /told to be strict: true, the app's way: false/, agent);
    fs.mkdirSync(path.join(app, ".claude/agents"), { recursive: true });
    fs.writeFileSync(path.join(app, ".claude/agents/reviewer.md"), "Review it our way.\n");
    assert.match(review(), /told to be strict: false, the app's way: true/, agent);
  }
});

test("guardrails only tells people to edit settings their app has", (t) => {
  for (const agent of AGENTS) {
    const app = temp(t, "project");
    setup(agent, app);
    const text = read(app, "docs/guardrails.md");
    const has = fs.existsSync(path.join(app, ".claude/settings.json"));
    assert.equal(text.includes("Bash(git merge:*)"), has, agent);
    assert.equal(text.includes("- **Blocked:** reading `.env` files, force-pushing."), has, agent);
  }
});

test("skills only the user starts are still marked in each build", () => {
  const mine = SKILLS.filter((s) =>
    read(ROOT, ".claude/skills", s, "SKILL.md").includes("disable-model-invocation: true"),
  );
  assert.ok(mine.includes("deploy") && mine.includes("build-spec"));
  for (const s of mine) {
    if (SHIPPED("claude").includes(s)) assert.match(skill("claude", s), /^disable-model-invocation: true$/m);
    if (SHIPPED("codex").includes(s))
      assert.match(
        read(plugin("codex"), "skills", s, "agents/openai.yaml"),
        /allow_implicit_invocation: false/,
      );
    // Before anything else, so an agent that opened the file by itself stops there.
    for (const agent of AGENTS.filter((a) => SHIPPED(a).includes(s)))
      assert.match(skill(agent, s), /^---\n[^]*?\n---\n\n\*\*Only the user starts this skill\.\*\*/);
  }
});

test("the marketplace files point at each agent's build", () => {
  const claude = json(ROOT, ".claude-plugin/marketplace.json");
  assert.deepEqual([claude.name, claude.plugins[0].name], ["callista", "callista"]);
  assert.equal(path.join(ROOT, claude.plugins[0].source), plugin("claude"));
  const codex = json(ROOT, ".agents/plugins/marketplace.json");
  assert.deepEqual([codex.name, codex.plugins[0].name], ["callista", "callista"]);
  assert.equal(path.join(ROOT, codex.plugins[0].source.path), plugin("codex"));
});

test("new apps made from the template don't get the plugins", () => {
  const { templateOnly } = json(ROOT, "template.json");
  for (const p of ["plugins/", ".claude-plugin/", ".agents/plugins/"]) assert.ok(templateOnly.includes(p), p);
});

// --- git-guard ---------------------------------------------------------------------------------
const PUSH = "git push --force origin main";
function guard(command, cwd, env, input) {
  const r = spawnSync("sh", ["-c", command], {
    cwd,
    env: { ...process.env, ...env },
    input: JSON.stringify(input),
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("claude: the plugin's own hook blocks a force-push", (t) => {
  const [group] = json(plugin("claude"), "hooks/hooks.json").hooks.PreToolUse;
  assert.equal(group.matcher, "Bash");
  const cwd = temp(t, "project");
  const answer = guard(
    group.hooks[0].command,
    cwd,
    { CLAUDE_PLUGIN_ROOT: plugin("claude") },
    { tool_input: { command: PUSH }, cwd },
  );
  assert.equal(answer.hookSpecificOutput.permissionDecision, "deny");
});

test("antigravity: the plugin's own hook, run from the plugin's folder, blocks a force-push and asks about a push", (t) => {
  const [group] = json(plugin("antigravity"), "hooks.json")["git-guard"].PreToolUse;
  assert.equal(group.matcher, "run_command|read_file");
  const ask = (CommandLine) =>
    guard(
      group.hooks[0].command,
      plugin("antigravity"),
      {},
      { toolCall: { args: { CommandLine } }, cwd: temp(t, "project") },
    ).decision;
  assert.equal(ask(PUSH), "deny");
  assert.equal(ask("git push origin main"), "force_ask");
});

test("codex: the plugin has no hook; setup puts git-guard, its rules and the reviewer in the app together", (t) => {
  assert.ok(!fs.existsSync(path.join(plugin("codex"), "hooks")));
  assert.ok(!("extensions" in json(plugin("codex"), "plugin.json")));
  const app = temp(t, "project");
  execFileSync("git", ["init", "-q"], { cwd: app });
  setup("codex", app);
  const [group] = json(app, ".codex/hooks.json").hooks.PreToolUse;
  const answer = guard(group.hooks[0].command, app, {}, { tool_input: { command: PUSH }, cwd: app });
  assert.equal(answer.hookSpecificOutput.permissionDecision, "deny");
  assert.match(read(app, ".codex/rules/git-guard.rules"), /pattern = \["git","push"\]/);
  assert.match(read(app, ".codex/config.toml"), /approvals_reviewer = "user"/);
  assert.match(read(app, ".codex/agents/reviewer.toml"), /name = "reviewer"/);
});

test("codex: every skill but explain-code first checks that git-guard is on, with a command that's safe when it isn't", (t) => {
  const check = /check that git-guard is on: run `([^`]+)`/i;
  for (const name of SHIPPED("codex")) {
    const found = check.exec(skill("codex", name));
    assert.equal(found !== null, name !== "explain-code", name);
    if (found)
      assert.ok(
        found.index < skill("codex", name).search(/^(1\.|## 1|# Grilling)/m) || name === "grilling",
        name,
      );
  }
  for (const agent of ["claude", "antigravity"]) assert.doesNotMatch(skill(agent, "build"), check);
  const [, command] = check.exec(skill("codex", "bootstrap-project"));
  const app = temp(t, "project");
  execFileSync("git", ["init", "-q"], { cwd: app });
  setup("codex", app);
  const hook = json(app, ".codex/hooks.json").hooks.PreToolUse[0].hooks[0].command;
  const answer = guard(hook, app, {}, { tool_input: { command }, cwd: app });
  assert.match(answer.hookSpecificOutput.permissionDecisionReason, /git-guard/);
  assert.doesNotMatch(command, /\.env(\.local|\.production|\.development)?$/, "can't print a real .env file");
});

// --- setup -------------------------------------------------------------------------------------
const SETUP = "skills/bootstrap-project/scripts/setup.mjs";
function setup(agent, app, options = {}) {
  const r = spawnSync("node", [path.join(plugin(agent), SETUP), "--app", app], {
    encoding: "utf8",
    ...options,
  });
  return { status: r.status, out: r.stdout + r.stderr };
}
const COMMON = [
  ".claude/LICENSE",
  ".claude/rules/backend.md",
  ".claude/rules/frontend.md",
  ".claude/rules/testing.md",
  ".gitignore",
  "AGENTS.md",
  "CLAUDE.md",
  "docs/GLOSSARY.md",
  "docs/architecture.md",
  "docs/guardrails.md",
  "docs/progress.md",
  "docs/requirements.md",
];
const APP_FILES = {
  claude: [...COMMON, ".claude/settings.json"],
  codex: [
    ...COMMON,
    ".claude/hooks/codex-rules.mjs",
    ".claude/hooks/git-guard.mjs",
    ".codex/agents/reviewer.toml",
    ".codex/config.toml",
    ".codex/hooks.json",
    ".codex/rules/git-guard.rules",
  ],
  antigravity: COMMON,
};
for (const agent of AGENTS)
  test(`${agent}: setup writes the app's own files into an empty folder, and a second run changes nothing`, (t) => {
    const app = temp(t, "project");
    const first = setup(agent, app);
    assert.equal(first.status, 0, first.out);
    assert.deepEqual(walk(app), [...APP_FILES[agent]].sort());
    const agents = read(app, "AGENTS.md");
    assert.match(
      agents,
      new RegExp(`^Template: https://github\\.com/Jay-Ahuja/callista v${read(ROOT, "VERSION").trim()}$`, "m"),
    );
    assert.equal(read(app, ".claude/rules/testing.md"), read(ROOT, ".claude/rules/testing.md"));
    for (const f of walk(app).filter((f) => /\.(mjs|gitignore)$/.test(f)))
      assert.equal(read(app, f), read(ROOT, f), `${f} is the template's own`);
    for (const f of walk(app).filter((f) => /\.(md|toml)$/.test(f)))
      assert.doesNotMatch(
        read(app, f),
        /agent-files\.mjs|template-sync|build-spec\.mjs|docs\/GUIDE|docs\/start/,
        f,
      );
    // A command only the user starts, where the plugin has it.
    assert.equal(
      agents.includes(`\`${TYPED[agent]}build-spec\` (a whole spec, unattended)`),
      agent !== "antigravity",
    );
    assert.equal(
      walk(app).some((f) => read(app, f).includes("build-spec")),
      agent !== "antigravity",
    );

    const before = walk(app).map((f) => read(app, f));
    const second = setup(agent, app);
    assert.equal(second.status, 0);
    assert.match(second.out, /added: 0/);
    assert.deepEqual(
      walk(app).map((f) => read(app, f)),
      before,
    );
  });

test("claude: the app's settings allow the plugin's skills, keep the permissions, and don't run git-guard twice", (t) => {
  const app = temp(t, "project");
  setup("claude", app);
  const ours = json(app, ".claude/settings.json");
  const template = json(ROOT, ".claude/settings.json");
  assert.ok(!("hooks" in ours));
  assert.deepEqual(
    [ours.permissions.ask, ours.permissions.deny],
    [template.permissions.ask, template.permissions.deny],
  );
  assert.ok(ours.permissions.allow.includes("Skill(callista:build *)"));
  assert.equal(ours.permissions.allow.length, template.permissions.allow.length);
  assert.ok(!ours.permissions.allow.some((r) => /^Skill\((?!callista:)/.test(r)));
});

test("setup never changes a file that's already there, and says where its own version is", (t) => {
  const app = temp(t, "project");
  fs.mkdirSync(path.join(app, "docs"));
  fs.writeFileSync(path.join(app, "AGENTS.md"), "mine\n");
  fs.writeFileSync(path.join(app, "docs/progress.md"), "my notes\n");
  fs.symlinkSync("nowhere", path.join(app, "CLAUDE.md")); // a dangling link: writing would create its target
  const r = setup("claude", app);
  assert.equal(r.status, 0, r.out);
  assert.equal(read(app, "AGENTS.md"), "mine\n");
  assert.equal(read(app, "docs/progress.md"), "my notes\n");
  assert.ok(!fs.existsSync(path.join(app, "nowhere")));
  assert.match(r.out, /kept yours: 3/);
  const [, copy] = /AGENTS\.md\s+compare with (.+)$/m.exec(r.out);
  assert.match(fs.readFileSync(copy, "utf8"), /# Project instructions/);
  assert.ok(fs.existsSync(path.join(app, ".claude/settings.json")), "the missing ones are still added");
});

test("setup fails loudly when it can't write a file, instead of saying you already have it", (t) => {
  const app = temp(t, "project");
  fs.mkdirSync(path.join(app, "docs"), { mode: 0o500 });
  const r = setup("claude", app);
  fs.chmodSync(path.join(app, "docs"), 0o700);
  assert.equal(r.status, 1);
  assert.match(r.out, /EACCES/);
  assert.match(r.out, /added: [1-9]/, "says what it did add");
});

test("setup refuses arguments it doesn't know, instead of using the folder you're in", (t) => {
  for (const args of [["--app=elsewhere"], ["--app"], ["elsewhere"], ["--app", "x", "y"]]) {
    const cwd = temp(t, "project");
    const r = spawnSync("node", [path.join(plugin("claude"), SETUP), ...args], { cwd, encoding: "utf8" });
    assert.equal(r.status, 2, args.join(" "));
    assert.match(r.stderr, /Usage/);
    assert.deepEqual(walk(cwd), []);
  }
});

test("setup refuses your home folder", (t) => {
  const home = temp(t, "home");
  const r = setup("claude", home, { env: { ...process.env, HOME: home, USERPROFILE: home } });
  assert.equal(r.status, 1);
  assert.match(r.out, /home folder/);
  assert.deepEqual(walk(home), []);
});

// --- keeping the builds up to date -------------------------------------------------------------
test("--check passes here, and finds a changed source, a missing file and a left-over one; a build fixes all three", (t) => {
  const dir = copyOfTemplate(t);
  assert.equal(build(dir, "--check").status, 0, build(dir, "--check").stderr);
  fs.appendFileSync(path.join(dir, "docs/reference/deploy-wizard.sh"), "# changed\n");
  fs.rmSync(path.join(dir, "plugins/codex/plugin.json"));
  fs.mkdirSync(path.join(dir, "plugins/claude/skills/gone"));
  fs.writeFileSync(path.join(dir, "plugins/claude/skills/gone/old.md"), "left over\n");
  const hook = path.join(dir, "plugins/codex/skills/bootstrap-project/references/pre-commit/pre-commit");
  fs.chmodSync(hook, 0o644);
  const check = build(dir, "--check");
  assert.equal(check.status, 1);
  assert.match(check.stderr, /plugins\/claude\/skills\/deploy\/references\/deploy-wizard\.sh: out of date/);
  assert.match(check.stderr, /plugins\/codex\/plugin\.json: missing/);
  assert.match(check.stderr, /plugins\/claude\/skills\/gone\/old\.md: left over/);
  assert.match(check.stderr, /plugins\/codex\/.*pre-commit\/pre-commit: out of date/, "no longer executable");
  const template = spawnSync("node", [path.join(dir, "scripts/template/check.mjs")], { encoding: "utf8" });
  assert.match(template.stderr, /plugins\/codex\/plugin\.json: missing/, "CI's check says so too");
  assert.ok(fs.existsSync(path.join(dir, "plugins/claude/skills/gone/old.md")), "--check writes nothing");
  assert.equal(build(dir).status, 0);
  assert.ok(!fs.existsSync(path.join(dir, "plugins/claude/skills/gone")), "nor its empty folder");
  assert.equal(build(dir, "--check").status, 0);
});

test("the build stops when the text an edit replaces has changed, and writes nothing", (t) => {
  const dir = copyOfTemplate(t);
  change(
    path.join(dir, ".claude/skills/bootstrap-project/SKILL.md"),
    "Set up a new app from this template —",
    "Set up an app from this template —",
  );
  const r = build(dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /bootstrap-project\/SKILL\.md.*Set up a new app from this template/s);
  assert.equal(
    read(dir, "plugins/claude/skills/bootstrap-project/SKILL.md"),
    skill("claude", "bootstrap-project"),
  );
});

test("the build stops when an edit has no text for one of the plugins that has the skill, and writes nothing", (t) => {
  const dir = copyOfTemplate(t);
  change(
    path.join(dir, "scripts/template/plugin-edits.mjs"),
    "export const SKILL_EDITS = {",
    'export const SKILL_EDITS = {\n  "explain-code": [{ from: "Explain how a piece of code works", to: { claude: "a", codex: "b" } }],',
  );
  const r = build(dir);
  assert.equal(r.status, 1, r.stderr);
  assert.match(
    r.stderr,
    /explain-code\/SKILL\.md.*no text for antigravity.*Explain how a piece of code works/s,
  );
  assert.equal(read(dir, "plugins/claude/skills/explain-code/SKILL.md"), skill("claude", "explain-code"));
});

test("the build stops when an app's own file mentions one that's only in the template", (t) => {
  const dir = copyOfTemplate(t);
  fs.appendFileSync(path.join(dir, "docs/requirements.md"), "\nSee docs/GUIDE.md.\n");
  const r = build(dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /docs\/requirements\.md.*docs\/GUIDE/s);
});

test("macOS folder files don't end up in the plugins", (t) => {
  const dir = copyOfTemplate(t);
  for (const d of [".claude/skills", ".claude/rules", "plugins"])
    fs.writeFileSync(path.join(dir, d, ".DS_Store"), "x");
  const r = build(dir, "--check");
  assert.equal(r.status, 0, r.stderr);
});

test("the build stops when a skill starts to use a template file that isn't bundled", (t) => {
  const dir = copyOfTemplate(t);
  fs.appendFileSync(
    path.join(dir, ".claude/skills/polish/SKILL.md"),
    "\nFollow `docs/reference/pre-commit/README.md`.\n",
  );
  execFileSync("node", [path.join(dir, "scripts/agent-files.mjs"), "--app", dir]);
  const r = build(dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /polish\/SKILL\.md.*docs\/reference/s);
});
