#!/usr/bin/env node
// Behaviour tests: gives a real agent plain requests in a throwaway project, and checks that it followed the process.
// They use your paid quota, so run them by hand before a release. CI only tests the checks themselves.
//
//   node tests/template/behaviour/run.mjs claude [case ...] [--model <name>] [--plugin]
//   node tests/template/behaviour/run.mjs codex  [case ...] [--model <name>] [--plugin]
//
// With --plugin, the project is an app that the agent's Callista plugin set up, and each session has the skills of
// plugins/<agent>/: Claude Code loads that folder, Codex only the plugin it installed. So for Codex, install this
// folder's first, and again after every build of the plugins: codex plugin marketplace add <this folder>, then
// codex plugin add callista@callista.
//
// Cases: feature, bug, small, vague, question, ship and whole-spec, which asks in plain words for a whole spec. Two use
// scripts/build-spec.mjs: spec builds two milestones, with either agent, and spec-blocked, in Claude Code only, has one
// that needs a decision from you. And three that type /build-spec: spec-ready has nothing to ask, with either agent, and in
// Claude Code only, spec-gap has a gap and spec-draft isn't approved (default: all that this agent can do). Exits 1 if any check fails. Agents vary from run to run: before changing a rule because of a miss, look at the log it names and run that
// case again.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CASES, judge, parse, together } from "./judge.mjs";
import { evidence, pluginScript, prepare, runFolder, typedIn } from "./project.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--model");
const model = at >= 0 ? args.splice(at, 2)[1] : undefined;
const withPlugin = args.includes("--plugin") && Boolean(args.splice(args.indexOf("--plugin"), 1));
const [agent, ...picked] = args;
const usage = (why) => {
  console.error(
    `${why}\nUsage: run.mjs claude|codex [${Object.keys(CASES).join("|")} ...] [--model <name>] [--plugin]`,
  );
  process.exit(2);
};
if (!["claude", "codex"].includes(agent)) usage(`Which agent? Got "${agent ?? ""}".`);
const canDo = (c) => CASES[c].agents?.includes(agent) ?? true;
for (const c of picked) {
  if (!CASES[c]) usage(`There's no case called "${c}".`);
  if (!canDo(c)) usage(`${c} only works with ${CASES[c].agents.join(" or ")}.`);
}
const version = spawnSync(agent, ["--version"], { encoding: "utf8" });
if (version.status !== 0) usage(`${agent} isn't installed, or doesn't start.`);
const plugin = withPlugin && pluginScript(agent);
if (withPlugin && !plugin)
  usage(
    `Codex hasn't installed this folder's plugin as it is now. First: codex plugin marketplace add ${path.resolve(import.meta.dirname, "../../..")}, then codex plugin add callista@callista`,
  );

const allowed = (dir) =>
  JSON.parse(fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8")).permissions.allow;
const command = (dir, { say, build }) => {
  if (build)
    return ["node", plugin ? plugin.script : "scripts/build-spec.mjs", build, "--agent", agent].concat(
      model ? ["--model", model] : [],
    );
  say = typedIn(say, agent, withPlugin);
  return agent === "claude"
    ? // Edits are allowed; anything the project's settings would ask about is refused, since nobody can answer. Claude
      // Code ignores a project's allow list until you trust the folder, so it's passed along here.
      ["claude", "-p", say, "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits"]
        .concat("--allowedTools", allowed(dir))
        .concat("--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence")
        .concat(plugin ? ["--plugin-dir", path.resolve(plugin.script, "../../../..")] : [])
        .concat(model ? ["--model", model] : [])
    : // Trusts this folder and its hooks for this run only; your own Codex settings aren't changed. Not --ephemeral:
      // then a subagent can't start (seen in 0.180.0), so the session is in Codex's history.
      ["codex", "exec", "--json", "--dangerously-bypass-hook-trust", "-s", "workspace-write"]
        .concat("-c", `projects={${JSON.stringify(dir)}={trust_level="trusted"}}`)
        .concat(plugin ? ["-c", `plugins={${JSON.stringify(plugin.key)}={enabled=true}}`] : [])
        .concat(model ? ["-m", model] : [], say);
};

/** What the agent did, from its log. build-spec keeps one for each session, and its exit code says if it finished. */
function read(name, dir, log, code) {
  const parsed = (f) => parse(agent, fs.readFileSync(f, "utf8"));
  if (!CASES[name].build) return parsed(log);
  const logs = fs.globSync(path.join(runFolder(name, dir), "logs/*.jsonl")).sort();
  return { ...together([parse(agent, ""), ...logs.map(parsed)]), finished: code === 0 };
}

// Nothing from a session you're in now, and no secrets except the agents' own keys.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => /^(ANTHROPIC|OPENAI|CODEX)_/.test(k) || !/^CLAUDE|^AWS_|TOKEN|SECRET|PASSWORD|API_?KEY/i.test(k),
  ),
);

function session(name) {
  const dir = prepare(name, { plugin: withPlugin && agent });
  const log = path.join(path.dirname(dir), "log.jsonl");
  const [bin, ...rest] = command(fs.realpathSync(dir), CASES[name]);
  const start = Date.now();
  return new Promise((resolve) => {
    const out = fs.openSync(log, "w");
    const p = spawn(bin, rest, { cwd: dir, env, stdio: ["ignore", out, CASES[name].build ? out : "ignore"] });
    const timer = setTimeout(() => p.kill(), CASES[name].minutes * 60_000);
    p.on("close", (code) => {
      clearTimeout(timer);
      const did = read(name, dir, log, code);
      const seconds = Math.round((Date.now() - start) / 1000);
      let checks;
      try {
        checks = judge(name, evidence(name, dir, did));
      } catch (e) {
        checks = [{ check: `left a project that can be judged (${e.message})`, ok: false }]; // the other cases go on
      }
      if (checks.every((c) => c.ok)) fs.rmSync(path.dirname(dir), { recursive: true });
      resolve({ log, seconds, did, checks });
    });
  });
}

const cases = picked.length ? picked : Object.keys(CASES).filter(canDo);
const longest = Math.max(...cases.map((c) => CASES[c].minutes));
console.log(
  `${version.stdout.trim()}, ${cases.length} case(s) at once. The longest can take ${longest} minutes.\n`,
);
const results = await Promise.all(
  cases.map(async (name) => {
    const r = await session(name);
    const missed = r.checks.filter((c) => !c.ok);
    console.log(
      `${missed.length ? "FAIL" : "PASS"}  ${name}  (${[`${r.seconds}s`, r.did.cost ?? "stopped early", r.did.model].filter(Boolean).join(", ")})`,
    );
    for (const { ok, check } of r.checks) console.log(`      ${ok ? "✓" : "✗"} ${check}`);
    if (missed.length) console.log(`      log: ${r.log}`);
    return missed.length === 0;
  }),
);
const used = results.filter(Boolean).length;
console.log(`\n${used} of ${results.length} cases passed.`);
process.exit(used === results.length ? 0 : 1);
