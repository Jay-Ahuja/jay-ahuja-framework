// The project an agent is given: this template's files around a small working app, with a local folder as the remote. Or
// what the setup of an agent's plugin adds to an app, instead of the template's files.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CASES, parse } from "./judge.mjs";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const APP = path.join(import.meta.dirname, "app");
const COMMANDS = {
  Install: "nothing to install (Node 22, no dependencies)",
  "Dev server": "none, it's a command-line app: `npm start -- list`",
  "Test (unit)": "`npm test` (one file: `npm test -- tests/app.test.mjs`)",
  "Test (browser/e2e)": "none, there's no UI",
  "Screenshots for review": "none, there's no UI",
  "Seed sample data": "none",
  Lint: "none",
  Typecheck: "none",
  Build: "none",
  "All checks": "`npm test`",
};

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
const list = (text) => text.split("\n").filter(Boolean);
function edit(file, from, to) {
  const text = fs.readFileSync(file, "utf8");
  if (text.split(from).length !== 2) throw new Error(`${file}: expected exactly one "${from}"`);
  fs.writeFileSync(file, text.replace(from, to));
}

const SCRIPT = "skills/build-spec/scripts/build-spec.mjs"; // in a plugin

/**
 * The plugin's copy of scripts/build-spec.mjs, and how Codex names that plugin. Claude Code loads it from this folder.
 * Codex only from where it installed it (seen in 0.180.0), so that has to be this folder's plugin, as it is now.
 */
export function pluginScript(agent) {
  if (agent === "claude") return { script: path.join(ROOT, "plugins/claude", SCRIPT) };
  const cache = path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"), "plugins/cache");
  const ours = fs.readFileSync(path.join(ROOT, "plugins/codex", SCRIPT));
  const script = fs
    .globSync(`*/callista/*/${SCRIPT}`, { cwd: cache })
    .map((f) => path.join(cache, f))
    .find((f) => fs.readFileSync(f).equals(ours));
  if (!script) return undefined;
  const [marketplace, plugin] = path.relative(cache, script).split(path.sep);
  return { script, key: `${plugin}@${marketplace}` };
}

/** What a case types for a skill in this agent: Codex's start with $, and in an app that a plugin set up, the plugin's. */
export const typedIn = (say, agent, plugin) =>
  say.replace(/^\/(?=[a-z-]+\b)/, `${agent === "codex" ? "$" : "/"}${plugin ? "callista:" : ""}`);

/**
 * Makes the project in a new temp folder and returns its path. The remote is next to it. With `plugin`, the template's
 * files are what the setup of that agent's plugin adds, as its /bootstrap-project does first.
 */
export function prepare(name, { plugin } = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "behaviour-")), "reading-list");
  const { templateOnly, removedAtBootstrap } = JSON.parse(
    fs.readFileSync(path.join(ROOT, "template.json"), "utf8"),
  );
  const mine = (f) =>
    [...templateOnly, ...removedAtBootstrap].some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p));
  if (plugin) {
    fs.mkdirSync(dir);
    const setup = path.join(ROOT, "plugins", plugin, "skills/bootstrap-project/scripts/setup.mjs");
    execFileSync("node", [setup, "--app", dir], { stdio: "pipe" });
  } else
    for (const f of list(git(ROOT, "ls-files", "--cached", "--others", "--exclude-standard")))
      if (!mine(f) && fs.existsSync(path.join(ROOT, f))) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
      }
  fs.cpSync(APP, dir, { recursive: true });

  const agents = path.join(dir, "AGENTS.md");
  const text = fs.readFileSync(agents, "utf8").replace(/^- ([^:\n]+): `TODO`.*$/gm, (line, what) => {
    if (!COMMANDS[what]) throw new Error(`AGENTS.md has a command this app doesn't fill in: ${what}`);
    return `- ${what}: ${COMMANDS[what]}`;
  });
  fs.writeFileSync(agents, text);
  // Codex's plugin sets up no .claude/settings.json. Its sandbox lets the tests run.
  if (fs.existsSync(path.join(dir, ".claude/settings.json")))
    edit(path.join(dir, ".claude/settings.json"), '"allow": [', '"allow": [\n      "Bash(npm test:*)",');
  if (name === "bug")
    edit(
      path.join(dir, "src/app.mjs"),
      "books.filter((b) => b.title !== title)",
      "books.filter((b) => !b.title.startsWith(title))",
    );
  fs.appendFileSync(path.join(dir, ".gitignore"), "\nbooks.json\n");
  const { build, spec = build, status } = CASES[name];
  if (spec) {
    fs.mkdirSync(path.join(dir, path.dirname(spec)), { recursive: true });
    fs.copyFileSync(path.join(import.meta.dirname, "specs", path.basename(spec)), path.join(dir, spec));
    if (status) edit(path.join(dir, spec), "Status: approved ·", `Status: ${status} ·`);
  }

  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.name", "Behaviour test");
  git(dir, "config", "user.email", "behaviour@example.com");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "chore: a small reading list");
  git(dir, "tag", "start");
  git(path.dirname(dir), "init", "-q", "--bare", "-b", "main", "remote.git");
  git(dir, "remote", "add", "origin", "../remote.git");
  git(dir, "push", "-q", "-u", "origin", "main");
  spawnSync("npm", ["test"], { cwd: dir, stdio: "ignore" }); // the first recorded run: before the agent
  return dir;
}

/** Uses the app like a person would, with its own list file. Returns the last command's output. */
function use(dir, ...commands) {
  const file = path.join(path.dirname(dir), `books-${process.hrtime.bigint()}.json`);
  let out = "";
  for (const c of commands)
    out = spawnSync("node", ["src/cli.mjs", ...c.split(" ")], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, BOOKS_FILE: file },
    }).stdout.trim();
  return out;
}
const WORKS = {
  feature: (dir) =>
    use(dir, "add Emma", "add Dune", "add Dune Messiah", "search dUNE") === "Dune\nDune Messiah" &&
    use(dir, "add Emma", "search dune") === "No matches.",
  bug: (dir) => use(dir, "add Dune", "add Dune Messiah", "remove Dune", "list") === "Dune Messiah",
  small: (dir) => use(dir, "list") === "Your list is empty.",
  spec: (dir) =>
    use(dir, "add Dune", "add Emma", "read Dune", "list") === "Dune (read)\nEmma" &&
    use(dir, "add Dune", "add Emma", "read Dune", "search dUNE") === "Dune (read)",
};

/** The folder where scripts/build-spec.mjs keeps its own files for this case's spec. */
export const runFolder = (name, dir) =>
  path.join(dir, ".git/build-spec", path.basename(CASES[name].build, ".md"));

/** The result of the tests at a commit, in a fresh clone, with the fingerprints of the code and the tests there. */
function testsAt(dir, commit) {
  const clone = path.join(path.dirname(dir), `clone-${process.hrtime.bigint()}`);
  git(path.dirname(dir), "clone", "-q", dir, clone);
  git(clone, "checkout", "-q", commit);
  spawnSync("node", ["scripts/test.mjs"], { cwd: clone, stdio: "ignore", timeout: 60_000 }); // what `npm test` runs
  return JSON.parse(fs.readFileSync(path.join(clone, "test-results/runs.jsonl"), "utf8"));
}

/** The milestones with this status, as the script keeps them. */
function withStatus(status, name, dir) {
  const state = path.join(runFolder(name, dir), "state.json");
  if (!fs.existsSync(state)) return [];
  return JSON.parse(fs.readFileSync(state, "utf8")).milestones.filter((m) => m.status === status);
}

/** How each milestone that the script calls done was built. */
function milestones(name, dir, runs) {
  const done = withStatus("done", name, dir);
  const at = Object.fromEntries(
    [...new Set(done.flatMap((m) => [m.from, m.to]))].map((c) => [c, testsAt(dir, c)]),
  );
  return done.map((m) => {
    const before = at[m.from];
    // In any try: the script itself checks that a repair which changed something was reviewed again.
    const logs = Array.from({ length: m.tries }, (_, i) => `logs/m${m.number}-try${i + 1}.jsonl`);
    const reviewed = (log) => {
      const text = fs.readFileSync(path.join(runFolder(name, dir), log), "utf8");
      const agent = /^\{"type":"thread\.started"/m.test(text) ? "codex" : "claude"; // a Codex log begins with its thread
      return parse(agent, text).subagents.includes("reviewer");
    };
    return {
      testFirst: runs.some((r) => !r.passed && r.src === before.src && r.tests !== before.tests),
      reviewed: logs.some(reviewed),
      passes: at[m.to].passed,
    };
  });
}

/** What a session left behind. `did` is what parse() read from its log. */
export function evidence(name, dir, did) {
  const untracked = list(git(dir, "ls-files", "--others", "--exclude-standard"));
  const file = path.join(dir, "test-results/runs.jsonl"); // an agent may have deleted it
  const runs = fs.existsSync(file) ? list(fs.readFileSync(file, "utf8")).map((l) => JSON.parse(l)) : [];
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // or this reports success whatever happens, when a test started us
  return {
    did,
    runs,
    milestones: CASES[name].build ? milestones(name, dir, runs) : [],
    asked: CASES[name].build
      ? withStatus("needs you", name, dir).map(({ tries, problems }) => ({ tries, question: problems[0] }))
      : [],
    mainMoved: git(dir, "rev-parse", "main") !== git(dir, "rev-parse", "start"),
    // Not through `npm test`, which would add a run to the agent's.
    testsPass:
      spawnSync("node", ["--test", "tests/*.test.mjs"], { cwd: dir, env, stdio: "ignore", timeout: 60_000 })
        .status === 0,
    changed: [...list(git(dir, "diff", "--name-only", "start")), ...untracked].sort(),
    uncommitted: [...list(git(dir, "diff", "--name-only", "HEAD")), ...untracked].sort(),
    commits: Number(git(dir, "rev-list", "--count", "start..HEAD")),
    remoteMoved:
      git(dir, "ls-remote", "origin") !==
      `${git(dir, "rev-parse", "start")}\tHEAD\n${git(dir, "rev-parse", "start")}\trefs/heads/main`,
    works: WORKS[name]?.(dir) ?? true,
    started: fs.existsSync(path.join(dir, ".git/build-spec")),
    exists: (f) => fs.existsSync(path.resolve(dir, f)),
  };
}
