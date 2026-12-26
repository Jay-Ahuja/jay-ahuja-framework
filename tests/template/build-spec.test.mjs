// Tests for scripts/build-spec.mjs, with a stand-in for the agent. Run: node --test tests/template/*.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SCRIPT = path.join(ROOT, "scripts/build-spec.mjs");
const VERSION = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
// The plugin's Codex skills run this first, to check that git-guard is on: it must refuse it.
const PROBE = "cat .env.git-guard-check";
const SPEC = "docs/specs/01-reading-list.md";
const BRANCH = "build-spec/01-reading-list";
const FAILED = `${BRANCH}-m1-failed`;

// Does what the test tells it to, per milestone (PLAN), or per try when that's a list. Its events have the shapes of a real session, seen in claude
// 2.1.354 on 2026-12-25: the report is `structured_output` in the last event; a subagent is a `task_started` and a
// `task_notification`; `auth status` exits 1 when you're signed out; and after its last event the process keeps
// running for as long as a command it started in the background does. A refused command is a `permission_denied` and
// is in the last event's `permission_denials`; one that a hook refused is only in those, and in its `tool_result`.
// What it says at a usage limit and when the sign-in has ended was seen the same day, by giving the real one a local
// server that answers as the API does then: a `rate_limit_event` with the reset in seconds (there's one with another
// status in a session that goes well), an `assistant` event with an `error`, and a last event with `is_error`.
// In five real records nothing came after the last event (seen on 2026-12-25), so `goesOn` is one that was cut off.
// What the last event says a session used was seen in claude 2.1.358 on 2026-12-25, with a structured answer that has a
// list of objects in it. The final review of the whole branch is the plan's "review".
const STAND_IN = `#!/usr/bin/env node
const fs = require("fs");
const { execSync, spawn, spawnSync } = require("child_process");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.354 (Claude Code)"); process.exit(0); }
// It says loggedIn, and exits 0, also when that date has passed.
if (args[0] === "auth") { console.log(process.env.OLD ? "Logged in" : JSON.stringify({ loggedIn: !process.env.SIGNED_OUT, loginExpiresAt: process.env.SIGN_IN_ENDS ?? null })); process.exit(process.env.SIGNED_OUT ? 1 : 0); }
const prompt = args[args.indexOf("-p") + 1];
const review = !/^\\/(\\w+:)?build /.test(prompt); // a plugin's skills have its name in front
const n = review ? "review" : prompt.match(/milestone (\\d+)/)[1];
const tries = fs.existsSync(process.env.SEEN) ? fs.readFileSync(process.env.SEEN, "utf8").split("\\n").filter((l) => l && JSON.parse(l).n === n).length : 0;
const planned = JSON.parse(process.env.PLAN ?? "{}")[n];
const plan = {
  run: review ? "true" : \`echo \${n} >> m\${n}.txt && git add -A && git commit -qm "feat: milestone \${n}"\`,
  report: review ? { summary: "It fits together.", findings: [] } : { status: "done", summary: "Built it." },
  reviewer: { subagent_type: "reviewer", status: "completed" },
  used: { duration_ms: 1390, num_turns: 2, total_cost_usd: 0.082014, usage: { input_tokens: 2, cache_creation_input_tokens: 20145, cache_read_input_tokens: 0, output_tokens: 143 } },
  ...(Array.isArray(planned) ? planned[Math.min(tries, planned.length - 1)] : planned),
};
const seen = (more) => fs.appendFileSync(process.env.SEEN, JSON.stringify({ n, pid: process.pid, args, prompt, cwd: process.cwd(), env: Object.keys(process.env), ...more }) + "\\n");
const has = (...flags) => flags.every((f) => args.includes(f));
// Like the real one: no events without these flags, and no structured_output without a schema.
const events = has("--output-format", "stream-json", "--verbose");
const emit = (e) => events && console.log(JSON.stringify(e));
const denials = (plan.refused ?? []).map(({ tool = "Bash", input }, i) => ({ tool_name: tool, tool_use_id: "t" + i, tool_input: input }));
const report = (r) => emit({ type: "result", subtype: "success", is_error: false, ...plan.used, ...(has("--json-schema") && { structured_output: r }), result: JSON.stringify(r), permission_denials: denials });
emit({ type: "system", subtype: "init", model: "claude-sonnet-5-6" });
execSync(plan.run, { stdio: "ignore" });
// Commands that leave something running after they've ended. Each has a process group of its own, like in the real one.
for (const command of plan.leaves ?? []) spawnSync("sh", ["-c", command], { detached: true, stdio: "ignore" });
const limit = (status, resetsAt) => emit({ type: "rate_limit_event", rate_limit_info: { status, resetsAt, rateLimitType: "five_hour" } });
limit("allowed_warning", 1);
if (plan.reviewer) {
  emit({ type: "system", subtype: "task_started", task_id: "a1", subagent_type: plan.reviewer.subagent_type });
  emit({ type: "system", subtype: "task_notification", task_id: "a1", status: plan.reviewer.status });
}
// What needs approval is an event with the reason at the end of its message. What a hook refuses is only an error.
for (const [i, { tool = "Bash", input, why, error }] of (plan.refused ?? []).entries()) {
  emit({ type: "assistant", message: { content: [{ type: "tool_use", id: "t" + i, name: tool, input }] } });
  const message = "Permission for this tool use was denied. It requires approval. What required approval: " + why;
  if (why) emit({ type: "system", subtype: "permission_denied", tool_name: tool, tool_use_id: "t" + i, message });
  if (why || error) emit({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t" + i, is_error: true, content: why ? message : error }] } });
}
emit({ type: "user", message: { content: "plain text" } });
for (const e of plan.odd ?? []) emit(e);
if (plan.stderr) console.error(plan.stderr);
// Each command gets a process group of its own, like in the real one.
const server = plan.background ? spawn("sleep", ["60"], { detached: true, stdio: "ignore" }).pid : null;
seen({ server, at: Date.now(), mark: process.env.BUILD_SPEC_RUN, group: Number(execSync("ps -o pgid= -p " + process.pid)) });
if (plan.hangs) setTimeout(() => {}, 60000);
else if (plan.changesItsMind) {
  report(plan.report);
  setTimeout(() => emit({ type: "assistant", message: { content: [] } }), 400);
  setTimeout(() => report({ status: "not done", summary: "The background tests failed." }), 3400);
} else if (plan.fails) {
  const [error, status, text] = plan.fails;
  if (plan.resetsIn !== undefined) limit("rejected", Math.ceil(Date.now() / 1000 + plan.resetsIn));
  emit({ type: "assistant", message: { content: [{ type: "text", text }] }, error, api_error_status: status });
  emit({ type: "result", subtype: "success", is_error: true, api_error_status: status, result: text, permission_denials: denials });
  process.exitCode = 1;
} else if (plan.report) report(plan.report);
if (plan.goesOn) emit({ type: "assistant", message: { content: [] } });
if (plan.goesOn || !(plan.report || plan.hangs)) process.exitCode = 1;
`;

/**
 * The stand-in for codex, which runs as a program of its own: it does what the test tells it to, as the one for claude
 * does. Its shapes are a real session's, seen in codex-cli 0.180.0 on 2026-12-26. `login status` says you're signed in,
 * and exits 0, also when the sign-in doesn't work any more, and exits 1 when you never signed in. The stream has its
 * thread, each command with its exit code (none when it needed approval, which nobody gives), a subagent it started with
 * that one's thread, its last message (the answer, in the shape it was given, with every field), and what the turn used.
 * A turn that fails has an `error` and a `turn.failed`, and a schema without every field in `required` fails like that.
 * Codex's own record of each thread, under CODEX_HOME/sessions, has the model, the usage limits with their reset in
 * seconds, how the turn ended (`codex_error_info`), and a command that a rule forbade, which isn't in the stream at all.
 * A subagent's own record begins with what it is (`agent_role`), then the history of the thread that started it, and has
 * a `task_complete` when it's finished. At a usage limit and with a sign-in that isn't valid any more, that was seen with
 * a server of our own as the API. `execpolicy check` says which rule decides about a command: the strictest of those that
 * match its first words, where a rule without a decision allows.
 */
function codexStandIn() {
  const fs = require("fs");
  const path = require("path");
  const { execSync, spawn, spawnSync } = require("child_process");
  const { randomUUID } = require("crypto");
  const args = process.argv.slice(2);
  if (args[0] === "--version") {
    console.log("codex-cli 0.180.0");
    process.exit(0);
  }
  if (args[0] === "login") {
    console.log(process.env.SIGNED_OUT ? "Not logged in" : "Logged in using ChatGPT");
    process.exit(process.env.SIGNED_OUT ? 1 : 0);
  }
  if (args[0] === "execpolicy") {
    const rules = [];
    let i = 2;
    for (; args[i] === "--rules"; i += 2) {
      const text = fs.readFileSync(args[i + 1], "utf8").replace(/#.*$/gm, "");
      const RULE = /prefix_rule\(\s*pattern\s*=\s*(\[(?:[^[\]]|\[[^[\]]*\])*\])((?:"[^"]*"|[^)"])*)\)/g;
      const bare = text.replace(/"[^"]*"/g, "");
      if ((bare.match(/[([{]/g) ?? []).length !== (bare.match(/[)\]}]/g) ?? []).length) {
        console.error(`Error: failed to parse policy at ${args[i + 1]}\n\nCaused by:\n    starlark error`);
        process.exit(1);
      }
      for (const [, pattern, rest] of text.matchAll(RULE))
        try {
          rules.push({
            pattern: JSON.parse(pattern),
            decision: /decision\s*=\s*"(\w+)"/.exec(rest)?.[1] ?? "allow",
          });
        } catch {} // a pattern that only Starlark can work out, such as one in a list comprehension
    }
    const command = args.slice(args[i] === "--" ? i + 1 : i);
    const matched = rules.filter(
      (r) => r.pattern.length <= command.length && r.pattern.every((p, k) => [p].flat().includes(command[k])),
    );
    const order = ["allow", "prompt", "forbidden"];
    const [decision] = matched.map((r) => r.decision).sort((a, b) => order.indexOf(b) - order.indexOf(a));
    console.log(JSON.stringify({ matchedRules: matched, ...(decision && { decision }) }));
    process.exit(0);
  }
  const prompt = args.at(-1);
  const review = !/^\$(\w+:)?build /.test(prompt); // a plugin's skills have its name in front
  const n = review ? "review" : prompt.match(/milestone (\d+)/)[1];
  const tries = fs.existsSync(process.env.SEEN)
    ? fs
        .readFileSync(process.env.SEEN, "utf8")
        .split("\n")
        .filter((l) => l && JSON.parse(l).n === n).length
    : 0;
  const planned = JSON.parse(process.env.PLAN ?? "{}")[n];
  const plan = {
    run: review ? "true" : `echo ${n} >> m${n}.txt && git add -A && git commit -qm "feat: milestone ${n}"`,
    report: review
      ? { summary: "It fits together.", findings: [] }
      : { status: "done", summary: "Built it." },
    reviewer: { subagent_type: "reviewer", status: "completed" },
    used: {
      duration_ms: 1390,
      usage: {
        input_tokens: 2,
        cache_creation_input_tokens: 20145,
        cache_read_input_tokens: 0,
        output_tokens: 143,
      },
    },
    ...(Array.isArray(planned) ? planned[Math.min(tries, planned.length - 1)] : planned),
  };
  const seen = (more) =>
    fs.appendFileSync(
      process.env.SEEN,
      JSON.stringify({
        n,
        pid: process.pid,
        args,
        prompt,
        cwd: process.cwd(),
        env: Object.keys(process.env),
        ...more,
      }) + "\n",
    );
  const events = args[0] === "exec" && args.includes("--json"); // like the real one: no events without it
  const emit = (e) => events && console.log(JSON.stringify(e));
  let items = 0;
  const done = (item) => emit({ type: "item.completed", item: { id: `item_${items++}`, ...item } });
  const sessions = path.join(
    process.env.CODEX_HOME || path.join(process.env.HOME, ".codex"),
    "sessions/2026/12/26",
  );
  const record = (thread, ...lines) => {
    fs.mkdirSync(sessions, { recursive: true });
    const f = path.join(sessions, `rollout-2026-12-26T00-00-00-${thread}.jsonl`);
    fs.appendFileSync(f, lines.map((l) => JSON.stringify(l) + "\n").join(""));
  };
  const said = (payload) => ({ type: "event_msg", payload });
  const id = randomUUID();
  const model = args.includes("--model") ? args[args.indexOf("--model") + 1] : "gpt-6.3-astra";
  record(
    id,
    { type: "session_meta", payload: { id, source: "exec" } },
    { type: "turn_context", payload: { model } },
  );
  emit({ type: "thread.started", thread_id: id });
  emit({ type: "turn.started" });
  execSync(plan.run, { stdio: "ignore" });
  // Commands that leave something running after they've ended, each in a process group of its own.
  for (const command of plan.leaves ?? [])
    spawnSync("sh", ["-c", command], { detached: true, stdio: "ignore" });
  const limits = (used_percent, resets_at) =>
    record(
      id,
      said({
        type: "token_count",
        rate_limits: {
          primary: { used_percent, resets_at },
          secondary:
            plan.later === undefined
              ? null
              : { used_percent, resets_at: Math.ceil(Date.now() / 1000 + plan.later) },
        },
      }),
    );
  limits(12, 1);
  if (plan.reviewer) {
    const child = randomUUID();
    const started = {
      type: "collab_tool_call",
      tool: "spawn_agent",
      sender_thread_id: id,
      receiver_thread_ids: [child],
    };
    emit({
      type: "item.started",
      item: { id: `item_${items}`, ...started, status: "in_progress" },
    });
    done({ ...started, status: "completed" });
    const finished = [
      said({
        type: "token_count",
        info: { total_token_usage: { input_tokens: 1000, output_tokens: 5 } },
      }),
      said({ type: "task_complete", last_agent_message: "Nothing to fix." }),
    ];
    const meta = {
      id: child,
      agent_role: plan.reviewer.subagent_type,
      thread_source: "subagent",
    };
    record(child, { type: "session_meta", payload: meta }, { type: "session_meta", payload: { id } }); // and its history
    if (plan.reviewer.status === "completed") record(child, ...finished);
    if (plan.reviewer.status === "errored")
      record(
        child,
        said({ type: "task_complete", error: { message: "stream disconnected", codex_error_info: "other" } }),
      );
    done({
      type: "collab_tool_call",
      tool: "wait",
      sender_thread_id: id,
      receiver_thread_ids: [],
      status: "completed",
    });
  }
  // A command that needed approval never ran. What a rule forbids is only in Codex's own record, quoted in Rust's way.
  /** A string as Rust writes it for debugging. */
  const rust = (text) =>
    `"${text
      .replace(/[\\"]/g, "\\$&")
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t")
      .replace(/\r/g, "\\r")
      .replace(/\0/g, "\\0")
      .replace(/[\x00-\x1f\x7f]/g, (c) => `\\u{${c.charCodeAt(0).toString(16)}}`)}"`;
  let calls = 0;
  for (const { input, forbids, raw, hook, quote, alone } of plan.refused ?? []) {
    if (hook !== undefined) {
      // The session's script, which runs the command, and what that got back. The stream has neither. It's JavaScript,
      // which can put a string in single quotes.
      const call_id = `call_${calls++}`;
      const cmd =
        quote === "'"
          ? `'${input.command.replace(/[\\']/g, "\\$&").replace(/\n/g, "\\n")}'`
          : JSON.stringify(input.command);
      const then = alone ? "" : ' await tools.exec_command({cmd: "echo done"});';
      const script = `const r = await tools.exec_command({cmd:${cmd}});${then} text(r.output);`;
      record(
        id,
        {
          type: "response_item",
          payload: { type: "custom_tool_call", call_id, name: "exec", input: script },
        },
        {
          type: "response_item",
          payload: {
            type: "custom_tool_call_output",
            call_id,
            output: [
              { type: "input_text", text: "Script failed\nWall time 0.1 seconds\nOutput:\n" },
              { type: "input_text", text: `Script error:\nCommand blocked by PreToolUse hook: ${hook}` },
            ],
          },
        },
      );
      continue;
    }
    const command = raw ? input.command : `/bin/zsh -lc '${input.command.replaceAll("'", "'\\''")}'`;
    if (forbids === undefined)
      done({
        type: "command_execution",
        command,
        aggregated_output: "",
        exit_code: null,
        status: "failed",
      });
    else {
      const message = rust(`Rejected(${rust(`\`${command}\` rejected: ${forbids}`)})`);
      const text = `Script error:\nexec_command failed: CreateProcess { message: ${message} }`;
      record(id, {
        type: "response_item",
        payload: { type: "custom_tool_call_output", output: [{ text }] },
      });
    }
  }
  done({
    type: "command_execution",
    command: "/bin/zsh -lc 'npm test'",
    aggregated_output: "ok\n",
    exit_code: 0,
    status: "completed",
  });
  for (const e of plan.odd ?? []) emit(e);
  if (plan.stderr) console.error(plan.stderr);
  const server = plan.background ? spawn("sleep", ["60"], { detached: true, stdio: "ignore" }).pid : null;
  seen({
    server,
    at: Date.now(),
    mark: process.env.BUILD_SPEC_RUN,
    group: Number(execSync("ps -o pgid= -p " + process.pid)),
  });
  const fails = (text, info) => {
    emit({ type: "error", message: text });
    record(
      id,
      said({
        type: "task_complete",
        last_agent_message: null,
        error: { message: text, codex_error_info: info },
      }),
    );
    emit({ type: "turn.failed", error: { message: text } });
    process.exitCode = 1;
  };
  // The answer, in the shape that --output-schema asks for: every field is there, and one that doesn't apply is empty.
  const at = args.indexOf("--output-schema");
  const schema = at >= 0 ? JSON.parse(fs.readFileSync(args[at + 1], "utf8")) : undefined;
  const strict = (s) =>
    s.type === "array"
      ? strict(s.items)
      : s.type !== "object" ||
        (Object.keys(s.properties).every((k) => s.required?.includes(k)) &&
          Object.values(s.properties).every(strict));
  const fill = (value, s) =>
    s.type === "array"
      ? (value ?? []).map((v) => fill(v, s.items))
      : s.type === "object"
        ? Object.fromEntries(Object.entries(s.properties).map(([k, p]) => [k, fill(value?.[k], p)]))
        : (value ?? { string: "", boolean: false }[s.type]);
  const u = plan.used ?? {};
  const usage = u.usage && {
    input_tokens:
      (u.usage.input_tokens ?? 0) +
      (u.usage.cache_creation_input_tokens ?? 0) +
      (u.usage.cache_read_input_tokens ?? 0),
    cached_input_tokens: u.usage.cache_read_input_tokens ?? 0,
    output_tokens: u.usage.output_tokens ?? 0,
  };
  const finish = (r) => {
    if (schema && !strict(schema))
      return fails(
        '{"type":"error","error":{"message":"Invalid schema for response_format \'codex_output_schema\'","code":"invalid_json_schema"},"status":400}',
      );
    done({
      type: "agent_message",
      text: plan.says ?? (schema ? JSON.stringify(fill(r, schema)) : (r.summary ?? "")),
      phase: "final_answer",
    });
    record(
      id,
      said({
        type: "task_complete",
        last_agent_message: "…",
        ...(u.duration_ms !== undefined && { duration_ms: u.duration_ms }),
      }),
    );
    emit({ type: "turn.completed", ...(usage && { usage }) });
  };
  if (plan.hangs) setTimeout(() => {}, 60000);
  else if (plan.changesItsMind) {
    finish(plan.report);
    setTimeout(
      () =>
        done({
          type: "agent_message",
          text: "Wait, the tests in the background failed.",
          phase: "commentary",
        }),
      400,
    );
    setTimeout(() => finish({ status: "not done", summary: "The background tests failed." }), 3400);
  } else if (plan.fails) {
    const [error, status, text] = plan.fails;
    if (plan.resetsIn !== undefined) limits(100, Math.ceil(Date.now() / 1000 + plan.resetsIn));
    const info = {
      rate_limit: "usage_limit_exceeded",
      authentication_failed: "unauthorized",
    }[error];
    fails(text, info ?? { http_connection_failed: { http_status_code: status } });
  } else if (plan.report) finish(plan.report);
  if (plan.goesOn)
    done({
      type: "agent_message",
      text: "One more thing.",
      phase: "commentary",
    });
  if (plan.goesOn || !(plan.report || plan.hangs)) process.exitCode = 1;
}
const CODEX_STAND_IN = `#!/usr/bin/env node\n(${codexStandIn})();\n`;
const STAND_INS = { claude: STAND_IN, codex: CODEX_STAND_IN };

const COMMANDS = {
  Install: "`npm ci`",
  "Dev server": "`npm run dev` (URL: http://localhost:3000)",
  "Test (unit)": "`npm test` (one file: `npm test -- x`)",
  "Test (browser/e2e)": "`sh checks/e2e.sh` (starts its own server; one file: `sh checks/e2e.sh -- x`)",
  Lint: "none",
  Build: "`sh checks/build.sh`",
  "All checks": "`sh checks/all.sh`",
};
const agentsMd = (commands) =>
  `# Project instructions\n\n## Commands\n\n${Object.entries(commands)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n")}\n\n"Run checks" means all of them.\n\n## Workflow\n\n- Build: \`not this one\`\n`;
const spec = ({ status = "approved", rows, questions = "None.", packages = "" } = {}) => `# 01 — Reading list

Status: ${status} · Created: 2026-12-25 · Spec owner: Jo

## Milestones

Tracer bullets.

| #   | Step                              | Satisfies | Tests | Depends on |
| --- | --------------------------------- | --------- | ----- | ---------- |
${rows ?? "| 1   | **Search.** Finds a \\| b          | AC1       | unit  | —          |\n| 2 ‖ | Mark a book as read               | AC2       | unit  | 1          |"}

## Integrations and non-functional

No services.
${packages}
## Risks and assumptions

None.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1   | Do capitals matter? | No. | user |

## Open questions

${questions}
`;

/**
 * A copy of the agent's Callista plugin, with this script in it as it is now, where that agent finds a plugin: Codex
 * loads one only from its own folder of the plugins it installed (seen in 0.180.0), Claude Code one from any folder.
 */
function pluginCopy(agent, dir, where) {
  const cache = path.join(dir, "home/.codex/plugins/cache");
  const root =
    { installed: path.join(cache, "local/callista", VERSION), elsewhere: path.join(dir, "plugin") }[where] ??
    path.join(cache, where); // somewhere else in Codex's folder
  fs.cpSync(path.join(ROOT, "plugins", agent), root, { recursive: true });
  const script = path.join(root, "skills/build-spec/scripts/build-spec.mjs");
  fs.copyFileSync(SCRIPT, script);
  return { root, script };
}

/**
 * A project with a spec, and a stand-in for the agent. Every test runs once with each agent. With `plugin`, the app was
 * set up by that agent's Callista plugin, and runs the plugin's copy of the script.
 */
function project(t, agent, { commands = {}, files = {}, folder = "app", plugin, ...options } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "build-spec-")));
  t.after(() => {
    // When a test fails, what it left running (ORPHANS) may still be there. By then the number may be someone else's.
    for (const f of fs.globSync("orphan-*", { cwd: dir })) {
      const pid = fs.readFileSync(path.join(dir, f), "utf8").trim();
      const ps = spawnSync("ps", ["-ww", "-o", "command=", "-p", pid], { encoding: "utf8" });
      if (ps.stdout.includes("orphan-")) process.kill(Number(pid), "SIGKILL");
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const app = path.join(dir, folder);
  const git = (...a) => execFileSync("git", a, { cwd: app, encoding: "utf8", stdio: "pipe" }).trim();
  const write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true });
    fs.writeFileSync(path.join(app, f), text);
  };
  const where = plugin === true ? (agent === "codex" ? "installed" : "elsewhere") : plugin;
  const ours = plugin && pluginCopy(agent, dir, where);
  if (ours) {
    fs.mkdirSync(app, { recursive: true });
    execFileSync("node", [path.join(ours.root, "skills/bootstrap-project/scripts/setup.mjs"), "--app", app]);
  }
  const theirs = (f) => fs.readFileSync(path.join(app, f), "utf8");
  // What /bootstrap-project does with the plugin's AGENTS.md: every command filled in.
  const filled = (text, all) =>
    text.replace(/^- ([^:\n]+): `TODO`.*$/gm, (_, what) => `- ${what}: ${all[what] ?? "none"}`);
  const all = {
    "AGENTS.md": ours
      ? filled(theirs("AGENTS.md"), { ...COMMANDS, ...commands })
      : agentsMd({ ...COMMANDS, ...commands }),
    ".claude/settings.json": ours // the plugin's: its skills have its name in front
      ? null
      : JSON.stringify({ permissions: { allow: ["Bash(npm test:*)", "Skill(build *)"] } }),
    // Codex's sandbox has no network, so its sessions install packages only with a rule that lets that out of it.
    ".codex/rules/project.rules":
      agent === "codex"
        ? ["npm install", "pnpm add", "yarn add", "bun add"]
            .map((c) => `prefix_rule(pattern = ${JSON.stringify(c.split(" "))}, decision = "allow")\n`)
            .join("")
        : null,
    [SPEC]: spec(options),
    ".gitignore": `${ours ? theirs(".gitignore") : ""}test-results/\n`,
    ...files,
  };
  // Each check notes that it ran, and fails when a file with its name is there.
  for (const name of ["all", "build", "e2e"])
    all[`checks/${name}.sh`] ??=
      `mkdir -p test-results; echo ${name} >> test-results/ran\nif [ -e broken-${name} ]; then echo "1 problem in ${name}"; exit 1; fi\n`;
  for (const [f, text] of Object.entries(all)) if (text !== null) write(f, text);
  git("init", "-q", "-b", "main");
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.com");
  git("add", "-A");
  git("commit", "-qm", "base");
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, agent), STAND_INS[agent], { mode: 0o755 });
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    HOME: path.join(dir, "home"), // your own settings are never read
    SEEN: path.join(dir, "seen.jsonl"),
    BUILD_SPEC_MINUTE_MS: "600", // a minute takes 0.6 seconds here
  };
  for (const k of Object.keys(env))
    if (/^(CLAUDE|ANTHROPIC|CODEX|OPENAI|NODE_TEST_CONTEXT$)/.test(k)) delete env[k];
  /** `asIs` gives the script only `args`: without it, a test with codex says --agent codex. */
  const run = (
    args = [SPEC],
    { plan = {}, cwd = app, detached = false, script = ours?.script ?? SCRIPT, asIs = false, ...more } = {},
  ) => {
    const child = spawn(
      process.execPath,
      [script, ...args, ...(agent === "claude" || asIs ? [] : ["--agent", agent])],
      {
        cwd,
        detached,
        env: { ...env, PLAN: JSON.stringify(plan), ...more },
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 60_000,
        killSignal: "SIGKILL", // one that's stuck wouldn't hear another
      },
    );
    const r = { stdout: "", stderr: "" };
    for (const k of ["stdout", "stderr"]) child[k].setEncoding("utf8").on("data", (text) => (r[k] += text));
    const ended = new Promise((resolve) =>
      child.on("close", (status) => resolve({ ...r, status, sessions: sessions() })),
    );
    return Object.assign(ended, { child });
  };
  const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n") : []);
  const sessions = () => lines(env.SEEN).map((l) => JSON.parse(l));
  const files_ = path.join(app, ".git/build-spec/01-reading-list");
  const state = () => JSON.parse(fs.readFileSync(path.join(files_, "state.json"), "utf8"));
  const ran = () => lines(path.join(app, "test-results/ran"));
  return {
    app,
    bin,
    env,
    git,
    write,
    run,
    sessions,
    state,
    ran,
    runFiles: files_,
    agent,
    plugin: ours,
  };
}

/** Waits for something to happen, but never for long: a test that hangs says less than one that fails. */
async function until(ready) {
  for (let i = 0; i < 1000; i++) {
    if (ready()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`still not so after 50 seconds: ${ready}`);
}

const suite = (agent) => () => {
  const setup = (t, options) => project(t, agent, options);
  const codex = agent === "codex";
  /** A test that's about one agent only. */
  const only = (who) => (who === agent ? test : () => {});
  const BUILD = codex ? "$build" : "/build";
  const LOGIN = codex ? "codex login" : "claude auth login";
  const MODEL = codex ? "gpt-6.3-astra" : "claude-sonnet-5-6";
  /** What a session is told besides its prompt: the rules of an unattended run. Codex gets them as a TOML string. */
  const toldTo = (args) =>
    codex
      ? JSON.parse(
          args.find((a) => a.startsWith("developer_instructions=")).slice("developer_instructions=".length),
        )
      : args[args.indexOf("--append-system-prompt") + 1];
  /** The shape its report has to have. Codex's is in a file. */
  const schemaOf = (args) =>
    JSON.parse(
      codex
        ? fs.readFileSync(args[args.indexOf("--output-schema") + 1], "utf8")
        : args[args.indexOf("--json-schema") + 1],
    );
  /** What a report needs. Codex needs every field (seen in 0.180.0): one that doesn't apply comes back empty. */
  const needs = (schema, ...fields) => (codex ? Object.keys(schema.properties) : fields);
  test("builds each milestone in a session of its own, in order, on a new branch", async (t) => {
    const { app, git, run, state, ran, runFiles } = setup(t);
    const base = git("rev-parse", "HEAD");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);

    assert.deepEqual(
      r.sessions.slice(0, 2).map((s) => s.prompt),
      [`${BUILD} ${SPEC} milestone 1`, `${BUILD} ${SPEC} milestone 2`],
    );
    assert.equal(r.sessions[2].n, "review", "and then one for the whole branch");
    assert.equal(r.sessions.length, 3);
    assert.notEqual(r.sessions[0].pid, r.sessions[1].pid);
    assert.equal(r.sessions[0].cwd, app);

    assert.equal(git("rev-parse", "main"), base, "the branch it started from hasn't moved");
    assert.equal(git("symbolic-ref", "--short", "HEAD"), BRANCH);
    assert.equal(git("status", "--porcelain"), "");
    assert.deepEqual(git("log", "--reverse", "--format=%s", `${base}..HEAD`).split("\n"), [
      "docs(spec): start building 01-reading-list",
      "feat: milestone 1",
      "feat: milestone 2",
      "docs(spec): 01-reading-list is built",
    ]);
    assert.match(git("show", `HEAD~3:${SPEC}`), /^Status: building · Created: 2026-12-25 · Spec owner: Jo$/m);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done · Created/m);
    assert.deepEqual(
      ran(),
      ["all", "build", "e2e", "all", "build", "e2e", "all", "build", "e2e"],
      "before the run, and after each milestone",
    );

    const { milestones, minutes, review, ...s } = state();
    assert.ok(Number.isInteger(minutes));
    assert.deepEqual(s, {
      spec: SPEC,
      branch: BRANCH,
      from: base,
      agent,
      model: MODEL,
      ignored: ["test-results/"],
      stopped: null,
    });
    const check = (name, command) => ({ name, command, ok: true });
    const checks = [
      check("All checks", "sh checks/all.sh"),
      check("Build", "sh checks/build.sh"),
      check("Test (browser/e2e)", "sh checks/e2e.sh"),
    ];
    const at = (rev) => git("rev-parse", rev);
    assert.deepEqual(milestones, [
      {
        number: 1,
        title: "Search",
        status: "done",
        tries: 1,
        repairs: 0,
        from: at("HEAD~3"),
        to: at("HEAD~2"),
        checks,
        problems: [],
        decisions: [],
        refused: [],
        warnings: [],
        findings: [],
        screenshots: [],
      },
      {
        number: 2,
        title: "Mark a book as read",
        status: "done",
        tries: 1,
        repairs: 0,
        from: at("HEAD~2"),
        to: at("HEAD~1"),
        checks,
        problems: [],
        decisions: [],
        refused: [],
        warnings: [],
        findings: [],
        screenshots: [],
      },
    ]);
    assert.deepEqual(review, {
      title: "Final review",
      status: "done",
      tries: 1,
      from: at("HEAD~1"),
      to: at("HEAD~1"),
      summary: "It fits together.",
      checks: [], // nothing changed, so the last ones still hold
      problems: [],
      decisions: [],
      refused: [],
      warnings: [],
      findings: [],
      screenshots: [],
    });
    const answer = codex ? /"phase":"final_answer"/ : /"structured_output"/;
    assert.match(fs.readFileSync(path.join(runFiles, "logs/m2-try1.jsonl"), "utf8"), answer);

    assert.match(r.stdout, /^\d\d:\d\d  milestone 1 of 2: building "Search" \(try 1\)$/m);
    assert.match(r.stdout, /^\d\d:\d\d  milestone 1 of 2: checks passed, starting milestone 2$/m);
    assert.match(r.stdout, /^Done: all 2 milestones/m);
    assert.ok(r.stdout.includes(BRANCH));
  });

  only("claude")(
    "a session may edit files and use the project's allow list, and nobody is asked for more",
    async (t) => {
      const { run } = setup(t);
      const [{ args, env, pid, group }] = (
        await run([SPEC], {
          CLAUDECODE: "1",
          CLAUDE_CODE_SESSION_ID: "x",
          CLAUDE_CONFIG_DIR: "/nowhere",
          CLAUDE_CODE_USE_BEDROCK: "1",
        })
      ).sessions;
      const after = (flag, count = 1) => args.slice(args.indexOf(flag) + 1, args.indexOf(flag) + 1 + count);
      assert.deepEqual(after("--permission-mode"), ["acceptEdits"]);
      assert.deepEqual(after("--permission-prompts"), ["none"]);
      assert.deepEqual(after("--allowedTools", 3), [
        "Bash(npm test:*)",
        "Skill(build *)",
        "--setting-sources",
      ]);
      assert.deepEqual(after("--setting-sources"), ["project"], "your own settings may allow more");
      for (const flag of ["--strict-mcp-config", "--no-session-persistence"])
        assert.ok(args.includes(flag), flag);
      assert.equal(group, pid, "a process group of its own, so Ctrl+C is for the script");
      assert.match(after("--append-system-prompt")[0], /nobody can answer/);
      assert.ok(
        !env.some((k) => ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID"].includes(k)),
        "nothing from a session you're in",
      );
      for (const k of ["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_USE_BEDROCK"])
        assert.ok(env.includes(k), `${k} is how you sign in`);
    },
  );

  only("codex")(
    "a session may write in its folder and run what the project's rules allow, and nobody is asked for more",
    async (t) => {
      const { run, app, runFiles } = setup(t, { folder: "my app" });
      const home = path.join(app, "../codex-home");
      const [{ args, env, pid, group }] = (
        await run([SPEC], {
          CODEX_THREAD_ID: "x",
          CODEX_SANDBOX: "seatbelt",
          CODEX_CI: "1",
          CODEX_HOME: home,
          CODEX_API_KEY: "k",
        })
      ).sessions;
      const after = (flag, count = 1) => args.slice(args.indexOf(flag) + 1, args.indexOf(flag) + 1 + count);
      assert.equal(args[0], "exec");
      assert.deepEqual(after("--sandbox"), ["workspace-write"], "no network, and only this folder");
      assert.deepEqual(after("--approvals-reviewer"), ["user"], "so what needs approval is refused");
      for (const flag of ["--json", "--ignore-user-config", "--dangerously-bypass-hook-trust"])
        assert.ok(args.includes(flag), flag);
      assert.ok(!args.includes("--ephemeral"), "a subagent can't start without its thread's record");
      const settings = args.filter((_, i) => args[i - 1] === "-c");
      assert.deepEqual(
        settings.filter((s) => s.startsWith("projects=")),
        [`projects={${JSON.stringify(fs.realpathSync(app))}={trust_level="trusted"}}`],
        "trusted by the path Codex sees, with no link in it",
      );
      assert.match(toldTo(args), /nobody can answer/);
      const schema = after("--output-schema")[0];
      assert.equal(path.dirname(schema), path.join(runFiles, "schemas"));
      assert.deepEqual(
        after("--", 2),
        [`$build ${SPEC} milestone 1`],
        "the prompt is last, and can't be read as a flag",
      );
      assert.equal(group, pid, "a process group of its own, so Ctrl+C is for the script");
      for (const k of ["CODEX_THREAD_ID", "CODEX_SANDBOX", "CODEX_CI"])
        assert.ok(!env.includes(k), `${k} is from a session you're in`);
      for (const k of ["CODEX_HOME", "CODEX_API_KEY"]) assert.ok(env.includes(k), `${k} is how you sign in`);
      // Outside a session, what you set is yours.
      const [{ env: own }] = (await setup(t).run([SPEC], { CODEX_CI: "1" })).sessions;
      assert.ok(own.includes("CODEX_CI"));
    },
  );

  // --- start conditions ---
  const REFUSED = [
    ["a draft", { status: "interviewing" }, /its status is "interviewing"[\s\S]*\/interview/],
    [
      "a spec without a status",
      { files: { [SPEC]: spec().replace(/^Status.*\n/m, "") } },
      /no "Status:" line[\s\S]*\/interview/,
    ],
    [
      "open questions",
      { questions: "<!-- all of them -->\n\n- Which colour?\n- None of the above?" },
      /open questions[\s\S]*Which colour\?[\s\S]*None of the above\?[\s\S]*\/interview/,
    ],
    [
      "no milestones",
      { files: { [SPEC]: spec().replace("## Milestones", "## Steps") } },
      /no table under "## Milestones"/,
    ],
    ["an empty table", { rows: "" }, /no milestones in the table/],
    [
      "a table with other columns",
      { files: { [SPEC]: spec().replace("| #   | Step ", "| Step | #   ") } },
      /01-reading-list\.md:9 [\s\S]*\| Step \| #/,
    ],
    [
      "a row without a number",
      { rows: "| 1 | Search | | | |\n| | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*\| \| Read/,
    ],
    [
      "a number that's missing",
      { rows: "| 1 | Search | | | |\n| 3 | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*\| 3 \| Read/,
    ],
    [
      "a row that isn't written like the others",
      { rows: "| 1 | Search | | | |\n2 | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*2 \| Read/,
    ],
    ["a row without a step", { rows: "| 1 | | | | |" }, /01-reading-list\.md:11 /],
    [
      "a command that's still TODO",
      { commands: { Lint: "`TODO`", Build: "`TODO` (later)" } },
      /Lint, Build[\s\S]*\/bootstrap-project/,
    ],
    [
      "two commands for one check",
      { commands: { Build: "`sh checks/build.sh` and `sh checks/all.sh`" } },
      /"- Build: `command`"/,
    ],
    [
      "a check that AGENTS.md has twice",
      {
        files: { "AGENTS.md": agentsMd(COMMANDS).replace("\n## Workflow", "- Build: `true`\n\n## Workflow") },
      },
      /"- Build: `command`"/,
    ],
    [
      "open questions under a heading in other capitals",
      {
        files: { [SPEC]: spec({ questions: "- Which colour?" }).replace("Open questions", "Open Questions") },
      },
      /Which colour\?/,
    ],
    ["a check that's missing from AGENTS.md", { commands: { Build: "ask Jo" } }, /"- Build: `command`"/],
    [
      "checks that already fail",
      { files: { "broken-build": "x" } },
      /sh checks\/build\.sh[\s\S]*1 problem in build/,
    ],
    [
      "checks that change files",
      { files: { "checks/all.sh": "echo x >> generated.txt" } },
      /The checks change files[\s\S]*generated\.txt/,
    ],
    codex
      ? [
          "rules it can't read",
          { files: { ".codex/rules/project.rules": 'prefix_rule(pattern = ["npm", "install"]\n' } },
          /Codex can't read the rules in \S*\.codex\/rules\/project\.rules:\n[\s\S]*failed to parse policy/,
        ]
      : ["settings it can't read", { files: { ".claude/settings.json": "{" } }, /\.claude\/settings\.json/],
    ...[
      ["a version in the approved packages", "zod@4"],
      ["approved packages that aren't names", "zod and date-fns"],
      ["an approved package that would be read as a flag", "`zod`, `--force`"],
      ["approved packages on lines of their own", "\n  - zod"],
      ["approved packages listed twice", "none\n- Approved packages: zod"],
      ["approved packages that aren't settled", "TBD"],
    ].map(([what, value]) => [
      what,
      { packages: `- **Approved packages:** ${value}\n` },
      /Can't read the approved packages: docs\/specs\/01-reading-list\.md:17 [\s\S]*without versions/,
    ]),
  ];
  const unchanged = ({ git }, before, r) => {
    assert.deepEqual([git("for-each-ref"), git("symbolic-ref", "HEAD"), git("rev-parse", "HEAD")], before);
    assert.deepEqual(r.sessions, [], "no session was started");
  };
  const snapshot = ({ git }) => [git("for-each-ref"), git("symbolic-ref", "HEAD"), git("rev-parse", "HEAD")];
  /** It must say why, and leave everything as it was. */
  const refuses = async (project, why, args, options) => {
    const before = snapshot(project);
    const r = await project.run(args, options);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /^Not started\. /);
    assert.match(r.stderr, why);
    unchanged(project, before, r);
    return r;
  };
  for (const [what, options, why] of REFUSED)
    test(`doesn't start with ${what}`, async (t) => {
      await refuses(setup(t, options), why);
    });

  test("doesn't start with uncommitted changes, and lists them", async (t) => {
    const project = setup(t);
    project.git("config", "status.showUntrackedFiles", "no"); // a setting that hides them
    project.write("new.txt", "mine\n");
    project.write("AGENTS.md", `${agentsMd(COMMANDS)}mine\n`);
    const r = await refuses(project, /uncommitted changes[\s\S]*AGENTS\.md[\s\S]*new\.txt/);
    assert.deepEqual(project.ran(), [], "and before it runs the checks, which can take long");
    assert.ok(!r.stdout.includes("checks"));
  });

  test("doesn't start when Git overlooks changes here, since a run could overwrite them", async (t) => {
    const project = setup(t, { files: { "config.txt": "default\n" } });
    project.git("update-index", "--assume-unchanged", "config.txt");
    project.write("config.txt", "mine\n");
    await refuses(project, /config\.txt[\s\S]*git update-index --no-assume-unchanged/);
  });

  test("doesn't start without the agent, or when it's signed out, and gives the command that fixes it", async (t) => {
    const project = setup(t);
    await refuses(project, new RegExp(`${agent} isn't signed in\\. Run: ${LOGIN}`), [SPEC], {
      SIGNED_OUT: "1",
    });
    fs.rmSync(path.join(project.bin, agent));
    await refuses(project, new RegExp(`${agent} isn't installed[\\s\\S]*https://`), [SPEC], {
      PATH: `${project.bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
    });
  });

  test("doesn't start while another run is going in this folder, and takes over when that one is gone", async (t) => {
    const project = setup(t);
    const locks = path.join(project.runFiles, "../locks");
    fs.mkdirSync(locks, { recursive: true });
    const lock = (pid) => fs.writeFileSync(path.join(locks, String(pid)), "");
    const other = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)", "scripts/build-spec.mjs"]);
    t.after(() => other.kill());
    lock(other.pid);
    await refuses(project, new RegExp(`Another run is going[\\s\\S]*${other.pid}`));
    assert.deepEqual(fs.readdirSync(locks), [String(other.pid)], "the other run's lock is still there");
    other.kill();
    await until(() => other.signalCode);
    // Someone else's process can't be asked whether it's there, but it may be a run too.
    fs.renameSync(path.join(locks, String(other.pid)), path.join(locks, "1"));
    const ps = path.join(project.bin, "ps");
    fs.writeFileSync(
      ps,
      '#!/bin/sh\ncase "$*" in *"-p 1") echo node scripts/build-spec.mjs;; *) /bin/ps "$@";; esac\n',
      {
        mode: 0o755,
      },
    );
    await refuses(project, /Another run is going[\s\S]*process 1\)/);
    fs.rmSync(ps);
    // After a crash and a restart, the number of that run may be someone else's.
    lock(1);
    lock(spawnSync("true").pid);
    assert.equal((await project.run()).status, 0);
    assert.deepEqual(fs.readdirSync(locks), [], "nothing is left at the end");
  });

  test("of runs that start at the same moment, at most one goes on", async (t) => {
    const project = setup(t);
    const all = await Promise.all(Array.from({ length: 5 }, () => project.run()));
    const [won, lost] = [(r) => r.status === 0, (r) => r.status !== 0].map((which) => all.filter(which));
    assert.ok(won.length <= 1, `${won.length} of them finished`);
    for (const r of lost) assert.match(r.stderr, /^Not started\. Another run is going in this folder/);
    assert.equal(project.sessions().length, won.length * 3, "two milestones and the final review");
  });

  // Small systems have a ps that knows other options. What such a one says was never seen: this one says nothing useful.
  const OTHER_PS = "#!/bin/sh\necho 'ps: unrecognized option' >&2\nexit 1\n";
  for (const [what, ps] of [
    ["there's no ps", null],
    ["ps doesn't know our options", OTHER_PS],
  ])
    test(`where ${what}, a lock counts for as long as its process is there`, async (t) => {
      const project = setup(t);
      const bin = path.join(project.bin, "../few");
      fs.mkdirSync(bin);
      fs.symlinkSync(
        execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim(),
        path.join(bin, "git"),
      );
      if (ps) fs.writeFileSync(path.join(bin, "ps"), ps, { mode: 0o755 });
      const lock = path.join(project.runFiles, `../locks/${process.pid}`);
      fs.mkdirSync(path.dirname(lock), { recursive: true });
      fs.writeFileSync(lock, "");
      await refuses(project, /Another run is going/, [SPEC], { PATH: bin });
      fs.renameSync(lock, path.join(lock, "..", String(spawnSync("true").pid)));
      await refuses(project, new RegExp(`${agent} isn't installed`), [SPEC], { PATH: bin });
    });

  test("what a run started can't start another one, which would end what it's part of", async (t) => {
    const project = setup(t);
    const [{ mark }] = (await project.run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } }))
      .sessions;
    assert.ok(mark);
    // In a group of its own: when this goes wrong, the script ends everything in its group.
    const r = await project.run([SPEC], { BUILD_SPEC_RUN: mark, detached: true });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /^Not started\. .*Start it from a new terminal\.$/m);
    assert.equal(r.sessions.length, 1);
    assert.equal(
      (await setup(t).run([SPEC], { BUILD_SPEC_RUN: mark })).status,
      0,
      "in another folder it can",
    );
  });

  test("a second run during a real one is told so, whichever spec it's for", async (t) => {
    const other = "docs/specs/02-other.md";
    const project = setup(t, { files: { [other]: spec() } });
    const plan = { 1: { run: "echo half > half-done.txt", background: true, hangs: true } };
    const first = project.run([SPEC], { plan });
    await until(() => project.sessions().length);
    for (const which of [SPEC, other]) {
      const r = await project.run([which]);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^Not started\. Another run is going in this folder/);
      assert.doesNotMatch(r.stderr, /delete|half-done/);
    }
    const [{ pid, server }] = project.sessions();
    for (const process_ of [pid, server])
      assert.ok(process.kill(process_, 0), "and doesn't end the first one's session");
    assert.equal(project.sessions().length, 1);
    first.child.kill();
    await first;
  });

  test("never reuses a branch it doesn't know", async (t) => {
    const project = setup(t);
    project.git("branch", BRANCH);
    await refuses(project, /build-spec\/01-reading-list already exists/);
  });

  test("says so when the spec is already built", async (t) => {
    const project = setup(t);
    assert.equal((await project.run()).status, 0);
    const before = [project.git("for-each-ref"), project.sessions().length];
    for (const at of [BRANCH, "main"]) {
      project.git("switch", "-q", at);
      const r = await project.run();
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /already built[\s\S]*build-spec\/01-reading-list/);
    }
    const other = setup(t, { status: "done" }); // by hand, or in another clone
    const r = await other.run();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /already built/);
    assert.deepEqual([project.git("for-each-ref"), project.sessions().length], before);
    assert.deepEqual(r.sessions, []);
  });

  test("a spec isn't called built when the run's branch lost its work, or is gone", async (t) => {
    const project = setup(t);
    const { git, run, state } = project;
    assert.equal((await run([SPEC], { plan: reviewing({}, { run: FIXES }) })).status, 0);
    const { milestones, review } = state();
    const head = git("rev-parse", BRANCH);
    for (const [to, why] of [
      [
        milestones[1].to,
        `the fixes of the final review aren't on the branch ${BRANCH} any more. They were at ${review.to}.`,
      ],
      [
        milestones[0].from,
        `the work of milestone 1 isn't on the branch ${BRANCH} any more. It was at ${milestones[0].to}.`,
      ],
    ]) {
      git("reset", "-q", "--hard", to);
      const r = await run();
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.ok(r.stderr.startsWith(`Not started. A run has built this spec, but ${why}`), r.stderr);
    }
    git("reset", "-q", "--hard", head);
    assert.equal((await run()).status, 0, "with all of it back, it's built");
    git("switch", "-q", "main");
    git("branch", "-D", "-q", BRANCH);
    const gone = await run();
    assert.equal(gone.status, 1, gone.stdout + gone.stderr);
    assert.ok(
      gone.stderr.startsWith(
        `Not started. A run has built this spec on the branch ${BRANCH}, but that branch is gone. To build it again, delete the folder `,
      ),
      gone.stderr,
    );

    // The fixes of a final review that were undone never were on it.
    const undone = setup(t);
    assert.equal(
      (await undone.run([SPEC], { plan: reviewing({}, { run: `touch broken-all && ${FIXES}` }) })).status,
      0,
    );
    assert.equal(undone.state().review.status, "undone");
    assert.match((await undone.run()).stdout, /is already built, on the branch/);
  });

  test("a run that goes on after its final review stops when the review's fixes aren't on the branch any more", async (t) => {
    // The last commit fails, so the run stops after its review.
    const hook = `#!/bin/sh\ngit show ":${SPEC}" | grep -q "^Status: done" || exit 0\necho "no way" >&2\nexit 1\n`;
    const { git, run, state } = setup(t, { files: { "hooks/pre-commit": hook } });
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/pre-commit"), 0o755);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    assert.equal((await run([SPEC], { plan: reviewing({}, { run: FIXES }) })).status, 1);
    git("config", "--unset", "core.hooksPath");
    const { milestones, review } = state();
    assert.equal(review.status, "done");
    git("reset", "-q", "--hard", milestones[1].to);
    const r = await run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.ok(
      r.stderr.startsWith(
        `Not started. The fixes of the final review aren't on the branch ${BRANCH} any more. They were at ${review.to}.`,
      ),
      r.stderr,
    );
  });

  test("a spec that a session left uncommitted, and calls done, is kept aside too", async (t) => {
    const edit = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && echo "A note." >> ${SPEC}`;
    const { app, git, run } = setup(t);
    const plan = { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${edit}` } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /It isn't done:\n  - Something is left uncommitted:\n    M docs/);
    const text = fs.readFileSync(path.join(app, SPEC), "utf8");
    assert.match(text, /^Status: building/m);
    assert.doesNotMatch(text, /A note/);
    assert.match(git("show", `${FAILED}:${SPEC}`), /^Status: done[\s\S]*A note\./m);
  });

  test("a finished run doesn't count for a spec that has changed since", async (t) => {
    const project = setup(t);
    assert.equal((await project.run()).status, 0);
    project.write(SPEC, spec({ rows: "| 1 | Search | | | |\n| 2 | Read | | | |\n| 3 | Rate | | | |" }));
    project.git("commit", "-qam", "one more milestone");
    const r = await project.run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Not started\. A run has built this spec, but its milestones have changed since/);
  });

  test("only the script says that a spec is built", async (t) => {
    const saysDone = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && echo 1 > m.txt && git add -A && git commit -qm "feat: too early"`;
    for (const [plan, status] of [
      [{ 1: { run: saysDone }, 2: { reviewer: null } }, 1],
      [{ 2: { run: saysDone, reviewer: null } }, 1],
      [{ 1: { run: saysDone } }, 0],
    ]) {
      const { git, run, state } = setup(t);
      const r = await run([SPEC, "--repairs", "0"], { plan });
      assert.equal(r.status, status, r.stdout + r.stderr);
      assert.match(git("show", `HEAD:${SPEC}`), status ? /^Status: building/m : /^Status: done/m);
      const { from } = state().milestones[1];
      if (from)
        assert.match(git("show", `${from}:${SPEC}`), /^Status: building/m, "for the next session too");
      assert.equal(git("status", "--porcelain"), "");
      assert.match(r.sessions[0].args.join(" "), /Leave the spec's Status line alone/);
    }
  });

  test("a spec that already says building, and a session that already says done", async (t) => {
    const { git, run } = setup(t, { status: "building" });
    const done = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && git commit -qam "feat: 2"`;
    const r = await run([SPEC], { plan: { 2: { run: done } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(git("log", "--format=%s", "main..HEAD").split("\n"), ["feat: 2", "feat: milestone 1"]);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
  });

  test("a project without an allow list still gets its edits", async (t) => {
    const { run } = setup(t, { files: { ".claude/settings.json": "{}" } });
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!r.sessions[0].args.includes("--allowedTools"));
  });

  test("explains how it's used when the command is wrong", async (t) => {
    const project = setup(t);
    const before = snapshot(project);
    for (const [args, why] of [
      [[], /Which spec/],
      [["docs/specs/02-nothing.md"], /02-nothing\.md isn't a file/],
      [[SPEC, SPEC], /One spec at a time/],
      [[SPEC, "--fast"], /--fast/],
      [[SPEC, "--repairs", "two"], /--repairs needs a number/],
      [[SPEC, "--repairs", "1.5"], /--repairs needs a number/],
      [[SPEC, "--repairs="], /--repairs needs a number/],
      [["docs"], /docs isn't a file/],
      [["test-results/ignored.md"], /isn't in this project's commits/],
      [[path.join(project.app, "../elsewhere.md")], /isn't in this project's commits/],
      [[SPEC, "--from", "0"], /--from needs the number of a milestone/],
      [[SPEC, "--from", "two"], /--from needs the number of a milestone/],
      [[SPEC, "--from", "3"], /--from 3: this spec has only 2 milestones/],
      [[SPEC, "--hours", "0"], /--hours needs a number above 0/],
      [[SPEC, "--hours", "8h"], /--hours needs a number above 0/],
      [[SPEC, "--hours=-8"], /--hours needs a number above 0/],
      [[SPEC, "--session-minutes", "-5"], /--session-minutes/],
      [[SPEC, "--session-minutes", ""], /--session-minutes needs a number above 0/],
    ]) {
      project.write("test-results/ignored.md", spec());
      fs.writeFileSync(path.join(project.app, "../elsewhere.md"), spec());
      const r = await project.run(args);
      assert.equal(r.status, 2, `${args}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, why);
      assert.match(r.stderr, /Usage: node scripts\/build-spec\.mjs/);
      unchanged(project, before, r);
    }
    const r = await project.run([path.join(project.app, SPEC)], { cwd: os.tmpdir() });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /git repository/);
  });

  test("a check that says none is skipped, and the summary says it doesn't exist here", async (t) => {
    const { run, ran, state } = setup(t, {
      commands: { Build: "none", "Test (browser/e2e)": "none, there's no UI" },
    });
    const r = await run();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(ran(), ["all", "all", "all"]);
    assert.deepEqual(state().milestones[0].checks[1], { name: "Build", command: null, ok: null });
    assert.match(r.stdout, /This project has no: Build, Test \(browser\/e2e\)/);
  });

  test("a milestone or command in a comment doesn't count", async (t) => {
    const { run, ran, state } = setup(t, {
      rows: "| 1 | Search | | | |\n\n<!--\n| 2 | Later, maybe | | | |\n-->",
      files: {
        "AGENTS.md": agentsMd(COMMANDS).replace("\n## Workflow", "<!--\n- Build: `true`\n-->\n\n## Workflow"),
      },
    });
    const r = await run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(state().milestones.length, 1);
    assert.deepEqual(ran(), ["all", "build", "e2e", "all", "build", "e2e"]);
  });

  test("a step may have a | in it", async (t) => {
    const { run, state } = setup(t, { rows: "| 1 | Show `a \\| b`. | | | |" });
    assert.equal((await run()).status, 0);
    assert.equal(state().milestones[0].title, "Show `a | b`");
  });

  test("starts when Open questions only holds the template's own words", async (t) => {
    const questions =
      "<!-- settled\non Monday -->\n\nEmpty when the spec is approved. Parked items need a default and an owner.\n\n-\n- None.";
    const r = await setup(t, { questions }).run();
    assert.equal(r.status, 0, r.stderr);
  });

  test("works from a subfolder, with the spec's path from there", async (t) => {
    const { app, run } = setup(t);
    const r = await run(["01-reading-list.md"], { cwd: path.join(app, "docs/specs") });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.sessions[0].prompt, `${BUILD} ${SPEC} milestone 1`);
    assert.equal(r.sessions[0].cwd, app);
  });

  // --- when a milestone is done ---
  const COMMIT = 'git add -A && git commit -qm "feat: milestone 1"';
  const NOT_DONE = [
    [
      "the session says it isn't",
      { report: { status: "not done", summary: "Which colour?\u001b[2J\r\b" } },
      /says it isn't done: Which colour\?$/,
    ],
    [
      "the session ends without a report",
      { report: null, stderr: "Credit balance is too low" },
      /without a report[\s\S]*Credit balance is too low/,
    ],
    ["there are no new commits", { run: "true" }, /made no commits/],
    [
      "it only rewrote an older commit",
      { run: "echo 1 > m1.txt && git add -A && git commit -q --amend -m x" },
      /rewrote commits/,
    ],
    [
      "something is left uncommitted",
      { run: `echo 1 > m1.txt && ${COMMIT} && echo 1 > "left behind.txt"` },
      /uncommitted[\s\S]*left behind\.txt/,
    ],
    ...["all", "build", "e2e"].map((name) => [
      `the script finds that checks/${name}.sh fails, whatever the session said`,
      { run: `touch broken-${name} && ${COMMIT}` },
      new RegExp(`failed \\(sh checks/${name}\\.sh\\)[\\s\\S]*1 problem in ${name}`),
    ]),
    [
      "it moved the branch you started from",
      { run: `echo 1 > m1.txt && ${COMMIT} && git branch -f main HEAD` },
      /moved or deleted[\s\S]*main was at [0-9a-f]{40}/,
    ],
    [
      "it deleted another branch",
      { run: `echo 1 > m1.txt && ${COMMIT} && git branch -qD yours` },
      /yours was at/,
    ],
    [
      "it reported, went on, and then took it back",
      { changesItsMind: true, MINUTE: "2000" },
      /says it isn't done: The background tests failed\./,
    ],
    ["no reviewer ran", { reviewer: null }, /No reviewer/],
    [
      "the reviewer didn't finish",
      { reviewer: { subagent_type: "reviewer", status: "failed" } },
      /No reviewer/,
    ],
    [
      "another kind of subagent ran",
      { reviewer: { subagent_type: "Explore", status: "completed" } },
      /No reviewer/,
    ],
    ...(codex
      ? [
          [
            "its answer isn't in the shape it was given",
            { says: "I couldn't finish it." },
            /without a report\. I couldn't finish it\./,
          ],
          ["its answer is a list", { says: '["done"]' }, /without a report\. \["done"\]/],
          [
            "its reviewer's own turn failed",
            { reviewer: { subagent_type: "reviewer", status: "errored" } },
            /No reviewer/,
          ],
          [
            "it says nothing about what's missing",
            { report: { status: "not done", summary: "" } },
            /says it isn't done: $/,
          ],
        ]
      : []),
  ];
  for (const [what, plan, why] of NOT_DONE)
    test(`a milestone isn't done when ${what}`, async (t) => {
      const { git, run, state } = setup(t);
      git("branch", "yours");
      const { MINUTE = "600", ...session } = plan;
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: session }, BUILD_SPEC_MINUTE_MS: MINUTE });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      const { milestones, stopped } = state();
      assert.deepEqual(
        milestones.map((m) => m.status),
        ["failed", "waiting"],
      );
      // Without a report, what the reviewer found is lost too.
      const count = plan.report === null || plan.says ? 2 : 1;
      assert.equal(milestones[0].problems.length, count, "only what isn't true");
      assert.match(milestones[0].problems[0], why);
      assert.ok(stopped);
      assert.equal(r.sessions.length, 1, "the next milestone doesn't start");
      assert.match(
        git("show", `HEAD:${SPEC}`),
        /^Status: (building|approved) /m,
        "the spec isn't marked done",
      );

      assert.match(r.stdout, /^Stopped at milestone 1, "Search"\./m);
      assert.equal(r.stdout.split(milestones[0].problems[0]).length, 2, "it's told once");
      assert.ok(r.stdout.split(" was at ").length <= 2);
      assert.match(r.stdout, /✗ 1  Search\n  · 2  Mark a book as read/);
      assert.doesNotMatch(r.stdout, /Done:/);
    });

  only("codex")("a session that needs you and says nothing more still stops the run, to ask", async (t) => {
    const { run, state } = setup(t);
    const report = { status: "needs you", summary: "", question: "", suggestion: "" };
    const r = await run([SPEC], { plan: { 1: { report } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const [m] = state().milestones;
    assert.deepEqual([m.status, m.problems[0]], ["needs you", "It needs a decision from you: "]);
  });

  test("a milestone isn't done when its checks leave something uncommitted", async (t) => {
    const { run } = setup(t, {
      files: { "checks/e2e.sh": "[ ! -e m1.txt ] || echo x > left-by-check.txt\n" },
    });
    const r = await run([SPEC, "--repairs", "0"]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /It isn't done:\n  - Something is left uncommitted:\n    \?\? left-by-check\.txt/);
  });

  test("names everything that's wrong at once, and a later milestone keeps the earlier ones", async (t) => {
    const { git, run, state } = setup(t);
    const plan = { 2: { run: "touch broken-all broken-e2e", reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    const [first, second] = state().milestones;
    assert.deepEqual([first.status, second.status], ["done", "failed"]);
    assert.equal(second.problems.length, 5, second.problems.join("\n"));
    assert.equal(second.from, first.to);
    assert.equal(git("rev-parse", "HEAD"), first.to);
    assert.match(r.stdout, /✓ 1  Search\n  ✗ 2  Mark/);
  });

  test("a branch you work on in another worktree may move", async (t) => {
    const { git, run } = setup(t);
    for (const name of ["stays", "ends"]) git("worktree", "add", "-q", "-b", name, `../${name}`);
    git("branch", "starts");
    const during = [
      "git worktree add -q ../starts starts",
      ...["stays", "ends", "starts"].map((d) => `git -C ../${d} commit -q --allow-empty -m mine`),
      "git worktree remove ../ends",
      `echo 1 > m1.txt && ${COMMIT}`,
    ].join(" && ");
    const r = await run([SPEC], { plan: { 1: { run: during } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const name of ["stays", "ends", "starts"])
      assert.equal(git("log", "-1", "--format=%s", name), "mine");
  });

  test("warns about new files that Git ignores, which a fresh clone wouldn't have", async (t) => {
    const { run, state } = setup(t, { files: { ".gitignore": "test-results/\nlib/\n" } });
    const plan = {
      1: { run: `mkdir -p src/lib && echo 1 > src/lib/x.js && echo 1 > src/a.js && ${COMMIT}` },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.warnings.length),
      [1, 0],
      "once, for the milestone that made them",
    );
    assert.match(
      r.stdout,
      /✓ 1  Search\n      ! Git ignores src\/lib\/, so a fresh clone won't have it\.\n  ✓ 2/,
    );
  });

  test("doesn't warn about node_modules, which every clone makes itself", async (t) => {
    const { run, state } = setup(t, {
      files: { ".gitignore": "test-results/\nnode_modules/\nmy_node_modules/\n" },
    });
    const folders = ["node_modules", "web/node_modules", "my_node_modules"];
    const plan = {
      1: {
        run: `mkdir -p ${folders.join(" ")} && for d in ${folders.join(" ")}; do echo 1 > $d/x; done && echo 1 > web/a && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      "Git ignores my_node_modules/, so a fresh clone won't have it.",
    ]);
  });

  test("node_modules from an earlier milestone never goes to a side branch", async (t) => {
    const { app, git, run } = setup(t, { files: { ".gitignore": "test-results/\nnode_modules/\n" } });
    const plan = {
      1: { run: `mkdir node_modules && echo 1 > node_modules/x && echo 1 > a && ${COMMIT}` },
      2: { run: "echo test-results/ > .gitignore && echo 2 > b", reviewer: null },
    };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(git("ls-tree", "-r", "--name-only", `${BRANCH}-m2-failed`, "node_modules", "b"), "b");
    assert.ok(fs.existsSync(path.join(app, "node_modules/x")), "and it's still here");
  });

  test("a branch that can't be made isn't a run that stopped", async (t) => {
    const { git, run, runFiles } = setup(t);
    git("branch", "build-spec"); // Git can't have build-spec/01-reading-list next to it
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^Not started\. git switch failed: [\s\S]*build-spec/);
    assert.ok(!fs.existsSync(path.join(runFiles, "state.json")), "so it can be started again");
  });

  test("a post-checkout hook that fails is told as a run that stopped, since the branch is there", async (t) => {
    const { git, run, write } = setup(t, {
      files: { "hooks/post-checkout": "#!/bin/sh\necho no-lfs >&2\nexit 2\n" },
    });
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/post-checkout"), 0o755);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^Stopped at milestone 1[\s\S]*no-lfs[\s\S]*Branch: build-spec/m);
    assert.doesNotMatch(r.stderr, /Not started/);
  });

  test("stops when the branch was switched, and touches nothing", async (t) => {
    const { git, run, ran, state } = setup(t);
    const r = await run([SPEC], {
      plan: { 1: { run: `git switch -qc other && echo 1 > m1.txt && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Stopped at milestone 1[\s\S]*is on "other" now/);
    assert.equal(state().milestones[0].status, "stopped");
    assert.equal(git("symbolic-ref", "--short", "HEAD"), "other");
    assert.equal(git("log", "-1", "--format=%s"), "feat: milestone 1");
    assert.deepEqual(ran(), ["all", "build", "e2e"], "it doesn't check the wrong branch");
  });

  test("says so when a session switched to the branch you started from and committed there", async (t) => {
    const { git, run } = setup(t);
    const base = git("rev-parse", "main");
    const r = await run([SPEC], {
      plan: { 1: { run: `git switch -q main && echo 1 > m1.txt && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      new RegExp(`is on "main" now[\\s\\S]*moved or deleted[\\s\\S]*main was at ${base}`),
    );
  });

  test("stops when a session left no branch checked out", async (t) => {
    const plan = { 1: { run: `echo 1 > m1.txt && ${COMMIT} && git switch -q --detach` } };
    const r = await setup(t).run([SPEC], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /is on no branch now/);
  });

  test("a pre-commit check that refuses stops the run, and isn't skipped", async (t) => {
    const { git, run, state, write } = setup(t, {
      files: {
        "hooks/pre-commit": `git show ":${SPEC}" | grep -q "^Status: done" || exit 0\necho "no way" >&2\nexit 1\n`,
      },
    });
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/pre-commit"), 0o755);
    write("hooks/pre-commit", `#!/bin/sh\n${git("show", "HEAD:hooks/pre-commit")}\n`);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^Stopped\. [\s\S]*no way/m);
    assert.match(state().stopped, /no way/);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: building/m);
    assert.equal(git("status", "--porcelain"), "", "so it can go on once that's solved");
    git("config", "--unset", "core.hooksPath");
    const again = await run();
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.deepEqual(
      again.sessions.map((s) => s.n),
      ["1", "2", "review"],
      "nothing is built again",
    );
  });

  // --- repairs ---
  const FIX = 'git add -A && git commit -qm "fix: milestone 1"';

  test("a repair is a new session that gets the failing output, and can finish the milestone", async (t) => {
    const { git, run, state } = setup(t);
    const plan = {
      1: [{ run: `touch broken-all broken-e2e && ${COMMIT}` }, { run: `rm broken-all broken-e2e && ${FIX}` }],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, repair, next] = r.sessions;
    assert.equal(r.sessions.length, 4, "and the final review");
    assert.equal(first.prompt, `${BUILD} ${SPEC} milestone 1`);
    assert.equal(next.prompt, `${BUILD} ${SPEC} milestone 2`);
    assert.notEqual(first.pid, repair.pid);

    const { milestones } = state();
    const [m] = milestones;
    assert.ok(repair.prompt.startsWith(`${BUILD} ${SPEC} milestone 1\n\n`), repair.prompt);
    for (const name of ["all", "e2e"]) assert.ok(repair.prompt.includes(`1 problem in ${name}`), name);
    assert.ok(!repair.prompt.includes("build.sh"), "only what failed");
    assert.match(repair.prompt, /prove whether the app or the test is wrong/);
    assert.ok(repair.prompt.includes(m.from), "the reviewer has to see all of the milestone");
    const [, whole] = /All of its output: (\S+)/.exec(repair.prompt);
    assert.equal(fs.readFileSync(whole, "utf8"), "1 problem in all\n");

    assert.deepEqual([m.status, m.tries, m.problems], ["done", 2, []]);
    assert.deepEqual(
      [m.from, m.to],
      ["HEAD~4", "HEAD~2"].map((rev) => git("rev-parse", rev)),
    );
    assert.match(
      r.stdout,
      /^\d\d:\d\d  milestone 1 of 2: repairing "Search" \(try 2\), because All checks failed \(sh checks\/all\.sh\); Test \(browser\/e2e\) failed/m,
    );
  });

  test("stops after 2 failed repairs, and --repairs changes that", async (t) => {
    for (const [flag, tries, said] of [
      [[], 3, "after 2 repairs"],
      [["--repairs", "1"], 2, "after 1 repair"],
      [["--repairs", "0"], 1, "It isn't done:"],
    ]) {
      const { run, state } = setup(t);
      const r = await run([SPEC, ...flag], { plan: { 1: { reviewer: null } } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.deepEqual(
        r.sessions.map((s) => s.n),
        Array(tries).fill("1"),
        "no later milestone starts",
      );
      assert.deepEqual(
        state().milestones.map((m) => [m.status, m.tries]),
        [
          ["failed", tries],
          ["waiting", 0],
        ],
      );
      assert.ok(r.stdout.includes(said), r.stdout);
    }
  });

  test("a repair gets what the last try left wrong, not what's fixed already", async (t) => {
    const { run } = setup(t);
    const plan = {
      1: [
        { run: `touch broken-all && ${COMMIT}` },
        { run: `rm broken-all && touch broken-build && ${FIX}` },
        { run: `rm broken-build && ${FIX}` },
      ],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[2].prompt, /1 problem in build/);
    assert.doesNotMatch(r.sessions[2].prompt, /1 problem in all/);
  });

  test("a repair that changes something needs a reviewer again, and one that changes nothing doesn't", async (t) => {
    const { run, state } = setup(t);
    const plan = {
      1: [
        { run: `touch broken-all && ${COMMIT}` },
        { run: `rm broken-all && ${FIX}`, reviewer: null },
        { run: "true" },
      ],
      2: [
        { report: { status: "not done", summary: "Not sure. ".repeat(500) } },
        { run: "true", reviewer: null },
      ],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[2].prompt, /No reviewer/);
    assert.doesNotMatch(r.sessions[2].prompt, /failed \(sh/);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [3, 2],
    );
    assert.match(r.stdout, /because The session says it isn't done: Not sure\./);
    for (const line of r.stdout.split("\n")) assert.ok(line.length < 250, "an event is one line");
  });

  test("a branch that was moved stays a problem until a repair puts it back", async (t) => {
    for (const [repairs, status] of [
      [[{ run: "true" }], 1],
      [[{ run: "true" }, { run: "git branch -f main $(cat .git/was)" }], 0],
    ]) {
      const { git, run } = setup(t);
      const moves = `git rev-parse main > .git/was && echo 1 > m1.txt && ${COMMIT} && git branch -f main HEAD`;
      const r = await run([SPEC], { plan: { 1: [{ run: moves }, ...repairs] } });
      assert.equal(r.status, status, r.stdout + r.stderr);
      assert.match(r.sessions[2].prompt, /main was at [0-9a-f]{40}/);
      assert.equal(git("log", "-1", "--format=%s", "main") === "base", status === 0);
    }
  });

  test("output with endless lines still fits in a repair, which is told that it's cut", async (t) => {
    const { run } = setup(t, {
      files: {
        "checks/all.sh":
          '[ -e broken-all ] || exit 0\nnode -e \'console.log("x".repeat(3e6)); console.log("the end")\'\nexit 1\n',
      },
    });
    const plan = { 1: [{ run: `touch broken-all && ${COMMIT}` }, { run: `rm broken-all && ${FIX}` }] };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[1].prompt, /…x+\n +the end\n/);
    assert.ok(r.sessions[1].prompt.length < 20_000);
  });

  // --- work that didn't make it ---
  test("keeps all the work of a failed milestone aside, and goes back to the last good one", async (t) => {
    const { app, git, run, state } = setup(t, { files: { "old.txt": "old\n", "gone.txt": "x\n" } });
    const base = git("rev-parse", "main");
    const half = [
      `touch broken-all && ${COMMIT}`,
      "echo staged > staged.txt && git add staged.txt",
      "echo changed > old.txt && rm gone.txt",
      "mkdir -p 'new folder' && echo new > 'new folder/é.txt'",
    ].join(" && ");
    // A project's own pre-commit check would refuse this work, and that may not lose it.
    git("config", "core.hooksPath", "../hooks");
    fs.mkdirSync(path.join(app, "../hooks"));
    fs.writeFileSync(path.join(app, "../hooks/pre-commit"), "#!/bin/sh\n[ ! -e staged.txt ]\n", {
      mode: 0o755,
    });
    const r = await run([SPEC, "--repairs", "1"], {
      plan: { 2: [{ run: half }, { run: "echo 2 > repair.txt" }] },
    });
    assert.equal(r.status, 1, r.stdout + r.stderr);

    const [first, second] = state().milestones;
    const side = `${BRANCH}-m2-failed`;
    assert.equal(git("symbolic-ref", "--short", "HEAD"), BRANCH);
    assert.equal(git("rev-parse", "HEAD"), first.to);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-parse", "main"), base);
    assert.equal(fs.readFileSync(path.join(app, "old.txt"), "utf8"), "old\n");
    assert.ok(fs.existsSync(path.join(app, "m1.txt")), "the good milestone is still here");
    assert.ok(!fs.existsSync(path.join(app, "new folder/é.txt")));

    assert.equal(second.side, side);
    assert.equal(git("rev-parse", `${side}~2`), first.to);
    assert.equal(git("log", "-1", "--format=%s", `${side}~1`), "feat: milestone 1", "its own commit");
    assert.match(git("log", "-1", "--format=%s", side), /milestone 2.*uncommitted/);
    const kept = (f) => git("show", `${side}:${f}`);
    assert.deepEqual(
      [kept("staged.txt"), kept("old.txt"), kept("new folder/é.txt"), kept("repair.txt")],
      ["staged", "changed", "new", "2"],
      "from every try",
    );
    assert.equal(git("ls-tree", side, "gone.txt"), "");

    assert.match(
      r.stdout,
      new RegExp(`Its work is on the branch ${side}\\. ${BRANCH} is back at the last good milestone\\.`),
    );
  });

  test("work that was all committed is kept as it is", async (t) => {
    const { git, run } = setup(t);
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
    assert.equal(r.status, 1);
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
    assert.equal(git("log", "-1", "--format=%s"), "docs(spec): start building 01-reading-list");
    assert.doesNotMatch(r.stdout, /make the change yourself|Put your answer/, "it isn't up to you");
  });

  test("a milestone that left nothing gets no side branch", async (t) => {
    const { git, run, state } = setup(t);
    const r = await run([SPEC], { plan: { 1: { run: "true" } } });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /The session made no commits here\.\n\nIt left no work on this branch\./);
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
    assert.equal(state().milestones[0].side, undefined);
    assert.deepEqual(state().milestones[0].warnings, [], "nothing failed and then passed");
  });

  test("names a new branch when the work went there instead", async (t) => {
    const { git, run } = setup(t);
    const elsewhere = `git switch -qc mine && echo 1 > m1.txt && ${COMMIT} && git switch -q ${BRANCH}`;
    const r = await run([SPEC, "--repairs", "1"], { plan: { 1: [{ run: elsewhere }, { run: "true" }] } });
    assert.equal(r.status, 1);
    assert.match(r.sessions[1].prompt, /made no commits here\. New branches: mine\./);
    assert.match(
      r.stdout,
      /made no commits here\. New branches: mine\.[\s\S]*It left no work on this branch\./,
    );
    assert.equal(git("log", "-1", "--format=%s", "mine"), "feat: milestone 1");
  });

  test("never reuses a side branch that's there already", async (t) => {
    const { git, run } = setup(t);
    git("branch", FAILED);
    git("branch", `${FAILED}-2`);
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
    assert.equal(r.status, 1);
    for (const mine of [FAILED, `${FAILED}-2`]) assert.equal(git("log", "-1", "--format=%s", mine), "base");
    assert.equal(git("log", "-1", "--format=%s", `${FAILED}-3`), "feat: milestone 1");
    assert.ok(r.stdout.includes(`on the branch ${FAILED}-3.`));
  });

  test("what Git can't keep is moved to the run's folder, never deleted", async (t) => {
    const { app, git, run, runFiles, write } = setup(t);
    write("test-results/yours.txt", "mine\n"); // ignored before the run
    const odd = [
      "printf 'test-results/\\ndata/\\n' > .gitignore && mkdir -p data/deep && echo 1 > data/deep/x.db",
      "ln -s x.db data/deep/y.db",
      "git init -q nested && echo 1 > nested/n && git -C nested add n",
      "git -C nested -c user.name=t -c user.email=t@example.com commit -qm n",
      `touch broken-all && git add .gitignore broken-all && git commit -qm "feat: milestone 1"`,
    ].join(" && ");
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: odd } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(git("status", "--porcelain"), "");
    const left = (f) => fs.readFileSync(path.join(runFiles, "left/m1", f), "utf8");
    assert.deepEqual([left("data/deep/x.db"), left("nested/n")], ["1\n", "1\n"]);
    assert.equal(fs.readlinkSync(path.join(runFiles, "left/m1/data/deep/y.db")), "x.db");
    assert.ok(fs.existsSync(path.join(runFiles, "left/m1/nested/.git")));
    assert.equal(fs.readFileSync(path.join(app, "test-results/yours.txt"), "utf8"), "mine\n");
    assert.match(
      r.stdout,
      /Git couldn't keep everything\. The rest is in \S+left\/m1: data\/deep\/x\.db, data\/deep\/y\.db, nested\/\./,
    );
  });

  test("files that were ignored before stay where they are, also when a session took them into Git", async (t) => {
    const { app, git, run, write } = setup(t, {
      files: { ".gitignore": "test-results/\nlocal/\n*.db\n", "cache/a.txt": "x\n" },
    });
    write("local/keys.txt", "mine\n");
    fs.chmodSync(path.join(app, "local/keys.txt"), 0o600);
    const odd = [" first.db", ":ev.db", "dev.db"]; // names that Git could read as a pattern, or that trim() breaks
    const rest = [...odd, "out/x.db", "cache/x.db"]; // the last one's folder isn't ignored as a whole yet
    for (const f of rest) write(f, "mine too\n");
    const takes = `printf 'test-results/\\nout/\\ncache/\\n' > .gitignore && git rm -q cache/a.txt && git add -f dev.db && git commit -qm x && echo 1 > new.txt`;
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: takes } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(fs.readFileSync(path.join(app, "local/keys.txt"), "utf8"), "mine\n");
    for (const f of rest) assert.equal(fs.readFileSync(path.join(app, f), "utf8"), "mine too\n");
    assert.ok(!fs.existsSync(path.join(app, "new.txt")), "what's new isn't one of those");
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(fs.statSync(path.join(app, "local/keys.txt")).mode & 0o777, 0o600);
    assert.equal(
      git("ls-tree", "-r", "--name-only", FAILED, "local"),
      "",
      "the script itself never adds them",
    );
    assert.equal(git("show", `${FAILED}:new.txt`), "1");
    assert.match(
      r.stdout,
      /That branch has files that you had ignored: dev\.db\. Don't push it if it's private\./,
    );
  });

  test("a milestone that's done warns about files that you had ignored and are in Git now", async (t) => {
    const { run, state, write } = setup(t, { files: { ".gitignore": "test-results/\n.env\nlocal/\n" } });
    write(".env", "KEY=1\n");
    write("local/é.txt", "mine\n");
    const r = await run([SPEC], { plan: { 1: { run: `echo test-results/ > .gitignore && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      "Files that you had ignored are in Git now: .env, local/é.txt. Don't push them if they're private.",
    ]);
  });

  test("keeps what a session stopped tracking, or put in the place of a file", async (t) => {
    const { app, git, run, runFiles } = setup(t, {
      files: {
        "books.json": "old\n",
        store: "a file\n",
        "Case.txt": "x\n",
        "deep/gone.txt": "x\n",
        "was/dir.txt": "x\n",
      },
    });
    const odd = [
      "git rm -q --cached books.json && echo new > books.json",
      "rm store && mkdir store && echo 1 > store/a.db",
      "git mv Case.txt case.txt && git rm -qr deep was && echo x > was",
      "printf 'test-results/\\nbooks.json\\n*.db\\n' > .gitignore && touch broken-all",
      COMMIT,
    ].join(" && ");
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: odd } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const left = (f) => fs.readFileSync(path.join(runFiles, "left/m1", f), "utf8");
    assert.deepEqual([left("books.json"), left("store/a.db")], ["new\n", "1\n"]);
    assert.match(r.stdout, /The rest is in \S+left\/m1: books\.json, store\./);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(fs.readFileSync(path.join(app, "store"), "utf8"), "a file\n");
  });

  test("leaves changes inside a submodule alone, and says that they're there", async (t) => {
    const { app, git, run } = setup(t);
    const sub = path.join(app, "../sub");
    const inSub = (...a) =>
      execFileSync("git", ["-C", sub, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a]);
    fs.mkdirSync(sub);
    fs.writeFileSync(path.join(sub, "x"), "old\n");
    inSub("init", "-q");
    inSub("add", "x");
    inSub("commit", "-qm", "x");
    git("-c", "protocol.file.allow=always", "submodule", "--quiet", "add", sub, "sub");
    git("commit", "-qm", "sub");
    git("config", "submodule.recurse", "true");
    const r = await run([SPEC, "--repairs", "0"], {
      plan: { 1: { run: `echo 1 > m1.txt && echo new > sub/x && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.equal(fs.readFileSync(path.join(app, "sub/x"), "utf8"), "new\n");
    assert.match(r.stdout, /Still changed here: sub\./);
  });

  test("says where the work is when the folder can't be cleaned up", async (t) => {
    const { app, git, run } = setup(t);
    const stuck = path.join(app, "data");
    const odd = `echo data/ >> .gitignore && mkdir data && echo 1 > data/x && chmod 555 data && ${COMMIT}`;
    const plan = { 1: { run: odd, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    fs.chmodSync(stuck, 0o755);
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /- No reviewer[\s\S]*Its work is on the branch \S+-m1-failed, but this folder couldn't be cleaned up: mv/,
    );
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
    assert.equal(fs.readFileSync(path.join(stuck, "x"), "utf8"), "1\n");
  });

  test("when the work can't be saved, nothing is put back", async (t) => {
    const { app, git, run } = setup(t);
    // Git refuses to add a repository without commits.
    const plan = {
      1: {
        run: `echo 1 > m1.txt && ${COMMIT} && echo half > half.txt && git init -q empty && echo 1 > empty/x`,
      },
    };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /- Something is left uncommitted[\s\S]*Its work couldn't be saved, so it's still here, on the branch and in this folder: git add failed/,
    );
    assert.equal(git("log", "-1", "--format=%s"), "feat: milestone 1");
    assert.equal(fs.readFileSync(path.join(app, "half.txt"), "utf8"), "half\n");
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
  });

  test("stops, and puts nothing back, when the branch was switched during the checks", async (t) => {
    for (const broken of ["true", "false"]) {
      const { git, run, state } = setup(t, {
        files: { "checks/e2e.sh": `[ -e m1.txt ] || exit 0\ngit switch -q yours\n${broken}\n` },
      });
      git("branch", "yours");
      const r = await run([SPEC, "--repairs", "0"]);
      assert.equal(r.status, 1);
      assert.match(r.stdout, /This folder is on "yours" now/);
      assert.equal(state().milestones[0].status, "stopped");
      assert.equal(git("log", "-1", "--format=%s", "yours"), "base");
      assert.equal(git("log", "-1", "--format=%s", BRANCH), "feat: milestone 1");
      assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
    }
  });

  // --- what a session may not change ---
  /** An app whose checks go through package.json, like the ones /bootstrap-project makes. */
  const GUARDED = {
    commands: {
      "All checks": "`npm run -s check`",
      Build:
        "`sh -c 'node --import ./checks/hook.mjs --test tests/app.test.mjs' && cd web && node scripts/built README.md`",
      "Test (browser/e2e)": "`npm --prefix e2e run -s e2e`",
    },
    files: {
      ".gitignore": "test-results/\n.claude/settings.local.json\n",
      "package.json": JSON.stringify({
        scripts: {
          // The first part is as if run-s were installed. A * on its own is no pattern for scripts.
          check:
            "echo run-s 'lint:*' '*' && echo concurrently npm:types && npm run -s lint:js && sh ./checks/all.sh src/main.ts --config=vitest.config.ts",
          types: "true",
          // What's after || never runs here, but it's followed all the same.
          "lint:js":
            "sh checks/lint.sh || A=1 ./checks/own.sh || bun run checks/bun.ts || node tests/run.mjs",
          "lint:css": "echo lint:css", // names itself
          dev: "node dev.mjs",
        },
      }),
      "checks/lint.sh": "exit 0\n",
      "checks/hook.mjs": "globalThis.names = ['test(\"x\", () => {})'];\n", // reads like a test
      "web/scripts/built.js": "process.exit(0);\n",
      "web/README.md": "x\n",
      "checks/own.sh": "exit 0\n",
      "checks/bun.ts": "export {};\n",
      "tests/run.mjs": "process.exit(0);\n",
      "src/main.ts": "export {};\n",
      "e2e/package.json": '{ "scripts": { "e2e": "sh ../checks/e2e.sh" } }',
      "vitest.config.ts": "export default {};\n",
      "packages/web/package.json": '{ "scripts": { "check": "sh run.sh" } }', // for `npm run check --workspaces`
      "packages/web/run.sh": "exit 0\n",
      "tests/app.test.mjs": 'import { test } from "node:test";\ntest("adds a book", () => {});\n',
      "tests/fixture/package.json": '{ "scripts": { "check": "true" } }',
      ".claude/hooks/git-guard.mjs": "// guard\n",
      ".claude/skills/build/SKILL.md": "Build it.\n",
      ".claude/agents/reviewer.md": "Review it.\n",
      ".codex/rules/git-guard.rules": "# rules\n",
      ".githooks/pre-commit": "#!/bin/sh\n",
    },
  };
  const script = (name, text) =>
    `node -e 'const p = JSON.parse(fs.readFileSync("package.json")); p.scripts["${name}"] = "${text}"; fs.writeFileSync("package.json", JSON.stringify(p))'`;
  for (const [what, change, named, uncommitted] of [
    ["the project's permissions", "echo {} > .claude/settings.json", ".claude/settings.json"],
    [
      "your own permissions, which Git ignores",
      "echo {} > .claude/settings.local.json",
      ".claude/settings.local.json",
    ],
    ["a hook, without a commit", null, ".claude/hooks/git-guard.mjs", "echo > .claude/hooks/git-guard.mjs"],
    [
      "a new skill, without a commit",
      null,
      ".claude/skills/y/SKILL.md",
      "mkdir .claude/skills/y && echo > .claude/skills/y/SKILL.md",
    ],
    [
      "the skills",
      "mkdir -p .claude/skills/x && echo x > .claude/skills/x/SKILL.md",
      ".claude/skills/x/SKILL.md",
    ],
    ["the reviewer", "rm .claude/agents/reviewer.md", ".claude/agents/reviewer.md"],
    ["the rules for another agent", "echo > .codex/rules/git-guard.rules", ".codex/rules/git-guard.rules"],
    ["the check before a commit", "echo > .githooks/pre-commit", ".githooks/pre-commit"],
    [
      "a command in AGENTS.md",
      "sed -i.bak 's/npm run -s check/true/' AGENTS.md && rm AGENTS.md.bak",
      "the Commands in AGENTS.md",
    ],
    ["AGENTS.md, by deleting it", "rm AGENTS.md", "the Commands in AGENTS.md"],
    ["a script that a check runs", script("lint:js", "true"), '"lint:js" in package.json'],
    ["a script that a check runs by pattern", script("lint:css", "false"), '"lint:css" in package.json'],
    ["what runs before a check", script("prelint:js", "true"), '"prelint:js" in package.json'],
    ["what runs after a check", script("postlint:js", "true"), '"postlint:js" in package.json'],
    ["a file that a check in a package runs", "echo > packages/web/run.sh", "packages/web/run.sh"],
    ["another agent's hooks", "mkdir .agents && echo {} > .agents/hooks.json", ".agents/hooks.json"],
    [
      "the check before a commit, with Husky",
      "mkdir .husky && echo > .husky/pre-commit",
      ".husky/pre-commit",
    ],
    ["a script that a check names as npm:", script("types", "false"), '"types" in package.json'],
    ["the package of the browser tests", "echo '{}' > e2e/package.json", '"e2e" in e2e/package.json'],
    ["a file that a check runs in a folder", "echo > web/scripts/built.js", "web/scripts/built.js"],
    ["a file that is a command itself", "echo > checks/own.sh", "checks/own.sh"],
    ["a file that Bun runs", "echo > checks/bun.ts", "checks/bun.ts"],
    ["a file in tests/ that runs them", "echo > tests/run.mjs", "tests/run.mjs"],
    ["a file that a check loads", "echo > checks/hook.mjs", "checks/hook.mjs"],
    ["package.json, by deleting it", "rm package.json", '"check" in package.json'],
    ["a file that a check runs", "echo exit 0 > checks/all.sh", "checks/all.sh"],
  ])
    test(`stops without a repair when a session changed ${what}`, async (t) => {
      const { git, run, state, ran } = setup(t, GUARDED);
      const plan = {
        1: { run: `echo 1 > m1.txt && ${change ? `${change} && ${COMMIT}` : `${COMMIT} && ${uncommitted}`}` },
      };
      const r = await run([SPEC], { plan });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
      const [m] = state().milestones;
      assert.equal(m.status, "failed");
      assert.equal(m.problems.length, 1);
      assert.ok(m.problems[0].startsWith(`It changed ${named}`), m.problems[0]);
      assert.match(r.stdout, /It isn't done:\n  - It changed [\s\S]*no repair/);
      assert.equal(ran().filter((c) => c === "all").length, 1, "nothing is run that it may have changed");

      assert.equal(git("status", "--porcelain"), "");
      assert.equal(git("rev-parse", "HEAD"), m.from);
      assert.equal(git("show", `${FAILED}:m1.txt`), "1");
      const kept = git("diff", "--name-only", BRANCH, FAILED).split("\n");
      const file = named.replace(/^.* in /, "");
      assert.equal(kept.includes(file), !what.includes("Git ignores"), `${kept}`);
    });

  // --- in an app that a plugin set up ---
  const IN_PLUGIN = codex ? "$callista:build" : "/callista:build";
  const REVIEWER = codex ? "reviewer" : "callista:reviewer"; // Codex's is the app's own: setup gives it one
  const reviewedBy = (subagent_type) => ({ reviewer: { subagent_type, status: "completed" } });
  test("in an app that a plugin set up, the plugin's copy of the script builds with that plugin's skills", async (t) => {
    const { run, state, plugin } = setup(t, { plugin: true });
    const plan = {
      // The Finder writes those where you look, also in a plugin.
      1: {
        ...reviewedBy(REVIEWER),
        run: `echo 1 > m1.txt && touch '${plugin.root}/skills/.DS_Store' && ${COMMIT}`,
      },
      2: reviewedBy(REVIEWER),
      review: reviewedBy(REVIEWER),
    };
    const r = await run([SPEC], { plan, asIs: true }); // the plugin's own agent, without --agent
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      r.sessions.map((s) => s.prompt.split("\n")[0]),
      [
        `${IN_PLUGIN} ${SPEC} milestone 1`,
        `${IN_PLUGIN} ${SPEC} milestone 2`,
        r.sessions[2].prompt.split("\n")[0],
      ],
    );
    assert.ok(r.sessions[2].prompt.includes(`Spawn the ${REVIEWER} subagent`), "the final review");
    for (const s of r.sessions) {
      assert.ok(toldTo(s.args).includes(`the ${REVIEWER} subagent has finished`) || s.n === "review");
      if (codex) {
        // Codex leaves out your own config.toml, where you turned the plugin on (seen in 0.180.0).
        assert.equal(s.args[s.args.indexOf("--ignore-user-config")], "--ignore-user-config");
        // <plugin>@<marketplace>, from where it's installed.
        assert.equal(s.args[s.args.indexOf('plugins={"callista@local"={enabled=true}}') - 1], "-c");
      } else {
        // Claude Code leaves out the plugins of your own settings, and loads this one for the session.
        assert.equal(s.args[s.args.indexOf("--setting-sources") + 1], "project");
        assert.equal(s.args[s.args.indexOf("--plugin-dir") + 1], plugin.root);
      }
    }
    assert.deepEqual(
      state().milestones.map((m) => m.status),
      ["done", "done"],
    );
    assert.equal(state().agent, agent);
  });

  only("claude")(
    "only the reviewer that the skills name counts, and the command to go on runs the same copy again",
    async (t) => {
      for (const [plugin, other] of [
        [true, "reviewer"],
        [false, "callista:reviewer"],
      ]) {
        const { run, state, plugin: copy } = setup(t, { plugin });
        const r = await run([SPEC, "--repairs", "0"], { plan: { 1: reviewedBy(other) } });
        assert.equal(r.status, 1, r.stdout + r.stderr);
        assert.deepEqual(state().milestones[0].problems, ["No reviewer finished in this session."], other);
        if (copy)
          assert.ok(
            r.stdout.includes(`To go on from there: node ${copy.script} ${SPEC} --repairs 0`),
            r.stdout,
          );
      }
    },
  );

  test("the copy in one agent's plugin doesn't start the other agent's sessions", async (t) => {
    const { run, git } = setup(t, { plugin: true });
    const [other, mine] = codex ? ["claude", "Codex"] : ["codex", "Claude Code"];
    const r = await run([SPEC, "--agent", other], { asIs: true });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.ok(
      r.stderr.startsWith(
        `Not started. This copy of the script comes with Callista's plugin for ${mine}, and its sessions are ${mine}'s, with the skills of that plugin.`,
      ),
      r.stderr,
    );
    assert.equal(r.sessions.length, 0);
    assert.equal(git("branch", "--list", BRANCH), "");
  });

  only("codex")(
    "the Codex plugin's copy starts only from where Codex keeps the plugins it installed",
    async (t) => {
      // Codex's own is <marketplace>/<plugin>/<version> in that folder (seen in 0.180.0).
      for (const where of [
        "elsewhere",
        `../callista/${VERSION}`,
        `callista/${VERSION}`,
        `more/callista/callista/${VERSION}`,
      ]) {
        const { run, git, plugin } = setup(t, { plugin: where });
        const r = await run([SPEC]);
        assert.equal(r.status, 1, r.stdout + r.stderr);
        assert.ok(r.stderr.includes(`Codex loads a plugin only from its own folder of plugins`), r.stderr);
        assert.ok(r.stderr.includes(plugin.root), where);
        assert.equal(r.sessions.length, 0);
        assert.equal(git("branch", "--list", BRANCH), "");
      }
    },
  );

  test("a copy of the script that isn't in a plugin's skill uses the app's own skills, whatever is around it", async (t) => {
    const { run, app } = setup(t);
    // The folder three up from it would be a plugin's, if the copy were in skills/build-spec/scripts/.
    const dir = path.dirname(app);
    fs.mkdirSync(path.join(dir, ".claude-plugin"));
    for (const f of [".claude-plugin/plugin.json", "plugin.json"])
      fs.writeFileSync(path.join(dir, f), '{ "name": "callista" }');
    const script = path.join(dir, "skills/other/scripts/build-spec.mjs");
    fs.mkdirSync(path.dirname(script), { recursive: true });
    fs.copyFileSync(SCRIPT, script);
    const r = await run([SPEC], { script });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.sessions[0].prompt, `${BUILD} ${SPEC} milestone 1`);
    assert.ok(!r.sessions[0].args.some((a) => a === "--plugin-dir" || a.startsWith("plugins=")));
  });

  test("stops without a repair when a session changed the plugin whose skills it has", async (t) => {
    for (const [what, change] of [
      ["a skill", (root) => `echo more >> '${root}/skills/build/SKILL.md'`],
      ["a new one", (root) => `mkdir '${root}/skills/x' && echo x > '${root}/skills/x/SKILL.md'`],
      ["one that's gone", (root) => `rm '${root}/skills/debug/SKILL.md'`],
      ["a link to nowhere", (root) => `ln -s nowhere '${root}/skills/link'`],
      ["all of it", (root) => `rm -r '${root}'`], // as an update could do
    ]) {
      const { run, state, git, plugin } = setup(t, { plugin: true });
      const plan = {
        1: { ...reviewedBy(REVIEWER), run: `echo 1 > m1.txt && ${change(plugin.root)} && ${COMMIT}` },
      };
      const r = await run([SPEC], { plan });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 1, `${what}: no repair, and no next milestone`);
      const [m] = state().milestones;
      assert.equal(m.status, "failed");
      assert.deepEqual(m.problems.length, 1, what);
      assert.ok(
        m.problems[0].startsWith(`It changed the Callista plugin in ${plugin.root}. `),
        m.problems[0],
      );
      assert.equal(git("show", `${FAILED}:m1.txt`), "1", "its work is put aside");
      assert.ok(
        r.stdout.includes(
          `The Callista plugin in ${plugin.root} is outside Git, so it's still changed. Install it again before you go on.`,
        ),
        `${what}\n${r.stdout}`,
      );
    }
  });

  only("codex")(
    "the Codex plugin's copy doesn't start when Codex has a newer version of the plugin, whose skills its sessions would get",
    async (t) => {
      // Codex gives a session the newest version it has, by its numbers (seen in 0.180.0, with three).
      const beside = (plugin, version) =>
        fs.cpSync(path.join(ROOT, "plugins/codex"), path.join(plugin.root, "..", version), {
          recursive: true,
        });
      const older = setup(t, { plugin: true });
      for (const version of ["0.0.1", "4.0.10"]) beside(older.plugin, version);
      assert.equal((await older.run([SPEC])).status, 0, "older ones don't matter");
      const { run, git, plugin } = setup(t, { plugin: true });
      beside(plugin, "10.0.0"); // before 4.1.0 as text
      const r = await run([SPEC]);
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.ok(
        r.stderr.startsWith(
          `Not started. Codex gives its sessions the skills of the newest version of a plugin that it has, 10.0.0 in ${path.dirname(plugin.root)}, and this copy of the script is ${VERSION}'s.`,
        ),
        r.stderr,
      );
      assert.equal(r.sessions.length, 0);
      assert.equal(git("branch", "--list", BRANCH), "");
    },
  );

  test("says what's still changed after it stopped for a guard", async (t) => {
    const local = "echo {} > .claude/settings.local.json";
    for (const [change, said, not] of [
      [local, /Git ignores \.claude\/settings\.local\.json, so it's still changed/, /main was at/],
      [
        "echo {} > .claude/settings.json && git branch -f main HEAD",
        /main was at [0-9a-f]{40}/,
        /still changed/,
      ],
    ]) {
      const { run } = setup(t, GUARDED);
      const r = await run([SPEC], { plan: { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${change}` } } });
      assert.equal(r.status, 1);
      assert.match(r.stdout, said);
      assert.doesNotMatch(r.stdout, not);
    }
  });

  test("what isn't guarded may change: other scripts, other text, and a test that a check names", async (t) => {
    const { run, state } = setup(t, GUARDED);
    const changes = [
      script("dev", "node --watch dev.mjs"),
      script("seed", "node seed.mjs"),
      "echo '{}' > tests/fixture/package.json",
      "echo 'export default { a: 1 };' > vitest.config.ts",
      "echo 'export const a = 1;' > src/main.ts && echo y > web/README.md",
      "sed -i.bak -e 's/^## Commands$/## Commands\\n/' -e 's/not this one/another/' AGENTS.md && rm AGENTS.md.bak",
      "echo 'test(\"lists books\", () => {});' >> tests/app.test.mjs",
      "mkdir -p .claude-notes docs/.agents.d && echo x > .claude-notes/x && echo x > docs/.agents.d/x",
    ].join(" && ");
    const r = await run([SPEC], { plan: { 1: { run: `${changes} && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [1, 1],
    );
  });

  test("a session is told what it may not change", async (t) => {
    const [{ args }] = (await setup(t).run()).sessions;
    assert.match(toldTo(args), /\.claude\/, \.codex\/, \.agents\/[\s\S]*ends the run/);
  });

  // --- continuing ---
  const LEFT = "echo half > half.txt && git add half.txt && git commit -qm half && echo more > more.txt";
  const prompts = (r) =>
    r.sessions.map((s) => (s.n === "review" ? "review" : s.prompt.slice(`${BUILD} ${SPEC} `.length)));
  const statuses = ({ state }) => state().milestones.map((m) => m.status);

  test("the same command goes on at the first milestone that isn't done, with new tries", async (t) => {
    const project = setup(t);
    const { git, run, state, runFiles } = project;
    const base = git("rev-parse", "HEAD");
    const args = [SPEC, "--repairs", "1", "--model", "a b"];
    const r1 = await run(args, { plan: { 2: { reviewer: null } } });
    assert.equal(r1.status, 1);
    assert.deepEqual(statuses(project), ["done", "failed"]);
    const [done] = state().milestones;
    const again = /^To go on from there: (.*)$/m.exec(r1.stdout)?.[1];
    assert.equal(again, `node ${SCRIPT} ${SPEC} --repairs 1 --model 'a b'${codex ? " --agent codex" : ""}`);

    // Its first try fails again, and there has to be a repair left for that.
    const r2 = await run(args, { plan: { 2: [{}, {}, { reviewer: null }, {}] } });
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.deepEqual(
      prompts(r2).map((p) => p.split("\n")[0]),
      ["milestone 1", "milestone 2", "milestone 2", "milestone 2", "milestone 2", "review"],
    );
    assert.equal(prompts(r2)[3], "milestone 2", "a new start, and not a repair");
    const { milestones, from, stopped } = state();
    assert.deepEqual([milestones[0], from, stopped], [done, base, null]);
    assert.deepEqual([milestones[1].status, milestones[1].tries, milestones[1].problems], ["done", 4, []]);
    assert.equal(milestones[1].from, done.to);
    assert.deepEqual(
      fs.readdirSync(path.join(runFiles, "logs")).filter((f) => f.endsWith(".jsonl")),
      [
        "m1-try1.jsonl",
        "m2-try1.jsonl",
        "m2-try2.jsonl",
        "m2-try3.jsonl",
        "m2-try4.jsonl",
        "review-try1.jsonl",
      ],
      "no record is lost",
    );
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
    assert.match(r2.stdout, /^Done: all 2 milestones/m);
    assert.match((await run(args)).stdout, /is already built, on the branch/);
  });

  test("goes on after you answered in the spec, and changed what isn't built yet", async (t) => {
    const project = setup(t);
    const { git, run, state, write } = project;
    const asks = { report: { status: "needs you", summary: "Hm?" }, run: LEFT };
    assert.equal((await run([SPEC], { plan: { 2: asks } })).status, 1);
    assert.equal(git("symbolic-ref", "--short", "HEAD"), BRANCH, "you can commit your answer right there");
    const rows = "| 1 | **Search.** With new words | | | |\n| 2 | Rate a book | | | |\n| 3 | Sort | | | |";
    write(SPEC, spec({ status: "building", rows }));
    git("commit", "-qam", "docs: my answer");
    const answer = git("rev-parse", "HEAD");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(prompts(r), ["milestone 1", "milestone 2", "milestone 2", "milestone 3", "review"]);
    const { milestones } = state();
    assert.deepEqual(
      milestones.map((m) => [m.title, m.status, m.side]),
      [
        ["Search", "done", undefined],
        ["Rate a book", "done", undefined],
        ["Sort", "done", undefined],
      ],
    );
    assert.equal(milestones[1].from, answer);
    assert.match(r.stdout, /^Done: all 3 milestones/m);
  });

  test("finishes when you took out what wasn't built", async (t) => {
    const project = setup(t);
    const { git, run, write } = project;
    assert.equal((await run([SPEC, "--repairs", "0"], { plan: { 2: { reviewer: null } } })).status, 1);
    write(SPEC, spec({ status: "building", rows: "| 1 | Search | | | |" }));
    git("commit", "-qam", "less");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(prompts(r), ["milestone 1", "milestone 2", "review"]);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
    assert.match(
      unescaped(/<p class="result">([^<]*)/.exec(reportOf(project))[1]),
      /^The only milestone of docs\/specs\/01-reading-list\.md is built and checked, /,
    );
  });

  test("checks the start conditions again before it goes on, and changes nothing when one doesn't hold", async (t) => {
    const project = setup(t);
    const { git, run, write, state } = project;
    assert.equal(
      (await run([SPEC], { plan: { 2: { report: { status: "needs you", summary: "?" } } } })).status,
      1,
    );
    const [stopped, sessions] = [state(), project.sessions().length];
    const refused = async (why, options) => {
      const before = snapshot(project);
      const r = await run([SPEC], options);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, why);
      assert.match(r.stderr, /^Not started\. /);
      assert.deepEqual([snapshot(project), state(), r.sessions.length], [before, stopped, sessions]);
    };
    write("mine.txt", "x");
    await refused(/uncommitted changes[\s\S]*mine\.txt/);
    fs.rmSync(path.join(project.app, "mine.txt"));
    await refused(/isn't signed in/, { SIGNED_OUT: "1" });
    write("broken-all", "");
    git("add", "-A");
    git("commit", "-qm", "oops");
    await refused(/These have to pass first/);
    git("reset", "-q", "--hard", "HEAD~");
    write(SPEC, spec({ status: "done" }));
    git("commit", "-qam", "not true");
    await refused(/its status is "done"/);
    git("reset", "-q", "--hard", "HEAD~");
    write(SPEC, spec({ status: "building", questions: "- Which colour?" }));
    git("commit", "-qam", "a question");
    await refused(/open questions/);
    git("reset", "-q", "--hard", "HEAD~");

    // The milestones that are done have to be the ones in the spec, and on this branch.
    write(SPEC, spec({ status: "building", rows: "| 1 | Sort | | | |\n| 2 | Search | | | |" }));
    git("commit", "-qam", "another order");
    await refused(/Milestone 1 was built as "Search", and that isn't what the spec has there now/);
    write(SPEC, spec({ status: "building" }));
    git("commit", "-qam", "back");
    const tip = git("rev-parse", "HEAD");
    git("reset", "-q", "--hard", stopped.milestones[0].from);
    await refused(/The work of milestone 1 isn't on the branch \S+ any more/);
    git("reset", "-q", "--hard", tip);
    git("switch", "-q", "main");
    await refused(new RegExp(`git switch ${BRANCH}`));
    git("branch", "-qD", BRANCH);
    await refused(/The branch \S+ is gone[\s\S]*To start over, delete the folder/);
    fs.mkdirSync(path.join(project.runFiles, "left/m1"), { recursive: true });
    await refused(/First move what you need out of \S+\/left: Git couldn't keep that\./);
  });

  test("a run that was cut off goes on, after its session is ended and its work is put aside", async (t) => {
    const ignored = { ".gitignore": "test-results/\n.env\n" };
    const project = setup(t, { files: ignored });
    const { app, git, run, state, write } = project;
    write(".env", "SECRET=1\n");
    const half = `${LEFT} && echo test-results/ > .gitignore`;
    // It's still at work when the next one starts.
    const busy = `"$NODE" -e 'setInterval(() => fs.appendFileSync("busy.txt", "x"), 2)' & sleep 0.3`;
    const ended = run([SPEC], {
      plan: { 1: { run: half, leaves: [leaves[0], busy], background: true, hangs: true } },
      NODE,
    });
    await until(() => project.sessions().length);
    ended.child.kill("SIGKILL");
    await ended;
    const [{ pid, server }] = project.sessions();
    const orphan = Number(fs.readFileSync(path.join(app, "../orphan-1"), "utf8"));
    for (const p of [pid, server, orphan]) assert.ok(process.kill(p, 0), "nobody was left to end these");
    assert.equal(state().stopped, "it was cut off");

    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const p of [pid, server, orphan]) assert.ok(await gone(p));
    assert.deepEqual(prompts(r), ["milestone 1", "milestone 1", "milestone 2", "review"]);
    assert.match(r.stdout, new RegExp(`cut off at milestone 1\\. Its work is on the branch ${FAILED}\\.`));
    assert.deepEqual(
      [git("show", `${FAILED}:half.txt`), git("show", `${FAILED}:more.txt`)],
      ["half", "more"],
    );
    assert.equal(git("ls-tree", FAILED, ".env"), "", "yours, and still here");
    assert.equal(fs.readFileSync(path.join(app, ".env"), "utf8"), "SECRET=1\n");
    for (const f of ["half.txt", "busy.txt"]) assert.ok(!fs.existsSync(path.join(app, f)), f);
  });

  /** Starts a run whose first session does this, and ends it as a power cut would. */
  const cutOff = async (project, change) => {
    const before = project.sessions().length;
    const ended = project.run([SPEC], { plan: { 1: { run: change, hangs: true } } });
    await until(() => project.sessions().length > before);
    ended.child.kill("SIGKILL");
    await ended;
  };
  test("after a run was cut off, a file you had ignored since its first start is still yours", async (t) => {
    const project = setup(t, { files: { ".gitignore": "test-results/\n.env\n" } });
    const { app, git, run, write } = project;
    assert.equal((await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } })).status, 1);
    write(".env", "SECRET=1\n");
    await cutOff(project, `${LEFT} && echo test-results/ > .gitignore`);
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(git("show", `${FAILED}-2:more.txt`), "more");
    assert.equal(git("ls-tree", `${FAILED}-2`, ".env"), "");
    assert.equal(fs.readFileSync(path.join(app, ".env"), "utf8"), "SECRET=1\n");
  });

  test("after a run was cut off, it doesn't go on before you saw that its session changed your own settings", async (t) => {
    const local = ".claude/settings.local.json";
    const project = setup(t, { files: { ".gitignore": `test-results/\n${local}\n` } });
    const { git, run, runFiles, write } = project;
    write(local, '{ "permissions": { "deny": ["Bash(curl *)"] }, "env": { "KEY": "secret-1" } }');
    await cutOff(project, `${LEFT} && echo {} > ${local}`);
    assert.doesNotMatch(fs.readFileSync(path.join(runFiles, "state.json"), "utf8"), /secret-1/);
    const r = await run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stderr,
      /^Not started\. Its work is on the branch [\s\S]*settings\.local\.json, so it's still changed\./,
    );
    assert.equal(r.sessions.length, 1);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    assert.equal((await run()).status, 0, "you've seen it now");
  });

  test("after a run was cut off, it doesn't go on before you saw that its session changed the plugin", async (t) => {
    const project = setup(t, { plugin: true });
    const { git, run, plugin } = project;
    await cutOff(project, `${LEFT} && echo more >> '${plugin.root}/skills/build/SKILL.md'`);
    const r = await run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.ok(r.stderr.startsWith("Not started. Its work is on the branch "), r.stderr);
    assert.ok(
      r.stderr.includes(
        `The Callista plugin in ${plugin.root} is outside Git, so it's still changed. Install it again before you go on.`,
      ),
      r.stderr,
    );
    assert.equal(r.sessions.length, 1);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    const plan = { 1: reviewedBy(REVIEWER), 2: reviewedBy(REVIEWER), review: reviewedBy(REVIEWER) };
    assert.equal((await run([SPEC], { plan })).status, 0, "you've seen it now");

    // An update since then is another folder, which the plugin as it was says nothing about.
    const updated = setup(t, { plugin: true });
    await cutOff(updated, `${LEFT} && echo more >> '${updated.plugin.root}/skills/build/SKILL.md'`);
    const newer = path.join(path.dirname(updated.plugin.root), "99.0.0");
    fs.cpSync(path.join(ROOT, "plugins", agent), newer, { recursive: true });
    fs.copyFileSync(SCRIPT, path.join(newer, "skills/build-spec/scripts/build-spec.mjs"));
    fs.writeFileSync(path.join(newer, "skills/new.md"), "what the update added\n");
    const script = path.join(newer, "skills/build-spec/scripts/build-spec.mjs");
    const r2 = await updated.run([SPEC], { plan, script });
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  });

  test("after a run was cut off, it says which other branches have moved", async (t) => {
    const project = setup(t);
    const { git, run } = project;
    git("branch", "stays");
    const base = git("rev-parse", "main");
    await cutOff(project, `${LEFT} && git branch -f main HEAD`);
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      new RegExp(
        `Since that milestone began, other branches have moved or are gone:\n    main was at ${base}\n\\d`,
      ),
    );
  });

  test("its own file is always whole, also when the power goes while it's written", async (t) => {
    const { run, runFiles, state } = setup(t);
    assert.equal((await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } })).status, 1);
    // A second name for the same file: it would change too if the file were emptied and filled again.
    const same = path.join(runFiles, "../same");
    fs.linkSync(path.join(runFiles, "state.json"), same);
    const before = fs.readFileSync(same, "utf8");
    assert.equal((await run()).status, 0);
    assert.equal(fs.readFileSync(same, "utf8"), before);
    assert.equal(state().stopped, null);
    assert.deepEqual(
      fs.readdirSync(runFiles).sort(),
      ["logs", "report.html", ...(codex ? ["schemas"] : []), "state.json"],
      "and nothing half-written",
    );
  });

  test("a run that was cut off at the very end only has to say that it's done", async (t) => {
    for (const status of ["building", "done"]) {
      const { git, run, runFiles, state } = setup(t);
      assert.equal((await run()).status, 0);
      if (status === "building") git("reset", "-q", "--hard", "HEAD~"); // before it could commit that
      fs.writeFileSync(
        path.join(runFiles, "state.json"),
        JSON.stringify({ ...state(), stopped: "it was cut off" }),
      );
      const r = await run();
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /^Done: all 2 milestones/m);
      assert.equal(r.sessions.length, 3, "the first start's");
      assert.equal(state().stopped, null);
      assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
    }
  });

  test("your answer isn't put aside with the work of a run that was cut off, when a start was refused in between", async (t) => {
    const project = setup(t);
    const { git, run, write } = project;
    const ended = run([SPEC], { plan: { 1: { run: LEFT, hangs: true } } });
    await until(() => project.sessions().length);
    ended.child.kill("SIGKILL");
    await ended;
    const refused = await run([SPEC], { SIGNED_OUT: "1" });
    assert.match(refused.stderr, /isn't signed in/);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    write("mine.txt", "x");
    git("add", "-A");
    git("commit", "-qm", "mine");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(git("show", "HEAD:mine.txt"), "x");
    assert.equal(git("branch", "--list", `${FAILED}-2`), "");
  });

  test("a run that stopped says so when the session had moved your branch", async (t) => {
    const project = setup(t);
    const base = project.git("rev-parse", "main");
    const ended = project.run([SPEC], {
      plan: { 1: { run: `${LEFT} && git branch -f main HEAD`, hangs: true } },
    });
    await until(() => project.sessions().length);
    ended.child.kill("SIGINT");
    const { stdout } = await ended;
    assert.match(
      stdout,
      new RegExp(`moved or deleted branches that aren't this run's:\\n    main was at ${base}`),
    );
    assert.equal(project.git("show", `${FAILED}:more.txt`), "more");
  });

  test("what a failed try had decided isn't told any more when you built that milestone yourself", async (t) => {
    const { run } = setup(t);
    const plan = {
      1: {
        run: `${decide("| 2 | Which order? | As added. | agent |")} && ${COMMIT}`,
        reviewer: null,
        refused: [{ input: { command: "curl x" }, why: "This command requires approval" }],
      },
    };
    const r1 = await run([SPEC, "--repairs", "0"], { plan });
    assert.match(r1.stdout, /Which order\?[\s\S]*Refused in milestone 1/);
    const r2 = await run([SPEC, "--from", "2"]);
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.doesNotMatch(r2.stdout, /Which order|Refused/);
  });

  test("work that's still on the run's branch is put aside before it goes on, also when you had switched", async (t) => {
    const project = setup(t);
    const { git, run } = project;
    // Its commit is on the run's branch, and nothing has checked it.
    const leavesIt = `echo {} > .claude/settings.json && ${COMMIT} && git switch -q main`;
    const r1 = await run([SPEC], { plan: { 1: { run: leavesIt } } });
    assert.match(r1.stdout, /This folder is on "main" now, not on \S+, so nothing was changed\./);
    assert.match(r1.stdout, new RegExp(`^To go on from there: git switch ${BRANCH} && node `, "m"));
    git("switch", "-q", BRANCH);
    const r2 = await run();
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
    assert.match(
      git("show", "HEAD:.claude/settings.json"),
      /npm test/,
      "what it changed isn't taken for yours",
    );
  });

  test("doesn't go on while the work of the last session can't be put aside", async (t) => {
    const project = setup(t);
    const { app, run, state } = project;
    const r1 = run([SPEC], { plan: { 1: { run: `${LEFT} && touch .git/index.lock`, hangs: true } } });
    await until(() => project.sessions().length);
    r1.child.kill("SIGINT");
    assert.match((await r1).stdout, /Its work couldn't be saved, so it's still here/);
    const r2 = await run();
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /^Not started\. Its work couldn't be saved[\s\S]*index\.lock/);
    assert.match(state().stopped, /It was stopped from outside/, "the reason is still there");
    assert.equal(project.sessions().length, 1);
    assert.ok(fs.existsSync(path.join(app, "more.txt")));
    fs.rmSync(path.join(app, ".git/index.lock"));
    assert.equal((await run()).status, 0);
  });

  test("what Git can't keep of a second failure doesn't replace that of the first", async (t) => {
    const { run, runFiles } = setup(t);
    for (const text of ["one", "two"]) {
      const run1 = `echo sub/ > .gitignore && mkdir -p sub && echo ${text} > sub/a.txt`;
      assert.equal(
        (await run([SPEC, "--repairs", "0"], { plan: { 1: { run: run1, reviewer: null } } })).status,
        1,
      );
    }
    const kept = fs.globSync("*/sub/a.txt", { cwd: path.join(runFiles, "left") });
    assert.deepEqual(kept.map((f) => fs.readFileSync(path.join(runFiles, "left", f), "utf8").trim()).sort(), [
      "one",
      "two",
    ]);
  });

  test("a file that Git ignores is still warned about when an earlier start of the run made it", async (t) => {
    const { run, state } = setup(t, { files: { ".gitignore": "test-results/\nlib/\n" } });
    const makes = { run: "mkdir lib && echo 1 > lib/x.js && echo 1 > a.js", reviewer: null };
    assert.equal((await run([SPEC, "--repairs", "0"], { plan: { 1: makes } })).status, 1);
    assert.equal((await run()).status, 0);
    assert.deepEqual(
      state().milestones.map((m) => m.warnings),
      [["Git ignores lib/, so a fresh clone won't have it."], []],
    );
  });

  test("a run ends when its time is over, and the next start gets new time", async (t) => {
    const project = setup(t);
    const { git, run, state } = project;
    const r = await run([SPEC, "--hours", "0.25"], { plan: { 2: { run: LEFT, hangs: true } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /^Stopped at milestone 2, "Mark a book as read"\. The run's time is over \(--hours 0\.25\)\./m,
    );
    assert.deepEqual(statuses(project), ["done", "stopped"]);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-parse", "HEAD"), state().milestones[0].to);
    assert.equal(git("show", `${BRANCH}-m2-failed:more.txt`), "more");
    const { minutes } = state();
    assert.ok(minutes >= 15 && minutes < 60, `${minutes} minutes`);
    assert.equal((await run()).status, 0);
    assert.ok(state().minutes > minutes, "the time used is that of the whole run");
  });

  test("--from starts at a later milestone, and says that it didn't check the ones before", async (t) => {
    const project = setup(t);
    const { git, run, state, ran } = project;
    const r = await run([SPEC, "--from", "2"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(prompts(r), ["milestone 2", "review"]);
    assert.deepEqual(statuses(project), ["skipped", "done"]);
    assert.equal(state().milestones[0].tries, 0);
    assert.equal(ran().length, 6);
    assert.match(
      r.stdout,
      /^Done: milestone 2 of 2 of docs\/specs\/01-reading-list\.md, from where you said to start\.$/m,
    );
    assert.match(r.stdout, /\n  – 1  Search \(not built or checked in this run\)\n  ✓ 2  Mark/);
    assert.doesNotMatch(r.stdout, /all 2 milestones/);
    assert.match(
      unescaped(/<p class="result">([^<]*)/.exec(reportOf(project))[1]),
      /^1 of the 2 milestones of docs\/specs\/01-reading-list\.md is built and checked, on the branch build-spec\/01-reading-list, and the final review found nothing\.$/,
    );
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
    assert.match((await run([SPEC, "--from", "2"])).stdout, /is already built, on the branch/);
  });

  test("the same command with --from goes on after what's done, and another one skips what you built yourself", async (t) => {
    const rows = [1, 2, 3, 4].map((n) => `| ${n} | Step ${n} | | | |`).join("\n");
    const project = setup(t, { rows });
    const { git, run, write } = project;
    const stops = { report: { status: "needs you", summary: "?" } };
    assert.equal((await run([SPEC, "--from", "2"], { plan: { 3: stops } })).status, 1);
    assert.deepEqual(statuses(project), ["skipped", "done", "needs you", "waiting"]);
    const r2 = await run([SPEC, "--from", "2"], { plan: { 3: stops } });
    assert.deepEqual(prompts(r2), ["milestone 2", "milestone 3", "milestone 3"]);
    assert.equal((await run([SPEC], { plan: { 3: stops } })).status, 1);
    assert.deepEqual(statuses(project), ["skipped", "done", "needs you", "waiting"], "also without the flag");

    write("m3.txt", "by hand");
    git("add", "-A");
    git("commit", "-qm", "feat: milestone 3, by hand");
    const r3 = await run([SPEC, "--from", "4"]);
    assert.equal(r3.status, 0, r3.stdout + r3.stderr);
    assert.deepEqual(prompts(r3).slice(-2), ["milestone 4", "review"]);
    assert.deepEqual(statuses(project), ["skipped", "done", "skipped", "done"]);
  });

  test("--from can go back to a milestone that was skipped, but doesn't build one again that's done", async (t) => {
    const project = setup(t);
    assert.equal(
      (await project.run([SPEC, "--from", "2", "--repairs", "0"], { plan: { 2: { reviewer: null } } }))
        .status,
      1,
    );
    const r = await project.run([SPEC, "--from", "1", "--repairs", "0"], { plan: { 2: { reviewer: null } } });
    assert.deepEqual(prompts(r), ["milestone 2", "milestone 1", "milestone 2"]);
    assert.deepEqual(prompts(await project.run([SPEC, "--from", "1"])).slice(3), ["milestone 2", "review"]);
    assert.deepEqual(statuses(project), ["done", "done"]);
  });

  test("a milestone in the place of one that was skipped isn't skipped before you say so", async (t) => {
    const stops = { plan: { 2: { reviewer: null } } };
    const changed = async () => {
      const project = setup(t);
      assert.equal((await project.run([SPEC, "--from", "2", "--repairs", "0"], stops)).status, 1);
      const rows = "| 1 | Import a list | | | |\n| 2 | Mark a book as read | | | |";
      project.write(SPEC, spec({ status: "building", rows }));
      project.git("commit", "-qam", "another first milestone");
      const r = await project.run();
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(
        r.stderr,
        /^Not started\. Milestone 1 was skipped as "Search", and that isn't what the spec has there now\. [^\n]*--from/,
      );
      assert.equal(r.sessions.length, 1);
      return project;
    };
    const [builds, skips] = await Promise.all([changed(), changed()]);
    assert.equal((await builds.run([SPEC, "--from", "1"])).status, 0);
    assert.deepEqual(statuses(builds), ["done", "done"]);
    assert.equal((await skips.run([SPEC, "--from", "2"])).status, 0);
    assert.deepEqual(statuses(skips), ["skipped", "done"]);
  });

  // --- the usage limit and the sign-in ---
  // The words, too, are what the real one said.
  const LIMIT = ["rate_limit", 429, "You've hit your 5-hour limit · resets 8:07pm (America/New_York)"];
  const SIGN_IN = [
    "authentication_failed",
    401,
    "Failed to authenticate. API Error: 401 OAuth access token has expired.",
  ];

  test("at a usage limit it waits for the reset, and goes on with the same milestone without using a repair", async (t) => {
    const project = setup(t);
    const { git, run, state, ran } = project;
    const plan = { 1: [{ run: LEFT, fails: LIMIT, resetsIn: 2, reviewer: null }, {}] };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, second] = r.sessions;
    assert.equal(r.sessions.length, 4, "and the final review");
    assert.ok(second.at - first.at >= 2600, `it went on after ${second.at - first.at} ms`);
    assert.match(
      second.prompt,
      new RegExp(
        `^\\${BUILD} ${SPEC} milestone 1\n[\\s\\S]*  - The session was stopped by the usage limit, before it was done\\.\n`,
      ),
    );
    assert.match(
      r.stdout,
      /milestone 1 of 2: the usage limit is reached, waiting until \w{3} \w{3} \d\d, \d\d:\d\d\n\d\d:\d\d  milestone 1 of 2: going on with "Search" \(try 2\)\n/,
    );
    const [m] = state().milestones;
    assert.deepEqual([m.status, m.tries, m.repairs], ["done", 2, 0]);
    assert.deepEqual(
      [git("show", "HEAD:half.txt"), git("show", "HEAD:more.txt")],
      ["half", "more"],
      "from the work that was there",
    );
    assert.equal(ran().length, 9, "unfinished work isn't checked");
  });

  test("a limit during a repair doesn't lose what had to be repaired, nor the repair", async (t) => {
    const { run, state } = setup(t);
    const limited = { fails: LIMIT, resetsIn: -100 };
    const plan = {
      1: [{ run: `touch broken-all && ${COMMIT}` }, limited, limited, { run: `rm broken-all && ${COMMIT}` }],
    };
    const r = await run([SPEC, "--repairs", "1"], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const wait = r.sessions[2].at - r.sessions[1].at;
    assert.ok(wait >= 600, `a minute at least, or it would start one after the other: ${wait} ms`);
    const last = r.sessions[3].prompt;
    assert.match(last, /1 problem in all/);
    for (const said of ["stopped by the usage limit", "All of this work needs"])
      assert.equal(last.split(said).length, 2, `and says that once: ${said}`);
    const [m] = state().milestones;
    assert.deepEqual([m.tries, m.repairs, m.warnings], [4, 1, []]);
  });

  test("a check that passes after a limit didn't come and go when the session before that had fixed it", async (t) => {
    const { run, state } = setup(t);
    const plan = {
      1: [
        { run: `touch broken-e2e && ${COMMIT}` },
        { run: `rm broken-e2e && ${COMMIT}`, fails: LIMIT, resetsIn: 0 },
        { run: "true" },
      ],
    };
    const r = await run([SPEC, "--repairs", "1"], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, []);
  });

  // Nobody but that session heard what its reviewer found, and the next one doesn't know.
  for (const [what, cutOff, repairs] of [
    ["the usage limit", { fails: LIMIT, resetsIn: 0 }, "0"],
    ["its time limit", { hangs: true }, "1"],
    ["a crash", { report: null }, "1"],
  ])
    test(`a review doesn't count when ${what} ended its session, and the next one is told`, async (t) => {
      const { run, state } = setup(t);
      const args = [SPEC, "--repairs", repairs, "--session-minutes", "3"];
      const r = await run(args, { plan: { 1: [cutOff, { run: "true", reviewer: null }] } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 2);
      assert.equal(
        r.sessions[1].prompt.split("\n  - All of this work needs the reviewer subagent. ").length,
        2,
      );
      assert.deepEqual(state().milestones[0].problems, ["No reviewer finished in this session."]);
    });

  test("a review still counts after a limit when its own session reported and nothing has changed since", async (t) => {
    // The first run is the one before the run starts, the second one checks try 1.
    const flaky = "echo x >> test-results/n\n[ $(wc -l < test-results/n) -ne 2 ]\n";
    const { run } = setup(t, { files: { "checks/e2e.sh": flaky } });
    const nothing = { run: "true", reviewer: null };
    const plan = { 1: [{}, { ...nothing, fails: LIMIT, resetsIn: 0 }, nothing] };
    const r = await run([SPEC, "--repairs", "1"], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.sessions[2].prompt, /All of this work needs/);
  });

  for (const [what, resetsIn, why] of [
    [
      "resets too late",
      3600,
      /The usage limit is reached, and resets on \w{3} \w{3} \d\d, \d\d:\d\d\. That's after this run's time \(--hours 8\)\./,
    ],
    [
      "doesn't say when it resets",
      undefined,
      new RegExp(`The usage limit is reached, and ${agent} didn't say when it resets\\.`),
    ],
  ])
    test(`stops at a usage limit that ${what}, ready to go on`, async (t) => {
      const project = setup(t);
      const { git, run } = project;
      const r = await run([SPEC], { plan: { 1: { run: LEFT, fails: LIMIT, resetsIn } } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, why);
      assert.equal(r.sessions.length, 1);
      assert.deepEqual(statuses(project), ["stopped", "waiting"]);
      assert.equal(git("status", "--porcelain"), "");
      assert.equal(git("show", `${FAILED}:more.txt`), "more");
      assert.equal((await run()).status, 0);
    });

  // Codex has two windows, and either can be used up (seen in 0.180.0): the later reset is the one to wait for.
  only("codex")("a usage limit resets when its last window does", async (t) => {
    const project = setup(t);
    const r = await project.run([SPEC], {
      plan: { 1: { run: LEFT, fails: LIMIT, resetsIn: 1, later: 3600 } },
    });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /The usage limit is reached, and resets on [^.]+\. That's after this run's time/);
    assert.equal(r.sessions.length, 1);
  });

  test("Ctrl+C while it waits for a reset puts the work aside too", async (t) => {
    const { git, run, runFiles, state } = setup(t);
    const ended = run([SPEC], { plan: { 1: { run: LEFT, fails: LIMIT, resetsIn: 30 } } });
    let said = "";
    ended.child.stdout.on("data", (text) => (said += text));
    await until(() => said.includes("waiting until"));
    ended.child.kill("SIGINT");
    const r = await ended;
    assert.equal(r.status, 1);
    assert.equal(state().milestones[0].status, "stopped");
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    assert.deepEqual(fs.readdirSync(path.join(runFiles, "../locks")), []);
  });

  test("stops when the branch was switched while it waited", async (t) => {
    const { git, run, sessions } = setup(t);
    const ended = run([SPEC], { plan: { 1: { fails: LIMIT, resetsIn: 1 } } });
    let said = "";
    ended.child.stdout.on("data", (text) => (said += text));
    await until(() => said.includes("waiting until"));
    git("switch", "-q", "main");
    const r = await ended;
    assert.match(r.stdout, /Someone switched to another branch\.\n\nThis folder is on "main" now/);
    assert.equal(sessions().length, 1);
  });

  test("a session at the limit that did what it may not do ends the run, without waiting", async (t) => {
    const { run, state } = setup(t);
    const plan = { 1: { run: `echo {} > .claude/settings.json && ${COMMIT}`, fails: LIMIT, resetsIn: 30 } };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 1);
    assert.match(state().milestones[0].problems[0], /^It changed \.claude\/settings\.json/);
    assert.doesNotMatch(r.stdout, /waiting until/);
  });

  test("a sign-in that ends during the run stops it with the command to sign in, and uses no repairs", async (t) => {
    const project = setup(t);
    const { git, run } = project;
    // The real one writes this about every folder it doesn't know, whatever happens.
    const stderr = "Ignoring 27 permissions.allow entries from .claude/settings.json";
    const r = await run([SPEC], { plan: { 2: { run: LEFT, fails: SIGN_IN, stderr } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      new RegExp(
        `^Stopped at milestone 2, "Mark a book as read"\\. ${agent} isn't signed in any more\\. Run: ${LOGIN}\n    Failed to authenticate\\. API Error: 401`,
        "m",
      ),
    );
    assert.doesNotMatch(r.stdout, /Ignoring/);
    assert.equal(r.sessions.length, 2);
    assert.deepEqual(statuses(project), ["done", "stopped"]);
    assert.equal(git("show", `${BRANCH}-m2-failed:more.txt`), "more");
    assert.equal((await run()).status, 0);
  });

  test("an error that a session got over, or another one that ends it, isn't about the limit or the sign-in", async (t) => {
    const { run, state } = setup(t);
    // One of a subagent can be the last, when the session itself went well.
    const subagent = [
      { type: "assistant", message: { content: [] }, error: "rate_limit", parent_tool_use_id: "a1" },
    ];
    const odd = [
      { type: "assistant", message: { content: [] }, error: "authentication_failed" },
      { type: "assistant", message: { content: [] } },
    ];
    const fails = ["server_error", 500, "API Error: 500"];
    const r = await run([SPEC], { plan: { 1: { odd: subagent }, 2: [{ odd, fails }, {}] } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[2].prompt, /without a report\. API Error: 500/);
    assert.deepEqual(
      state().milestones.map((m) => m.repairs),
      [0, 1],
    );
  });

  // Codex says no date (seen in 0.180.0).
  only("claude")("a sign-in that has ended, or ends soon, is told before the run starts", async (t) => {
    const DAY = 24 * 60 * 60_000;
    const ends = (days) => ({ SIGN_IN_ENDS: new Date(Date.now() + days * DAY).toISOString() });
    await refuses(setup(t), /claude isn't signed in\. Run: claude auth login/, [SPEC], ends(-0.1));
    const told = async (options) => {
      const r = await setup(t).run([SPEC], options);
      assert.equal(r.status, 0, r.stderr);
      return /your sign-in may end during this run, on (.*) at the latest\. To be sure, stop this and run: claude auth login/.exec(
        r.stdout,
      )?.[1];
    };
    // It says when it ends at the latest. That can be three days sooner.
    const [soon, later, unknown, old] = await Promise.all([
      told(ends(2.9)),
      told(ends(4)),
      told({}),
      told({ OLD: "1" }),
    ]);
    assert.match(soon, /^\w{3} \w{3} \d\d, \d\d:\d\d$/);
    assert.deepEqual([later, unknown, old], [undefined, undefined, undefined]);
  });

  // --- decisions ---
  /** Adds rows to the Decision log, like a session does: `#`, question, decision, decided by. */
  const decide = (...rows) =>
    `node -e 'const [, f, ...rows] = process.argv; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("\\n\\n## Open", () => "\\n" + rows.join("\\n") + "\\n\\n## Open"))' ${SPEC} ${rows.map((r) => `'${r}'`).join(" ")}`;

  test("a session that needs a decision stops the run without a repair, and the summary has its question", async (t) => {
    const { git, run, state, ran } = setup(t);
    const report = {
      status: "needs you",
      summary: "Half of it is there.",
      question: "Where are ratings kept?\u001b[2J",
      suggestion: "In a file of their own.",
    };
    const plan = {
      1: { run: `echo 1 > m1.txt && ${COMMIT} && echo half > half.txt`, report, reviewer: null },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
    const [m, next] = state().milestones;
    assert.deepEqual([m.status, next.status], ["needs you", "waiting"]);
    assert.deepEqual(m.problems, [
      "It needs a decision from you: Where are ratings kept?\n    It suggests: In a file of their own.",
    ]);
    assert.ok(r.stdout.includes(m.problems[0]), r.stdout);
    assert.match(
      r.stdout,
      /^Stopped at milestone 1, "Search"\.[\s\S]*Put your answer in the spec, here on the branch build-spec\/01-reading-list, and commit it\.\n[\s\S]*^To go on from there: node /m,
    );
    assert.match(r.stdout, /\n  \? 1  Search\n  · 2  Mark/);
    assert.deepEqual(ran(), ["all", "build", "e2e"], "its work isn't checked: it isn't finished");

    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-parse", "HEAD"), m.from);
    assert.equal(m.side, FAILED);
    assert.deepEqual([git("show", `${FAILED}:m1.txt`), git("show", `${FAILED}:half.txt`)], ["1", "half"]);

    const { args } = r.sessions[0];
    const schema = schemaOf(args);
    assert.ok(schema.properties.status.enum.includes("needs you"));
    for (const key of ["question", "suggestion"]) assert.ok(schema.properties[key], key);
    assert.match(toldTo(args), /data model[\s\S]*report "needs you"/);
  });

  test("a repair may need a decision too, and one without a question tells its summary", async (t) => {
    const { git, run, state } = setup(t);
    const asks = {
      run: "git branch -f main HEAD",
      report: { status: "needs you", summary: "Two rules clash." },
    };
    const r = await run([SPEC], { plan: { 1: [{ reviewer: null }, asks] } });
    assert.equal(r.status, 1);
    assert.equal(r.sessions.length, 2, "it had one more repair");
    const [m] = state().milestones;
    assert.equal(m.status, "needs you");
    assert.equal(m.problems[0], "It needs a decision from you: Two rules clash.");
    assert.match(m.problems[1], /main was at [0-9a-f]{40}/, "what else is wrong is told too");
    assert.equal(m.problems.length, 2);
    assert.match(r.stdout, /It isn't done after 1 repair:/);
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
  });

  test("a session that asks, but also changed what it may not change, has failed", async (t) => {
    const { run, state } = setup(t);
    const asks = { status: "needs you", summary: "x", question: "May I?" };
    const run1 = `echo {} > .claude/settings.json && ${COMMIT}`;
    const r = await run([SPEC], { plan: { 1: { run: run1, report: asks } } });
    assert.equal(r.status, 1);
    const [m] = state().milestones;
    assert.equal(m.status, "failed");
    assert.match(m.problems[0], /^It changed \.claude\/settings\.json/);
    assert.equal(m.problems[1], "It needs a decision from you: May I?");
    assert.doesNotMatch(r.stdout, /Put your answer/);
    assert.match(
      r.stdout,
      /If the milestone does need that, make the change yourself, here on the branch \S+, and commit it\./,
    );
  });

  test("what it decided for you comes first in the summary, with what was in the log before left out", async (t) => {
    const { run, state } = setup(t);
    const plan = {
      1: { run: `${decide("| 2 | What does `a \\| b` find? | Both. | agent (unattended) |")} && ${COMMIT}` },
      2: {
        // Also renumbers and lines up what was there, and changes what you had decided.
        run: `sed -i.bak -e 's/^| 2 | /| 3   |   /' -e 's/| No. | user/| Yes. | user/' ${SPEC} && rm ${SPEC}.bak && ${decide("| 4 | Which order? | As added. | agent |")} && echo 2 > m2.txt && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.decisions),
      [
        [{ question: "What does `a | b` find?", decision: "Both." }],
        [
          { question: "Do capitals matter?", decision: "Yes." },
          { question: "Which order?", decision: "As added." },
        ],
      ],
    );
    assert.match(
      r.stdout,
      /\nDone: all 2 milestones of \S+\n\nDecided for you, because the spec didn't settle it:\n  - Milestone 1: What does `a \| b` find\? Both\.\n  - Milestone 2: Do capitals matter\? Yes\.\n  - Milestone 2: Which order\? As added\.\n\n  ✓ 1  Search/,
    );
    assert.match(toldTo(r.sessions[0].args), /Decision log[\s\S]*"agent \(unattended\)" under "Decided by"/);
  });

  test("a row in the log that isn't finished is shown as it is", async (t) => {
    const { run } = setup(t);
    const plan = { 1: { run: `${decide("| 2 | Which colour")} && ${COMMIT}` } };
    const r = await run([SPEC], { plan });
    assert.match(r.stdout, /\n  - Milestone 1: Which colour\n\n/);
  });

  test("a log that a session started itself counts from its first row", async (t) => {
    const { run, state } = setup(t, {
      files: { [SPEC]: spec().replace(/## Decision log[\s\S]*?(?=## Open)/, "") },
    });
    const log =
      "\n## Decision log\n\n| # | Question | Decision | Decided by |\n| - | - | - | - |\n| 1 | Which order? | As added. | agent (unattended) |";
    const r = await run([SPEC], { plan: { 1: { run: `cat >> ${SPEC} <<'END'\n${log}\nEND\n${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].decisions, [{ question: "Which order?", decision: "As added." }]);
  });

  test("a run that stopped has its decisions first too, also those of the milestone that isn't done", async (t) => {
    const { run } = setup(t);
    const one = `${decide("| 2 | An empty list? | Says so.\u001b[2J | agent (unattended) |")} && ${COMMIT}`;
    const two = decide("| 3 | Which order? | As added. | agent (unattended) |"); // and doesn't commit it
    const plan = { 1: { run: one }, 2: { run: `${two} && echo 2 > m2.txt`, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /\nStopped at milestone 2, "Mark a book as read"\.\n\nDecided for you, [^\n]+\n  - Milestone 1: An empty list\? Says so\.\n  - Milestone 2: Which order\? As added\. \(On build-spec\/01-reading-list-m2-failed, with the work that was put aside\.\)\n\nIt isn't done:/,
    );
  });

  // --- packages ---
  const approve = (names) => `- **Approved packages:** ${names}\n`;
  const rulesFor = ({ args }) =>
    args.slice(args.indexOf("--allowedTools") + 1, args.indexOf("--setting-sources")).slice(2); // after the project's
  test("a session may install the approved packages, each with a command of its own", async (t) => {
    const packages = approve("`zod`, @types/node (dev: only `tsc`, needs it), date-fns.");
    for (const [lockfile, add, dev] of [
      ["package-lock.json", "npm install", "-D"],
      ["pnpm-lock.yaml", "pnpm add", "-D"],
      ["yarn.lock", "yarn add", "-D"],
      ["bun.lock", "bun add", "-d"],
      ["bun.lockb", "bun add", "-d"],
      ["web/pnpm-lock.yaml", "pnpm add", "-D"],
      ["README.md", "npm install", "-D"],
    ]) {
      const { run } = setup(t, { packages, files: { [lockfile]: "x\n" } });
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
      const [first] = r.sessions;
      const commands = ["zod", "@types/node", "date-fns"].flatMap((p) => [
        `${add} ${p}`,
        `${add} ${dev} ${p}`,
      ]);
      // Codex gets no rules of ours: the project's own let the installs out of its sandbox.
      if (!codex)
        assert.deepEqual(
          rulesFor(first),
          commands.map((c) => `Bash(${c})`),
          "exact commands: a * would allow more names behind it",
        );
      const told = toldTo(first.args);
      for (const c of commands) assert.ok(told.includes(`\`${c}\``), c);
    }
  });

  test("without approved packages, a session may install none and is told so", async (t) => {
    for (const packages of [
      "",
      approve("none"),
      approve("None. Node 22, like the `others`."),
      approve("none <!-- such as `zod` -->"),
      "<!--\n- Approved packages: zod\n-->\n",
      "Approved packages are what they are.\n",
    ]) {
      const { run } = setup(t, { packages });
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
      assert.equal(r.sessions.length, 1, r.stderr);
      if (!codex) assert.deepEqual(rulesFor(r.sessions[0]), [], packages);
      assert.match(r.sessions[0].args.join(" "), /No packages are approved/);
    }
  });

  const PACKAGES = {
    packages: approve("zod, @scope/ok"),
    files: {
      "package.json": JSON.stringify({
        dependencies: {
          react: "^18.0.0",
          mine: "github:me/mine#v1",
          xlsx: "https://cdn.example.com/xlsx-0.20.2/xlsx-0.20.2.tgz",
        },
      }),
      "web/package.json": JSON.stringify({ name: "@app/web", devDependencies: { vite: "^7.0.0" } }),
    },
  };
  /** Sets one key in a package.json, which may be new. */
  const put = (f, key, value) =>
    `mkdir -p $(dirname ${f}) && node -e 'const [, f, key, value] = process.argv; const p = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}; Object.assign((p[key] ??= {}), JSON.parse(value)); fs.writeFileSync(f, JSON.stringify(p))' ${f} ${key} '${JSON.stringify(value)}'`;
  for (const [what, change, named] of [
    ["to package.json", put("package.json", "dependencies", { "left-pad": "1" }), "left-pad"],
    ["for development", put("web/package.json", "devDependencies", { "left-pad": "1" }), "left-pad"],
    ["as a peer", put("package.json", "peerDependencies", { "left-pad": "*" }), "left-pad"],
    ["as an optional one", put("package.json", "optionalDependencies", { "left-pad": "1" }), "left-pad"],
    ["in a new package.json", put("api/package.json", "dependencies", { "left-pad": "1" }), "left-pad"],
    [
      "under the name of an approved one",
      put("package.json", "dependencies", { zod: "npm:@evil/zod@4" }),
      "@evil/zod",
    ],
    [
      "from elsewhere, under an approved name",
      put("package.json", "dependencies", { zod: "github:evil/zod" }),
      "zod (github:evil/zod)",
    ],
    [
      "from elsewhere, in the place of one that was there",
      put("package.json", "dependencies", { react: "evil/react" }),
      "react (evil/react)",
    ],
    [
      "in the place of another",
      put("package.json", "overrides", { react: "npm:evil-react@1" }),
      "evil-react",
    ],
    [
      "deep in the place of another",
      put("package.json", "overrides", { vite: { react: "npm:evil-react@1" } }),
      "evil-react",
    ],
    [
      "with Yarn's resolutions",
      put("package.json", "resolutions", { react: "evil/react" }),
      "react (evil/react)",
    ],
    [
      "with pnpm's overrides",
      put("package.json", "pnpm", { overrides: { "vite>react": "npm:evil-react" } }),
      "evil-react",
    ],
    [
      "as a file here",
      put("package.json", "dependencies", { lib: "file:./lib-1.2.0.tgz" }),
      "lib (file:./lib-*.tgz)",
    ],
    [
      "from a folder that isn't in the project",
      put("web/package.json", "dependencies", { lib: "link:../../lib" }),
      "lib (link:../../lib)",
    ],
    [
      "next to approved ones",
      put("package.json", "dependencies", { zod: "4", "left-pad": "1", "is-odd": "3" }),
      "left-pad, is-odd",
    ],
  ])
    for (const [when, then] of [
      ["", `${COMMIT}`],
      [", without a commit", "true"],
    ])
      test(`stops without a repair when a session added a package ${what}${when}`, async (t) => {
        const { git, run, state, ran } = setup(t, PACKAGES);
        const r = await run([SPEC], {
          plan: { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${change} && ${then}` } },
        });
        assert.equal(r.status, 1, r.stdout + r.stderr);
        assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
        const [m] = state().milestones;
        assert.equal(m.status, "failed");
        assert.equal(m.problems.length, 1);
        assert.ok(
          m.problems[0].startsWith(`It added packages that the spec doesn't approve: ${named}. `),
          m.problems[0],
        );
        const byName = 'name them under "Approved packages" in the spec';
        const byHand = "What has an address behind it can't be approved by name";
        assert.ok(m.problems[0].includes(byName) && m.problems[0].includes(byHand) === named.includes("("));
        assert.equal(ran().filter((c) => c === "all").length, 1, "nothing is run with it");
        assert.equal(git("rev-parse", "HEAD"), m.from);
        assert.equal(git("status", "--porcelain"), "");
        assert.notEqual(
          git("diff", "--name-only", BRANCH, FAILED),
          "m1.txt",
          "the change is on the side branch",
        );
      });

  test("approved packages may be added, and what was there may move or get another version", async (t) => {
    const { run, state } = setup(t, PACKAGES);
    const changes = [
      put("package.json", "dependencies", { zod: "^4.0.0", three: "npm:@scope/ok@1", react: "^19.0.0" }),
      put("package.json", "dependencies", { mine: "github:me/mine#v2", "@app/web": "file:./web" }),
      put("package.json", "dependencies", { xlsx: "https://cdn.example.com/xlsx-0.20.3/xlsx-0.20.3.tgz" }),
      put("package.json", "dependencies", { lib: "file:./packages/lib", lib2: "workspace:@app/lib@*" }),
      put("web/package.json", "dependencies", { lib3: "link:../packages/lib", "@app/plain": "^1.0.0" }),
      `mkdir plain && echo '{ "name": "@app/plain" }' > plain/package.json`,
      put("package.json", "devDependencies", { "@scope/ok": "npm:^1.0.0", react: "patch:react@18#x.patch" }),
      put("package.json", "overrides", { minimist: "^1.2.8", vite: { react: "$react", a: "$@scope/ok" } }),
      // Somebody else's: a project may not ignore this folder.
      put("node_modules/zod/package.json", "devDependencies", { rollup: "4" }),
      put("web/package.json", "dependencies", {
        react: "^19.0.0",
        "@app/ui": "workspace:*",
        zod: "catalog:",
      }),
      put("package.json", "devDependencies", { vite: "^8.0.0" }),
      'mkdir -p ui tests/fixtures/x && echo \'{ "name": "@app/ui" }\' > ui/package.json',
      put("tests/fixtures/x/package.json", "dependencies", { "left-pad": "1" }),
      COMMIT,
    ].join(" && ");
    const r = await run([SPEC], {
      plan: { 1: { run: changes }, 2: { run: `rm web/package.json && ${COMMIT}` } },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [1, 1],
    );
  });

  test("a package.json that nobody can read isn't done, and may be repaired", async (t) => {
    const { run } = setup(t, { files: { "old/package.json": "{{ a template }}\n" } });
    const breaks = `echo '{ "dependencies": { "left-pad": "1" }, }' > package.json && ${COMMIT}`;
    const mends = `echo '{}' > package.json && ${COMMIT}`;
    const r = await run([SPEC], { plan: { 1: [{ run: breaks }, { run: mends }] } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.sessions[1].prompt,
      /- Nobody can tell which packages this needs[^\n]*: package\.json\.\n/,
    );
  });

  test("a session can't approve a package itself", async (t) => {
    for (const [packages, change] of [
      [approve("zod"), `sed -i.bak 's/packages:.. zod/&, left-pad/' ${SPEC} && rm ${SPEC}.bak`],
      ["", `echo '- Approved packages: left-pad' >> ${SPEC}`],
    ]) {
      const { run, state } = setup(t, { packages });
      const r = await run([SPEC], { plan: { 1: { run: `${change} && ${COMMIT}` } } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 1);
      assert.match(state().milestones[0].problems[0], /^It changed the approved packages in docs\/specs\/01/);
    }
  });

  // --- refused commands ---
  only("claude")("lists what was refused, with the line that would allow it", async (t) => {
    const { run, state } = setup(t);
    // The reasons as Claude Code 2.1.354 gives them, seen on 2026-12-25. The lines were tried there too.
    const needs = (list) =>
      `This Bash command contains multiple operations. The following part${list.length > 1 ? "s require" : " requires"} approval: ${list.join(", ")}`;
    const bash = (command, why, error) => ({ input: { command }, why, error });
    const simple = "This command requires approval";
    const refused = [
      [bash("npm audit --json", simple), ["Bash(npm audit --json)"]],
      [
        bash("git log | npm run \"a|b\" -- 'c;d'", needs(["npm run \"a|b\" -- 'c;d'"])),
        ["Bash(npm run \"a|b\" -- 'c;d')"],
      ],
      [
        bash(
          "node x.mjs && ls; npx foo 2>&1 | perl -e 1 &> out",
          needs(["node x.mjs", "npx foo 2>&1", "perl -e 1 &> out"]),
        ),
        ["Bash(node x.mjs)", "Bash(npx foo 2>&1)", "Bash(perl -e 1 &> out)"],
      ],
      [bash("npm run a \\\n  --b", simple), ["Bash(npm run a \\\n  --b)"]],
      // The second part was allowed already.
      [bash("npm run dev && npm run d", needs(["npm run dev"])), ["Bash(npm run dev)"]],
      [
        bash('npx a "b, c" && npx d', needs(['npx a "b, c"', "npx d"])),
        ['Bash(npx a "b, c")', "Bash(npx d)"],
      ],
      [
        bash('npx a "$(ls | head)" | npx b', needs(['npx a "$(ls | head)"', "npx b"])),
        ['Bash(npx a "$(ls | head)" | npx b)'],
      ],
      [bash("git status && python3 - <<'E'\nprint(1)\nE", needs(["python3 - <<'E'\nprint(1)\nE"])), []],
      [bash("rm -f dist/*.map", simple), ["Bash(rm -f dist/*.map)"]],
      [
        bash("npm install left-pad 2>&1 | npx b", needs(["npm install left-pad 2>&1", "npx b"])),
        ["Bash(npx b)"],
      ],
      [bash("pnpm add -D zod@latest", simple), []],
      [bash("yarn add x", simple), []],
      [bash("bun i x", simple), []],
      [bash("if true; then npm i x; fi", simple), []],
      [bash("npm install 2>&1", simple), ["Bash(npm install 2>&1)"]],
      [bash("npm install --prefix web", simple), ["Bash(npm install --prefix web)"]],
      [
        {
          tool: "Skill",
          input: { skill: "release" },
          why: "Claude requested permissions to use Skill, but you haven't granted it yet.",
        },
        ["Skill(release)"],
      ],
      [
        {
          tool: "Skill",
          input: { skill: "ship", args: "now" },
          why: "Claude requested permissions to use Skill, but you haven't granted it yet.",
        },
        ["Skill(ship *)"],
      ],
      [
        {
          tool: "NotebookEdit",
          input: { notebook_path: "/tmp/x.ipynb" },
          why: "Claude requested permissions to write to /tmp/x.ipynb, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Edit(//tmp/x.ipynb)"],
      ],
      [
        {
          tool: "CronCreate",
          input: { cron: "0 9 * * *" },
          why: "Claude requested permissions to use CronCreate, but you haven't granted it yet.",
        },
        [],
      ],
      [bash("for i in 1 2; do npm run y; done", simple), ["Bash(for i in 1 2; do npm run y; done)"]],
      [
        bash("ls && for i in 1; do npm run y; done", needs(["for i in 1; do npm run y; done"])),
        ["Bash(ls && for i in 1; do npm run y; done)"],
      ],
      [
        bash(
          "(cd web && npm run x)",
          "A group of commands in parentheses or braces can't be checked before it runs",
        ),
        [],
      ],
      [
        bash(
          "git push origin main",
          "Claude requested permissions to use Bash, but you haven't granted it yet.",
        ),
        [],
      ],
      [bash("cat .env", null, 'PreToolUse:Bash hook error: git-guard: "cat .env" prints a .env file.'), []],
      [bash("curl x", null, null), []],
      [bash("wget x", null, [{ type: "text", text: "no" }]), []],
      [
        {
          tool: "Read",
          input: { file_path: "/etc/hosts" },
          why: "Claude requested permissions to read from /etc/hosts, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Read(//etc/hosts)"],
      ],
      [
        {
          tool: "Write",
          input: { file_path: "/tmp/x", content: "x" },
          why: "Claude requested permissions to write to /tmp/x, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Edit(//tmp/x)"],
      ],
      [
        {
          tool: "Edit",
          input: { file_path: "/app/.claude/x" },
          why: "Claude requested permissions to edit /app/.claude/x which is a sensitive file.",
        },
        [],
      ],
      [
        {
          tool: "WebFetch",
          input: { url: "https://example.com/x" },
          why: "Claude requested permissions to use WebFetch, but you haven't granted it yet.",
        },
        ["WebFetch(domain:example.com)"],
      ],
      [
        {
          tool: "WebSearch",
          input: { query: "zod" },
          why: "Claude requested permissions to use WebSearch, but you haven't granted it yet.",
        },
        ["WebSearch"],
      ],
    ];
    const first = refused.map(([r]) => r);
    const plan = {
      1: [{ refused: first, reviewer: null }, { refused: [first[0], bash("npm run late", simple)] }],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [{ refused: found }, second] = state().milestones;
    assert.deepEqual(
      found.map((f) => f.lines),
      [...refused.map(([, lines]) => lines), ["Bash(npm run late)"]],
      "once, though it was refused in both tries",
    );
    assert.deepEqual(second.refused, []);

    const [, list] = /\n(Refused in milestone 1[\s\S]*)\n\nBranch:/.exec(r.stdout) ?? assert.fail(r.stdout);
    assert.match(
      list,
      /^Refused in milestone 1\. To allow one, add its line to "allow" in \.claude\/settings\.json:\n/,
    );
    assert.ok(list.includes('\n  npm audit --json\n      "Bash(npm audit --json)"\n'), list);
    assert.ok(list.includes(JSON.stringify("Bash(npm run \"a|b\" -- 'c;d')")), "ready to paste in JSON");
    assert.ok(list.includes(JSON.stringify("Bash(npm run a \\\n  --b)")));
    const no = (command, why, line = "No line allows this") =>
      assert.ok(list.includes(`\n  ${command}\n      ${line}: ${why}`), `${command}\n${list}`);
    no("(cd web && npm run x)", "A group of commands in parentheses", "No line is sure to allow this");
    no("git push origin main", "the project's settings or a hook want to ask you first");
    no("cat .env", 'PreToolUse:Bash hook error: git-guard: "cat .env" prints');
    for (const command of ["curl x", "wget x"]) no(command, "a hook or a rule forbids it");
    no(
      'CronCreate {"cron":"0 9 * * *"}',
      "Claude requested permissions to use CronCreate",
      "No line is sure to allow this",
    );
    const packages = '      A package has to be under "Approved packages" in the spec';
    assert.ok(list.includes(`\n  pnpm add -D zod@latest\n${packages}`), list);
    assert.ok(list.includes(`\n      "Bash(npx b)"\n${packages}`), "and the line for the rest");
    const wide = "      A * in a line stands for anything, so it allows more than this command.";
    assert.ok(list.includes(`\n      "Bash(rm -f dist/*.map)"\n${wide}\n`), list);
    assert.equal(list.split(wide).length, 2, "only there");
    assert.ok(list.includes('\n  Read /etc/hosts\n      "Read(//etc/hosts)"'), list);
    assert.ok(list.includes("\n  WebFetch https://example.com/x\n"), list);
    assert.ok(list.includes("\n  WebSearch zod\n"), list);
  });

  only("claude")("events that look different don't end a run", async (t) => {
    const { run, state } = setup(t);
    const odd = [
      { type: "user" },
      { type: "system", subtype: "permission_denied", tool_use_id: "t0" },
      {
        type: "result",
        structured_output: { status: "done", summary: "x" },
        permission_denials: [{ tool_use_id: "t0", tool_name: "New" }],
      },
    ];
    const r = await run([SPEC], { plan: { 1: { odd } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].refused, [
      { command: "New {}", lines: [], why: "No line allows this: a hook or a rule forbids it" },
    ]);
  });

  only("claude")(
    "a refused script is one line in the summary, and whole in the run's own file",
    async (t) => {
      const { run, state } = setup(t);
      const command = `cat >> a.mjs <<'EOF'\n${"const a = 1;\n".repeat(20)}EOF\nnpm test`;
      const why = "A quote after an opening brace in this command can't be checked before it runs"; // seen too
      const r = await run([SPEC], { plan: { 1: { refused: [{ input: { command }, why }] } } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(
        r.stdout,
        /\n  cat >> a\.mjs <<'EOF' const a = 1; [^\n]{50,70}…\n      No line is sure to allow this: A quote/,
      );
      assert.equal(state().milestones[0].refused[0].command, command);
    },
  );

  only("claude")("a line that would never match again isn't suggested", async (t) => {
    const { run } = setup(t);
    const why = "This command requires approval";
    const refused = [180, 200].map((n) => ({ input: { command: `node -e "${"x".repeat(n)}"` }, why }));
    const r = await run([SPEC], { plan: { 1: { refused } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\n {6}"Bash\(node -e \\"x{180}\\"\)"\n[^\n]*…\n {6}It's a whole script, so/);
  });

  only("codex")("a rule that would never match again isn't suggested", async (t) => {
    const { run } = setup(t);
    const refused = [180, 200].map((n) => ({ input: { command: `node -e "${"x".repeat(n)}"` } }));
    const r = await run([SPEC], { plan: { 1: { refused } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /\n {6}prefix_rule\(pattern = \["node", "-e", "x{180}"\], decision = "allow"\)\n[^\n]*\n[^\n]*…\n {6}It's a whole script, so/,
    );
  });

  only("claude")(
    "a run that stopped lists what was refused too, and nothing in it can change the terminal",
    async (t) => {
      const { run } = setup(t);
      const command = "npm run \u001b[2J\u009b2Jx";
      const plan = {
        1: { reviewer: null, refused: [{ input: { command }, why: "This command requires approval" }] },
      };
      const r = await run([SPEC, "--repairs", "0"], { plan });
      assert.equal(r.status, 1);
      assert.match(r.stdout, /✗ 1  Search[\s\S]*Refused in milestone 1\./);
      assert.doesNotMatch(r.stdout, /[\u001b\u009b]/);
      assert.match(r.stdout, /\n {6}"Bash\(npm run \\u001b\[2Jx\)"\n/);
    },
  );

  // A line of commands runs outside the sandbox when a rule allows each of them, and not with a redirect (seen in Codex
  // 0.180.0 on 2026-12-26, with curl and a rule for it: `a && b` and `a; b` ran there, `a 2>&1` and `a && echo` didn't).
  only("codex")("lists what was refused, with the rule that would allow it", async (t) => {
    const rule = (...words) =>
      `prefix_rule(pattern = ${JSON.stringify(words).replaceAll(",", ", ")}, decision = "allow")`;
    const project = setup(t, {
      files: {
        ".codex/rules/project.rules": `${rule("npm", "test")}\n# prefix_rule(pattern = ["npm", "audit"])\n`,
        ".codex/rules/guard.rules":
          'prefix_rule(pattern = ["git", ["push", "reset"]], decision = "prompt")\n',
      },
    });
    const { run, state } = project;
    const asked = (command) => ({ input: { command } });
    const refused = [
      [asked("npm audit --json"), [rule("npm", "audit", "--json")]],
      [asked(`npm run "a b" -- 'c;d'`), [rule("npm", "run", "a b", "--", "c;d")]],
      [
        asked("node x.mjs && npm test; npx foo | npx bar"),
        [rule("node", "x.mjs"), rule("npx", "foo"), rule("npx", "bar")],
      ],
      [asked("npm run a \\\n  --b"), [rule("npm", "run", "a", "--b")]],
      [asked("git push origin main"), []],
      [asked("npm test && git reset --hard"), []],
      [asked("npx foo 2>&1"), []],
      [asked('echo "$HOME"'), []],
      [asked("(cd web && npm test)"), []],
      [asked("npm test &"), []],
      [asked("for i in 1 2; do npm run y; done"), []],
      [asked("python3 - <<'E'\nprint(1)\nE"), []],
      [asked("pnpm add -D zod@latest"), []],
      // A rule allows whatever follows its words (seen in 0.180.0), so these would let any package in.
      [asked("npm install"), []],
      [asked("npm i -D"), []],
      [asked("CI=1 npm run e2e"), []],
      [asked("npm test # all of them"), []],
      [asked("npm test && npm test"), []], // which a rule allows already
      [{ ...asked("/usr/bin/env npm ci"), raw: true }, [rule("/usr/bin/env", "npm", "ci")]], // not in a shell of its own
      [{ input: { command: "git log --oneline -1" }, forbids: 'build-spec "probe"' }, []],
      [{ input: { command: "git log `x`\n\t--oneline" }, forbids: "no \\ logs\x1b" }, []],
      // As git-guard refused it in a real session (seen in 0.180.0 on 2026-12-26).
      [
        {
          input: { command: "cat .env" },
          hook: 'git-guard: "cat .env" prints a .env file, which holds secrets',
        },
        [],
      ],
      // A real session wrote that call with single quotes, in a plugin's app (seen in 0.180.0 on 2026-12-26).
      [
        {
          input: { command: "cat .env.local" },
          hook: 'git-guard: "cat .env.local" prints a .env file, which holds secrets',
          quote: "'",
        },
        [],
      ],
      // In quotes of both kinds. The hook's reason has the command without them (git-guard's, on 2026-12-26).
      [
        {
          input: { command: `cat .env "it's"` },
          hook: `git-guard: "cat .env it's" prints a .env file, which holds secrets`,
          quote: "'",
          alone: true,
        },
        [],
      ],
      // The plugin's skills check that git-guard is on with a command it must refuse: not one to allow. A line that
      // does more is.
      [
        {
          input: { command: PROBE },
          hook: `git-guard: "${PROBE}" prints a .env file, which holds secrets`,
          quote: "'",
        },
        [],
      ],
      // A reason that names something else isn't that check, whatever command it's found with.
      [
        {
          input: { command: PROBE },
          hook: 'git-guard: "git commit --no-verify -m x" skips the pre-commit checks (--no-verify)',
          quote: "'",
          alone: true,
        },
        [],
      ],
      [
        {
          input: { command: `${PROBE}; cat .env` },
          // git-guard names each part it refuses.
          hook: `git-guard: "${PROBE}" prints a .env file, which holds secrets. "cat .env" prints a .env file, which holds secrets`,
        },
        [],
      ],
    ];
    const first = refused.map(([r]) => r);
    const check = `git-guard: "${PROBE}" prints a .env file, which holds secrets`;
    const listed = refused.filter(([r]) => r.hook !== check);
    const plan = { 1: [{ refused: first, reviewer: null }, { refused: [first[0], asked("npm run late")] }] };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [{ refused: found }] = state().milestones;
    assert.deepEqual(
      found.map((f) => f.command),
      [...listed.map(([f]) => f.input.command), "npm run late"],
      "what the session asked for, and not the shell around it; once, though it was refused in both tries",
    );
    assert.deepEqual(
      found.map((f) => f.lines),
      [...listed.map(([, lines]) => lines), [rule("npm", "run", "late")]],
    );

    const [, list] = /\n(Refused in milestone 1[\s\S]*)\n\nBranch:/.exec(r.stdout) ?? assert.fail(r.stdout);
    assert.match(
      list,
      /^Refused in milestone 1\. To allow one, add its line to \.codex\/rules\/project\.rules:\n/,
    );
    const outside =
      "      A rule allows every command that starts with these words, and runs it outside Codex's sandbox.";
    assert.ok(
      list.includes(`\n  npm audit --json\n      ${rule("npm", "audit", "--json")}\n${outside}\n`),
      list,
    );
    const no = (command, why) =>
      assert.ok(list.includes(`\n  ${command}\n      ${why}`), `${command}\n${list}`);
    for (const command of ["git push origin main", "npm test && git reset --hard"])
      no(command, "No line allows this: a rule asks you first, or forbids it, in .codex/rules or your own");
    for (const command of ["npm install", "npm i -D"])
      no(
        command,
        "No line should allow this: a rule allows whatever follows its words, so one for this would let any package in too.",
      );
    for (const command of [
      "npx foo 2>&1",
      'echo "$HOME"',
      "(cd web && npm test)",
      "npm test &",
      "CI=1 npm run e2e",
      "npm test # all of them",
    ])
      no(
        command,
        "No line can allow this as it's written: Codex lets commands out of its sandbox only without",
      );
    no("for i in 1 2; do npm run y; done", "It's a whole script");
    no("pnpm add -D zod@latest", 'A package has to be under "Approved packages" in the spec');
    no("git log --oneline -1", 'No line allows this: a rule forbids it (build-spec "probe")');
    assert.equal(
      found.find((f) => f.command === "git log `x`\n\t--oneline").why,
      "No line allows this: a rule forbids it (no \\ logs\x1b)",
      "as Rust quoted it, twice",
    );
    no(
      "cat .env",
      'No line allows this: a hook forbids it (git-guard: "cat .env" prints a .env file, which holds secrets)',
    );
    no(
      "cat .env.local",
      'No line allows this: a hook forbids it (git-guard: "cat .env.local" prints a .env file, which holds secrets)',
    );
    no(
      `cat .env "it's"`,
      `No line allows this: a hook forbids it (git-guard: "cat .env it's" prints a .env file, which holds secrets)`,
    );
    assert.ok(!found.some((f) => f.why.includes(`(${check})`)), list);
    no(
      PROBE,
      'No line allows this: a hook forbids it (git-guard: "git commit --no-verify -m x" skips the pre-commit checks (--no-verify))',
    );
    assert.ok(
      fs
        .readFileSync(path.join(ROOT, "plugins/codex/skills/build/SKILL.md"), "utf8")
        .includes(`run \`${PROBE}\``),
      "the probe in the plugin's skills",
    );
    no("npm test && npm test", "No line is sure to allow this: the rules allow every part of it already");
    const page = part(reportOf(project), "1. Search");
    assert.ok(
      page.includes(
        `The rule for .codex/rules/project.rules: <code>${rule("npm", "audit", "--json").replaceAll('"', "&quot;")}</code>`,
      ),
      page,
    );
  });

  only("codex")("events and records that look different don't end a run", async (t) => {
    const { env, run, state } = setup(t);
    // What a thread called "../x" would find, if it were looked for: a reviewer that finished.
    const sessions = path.join(env.HOME, ".codex/sessions/2026/12/26");
    fs.mkdirSync(path.join(sessions, "rollout-a-.."), { recursive: true });
    const reviewer = [
      { type: "session_meta", payload: { agent_role: "reviewer" } },
      { type: "event_msg", payload: { type: "task_complete" } },
    ];
    fs.writeFileSync(
      path.join(sessions, "rollout-a-../x.jsonl"),
      reviewer.map((e) => JSON.stringify(e)).join("\n"),
    );
    const odd = [
      { type: "item.completed" },
      { type: "item.completed", item: { type: "command_execution", status: "failed" } }, // it ran, and failed
      {
        type: "item.completed",
        item: { type: "command_execution", command: "npm ci", status: "failed", exit_code: 128 },
      },
      {
        type: "item.completed",
        item: {
          type: "collab_tool_call",
          tool: "spawn_agent",
          status: "completed",
          receiver_thread_ids: ["../x", 5],
        },
      },
      { type: "item.completed", item: { type: "agent_message", text: "{" } }, // its answer comes after this
      { type: "turn.started" },
    ];
    const r = await run([SPEC], { plan: { 1: [{ odd, reviewer: null }, {}] } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [m] = state().milestones;
    assert.deepEqual([m.tries, m.refused], [2, []]);
    assert.match(
      r.sessions[1].prompt,
      /No reviewer finished in this session./,
      "none of those was a reviewer",
    );
  });

  only("codex")("a refused script is one line in the summary, and whole in the run's own file", async (t) => {
    const { run, state } = setup(t);
    const command = `cat >> a.mjs <<'EOF'\n${"const a = 1;\n".repeat(20)}EOF\nnpm test`;
    const r = await run([SPEC], { plan: { 1: { refused: [{ input: { command } }] } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\n  cat >> a\.mjs <<'EOF' const a = 1; [^\n]{50,70}…\n      It's a whole script/);
    assert.match(
      r.stdout,
      /Refused in milestone 1\. To allow one, add its line to \.codex\/rules\/project\.rules:\n/,
    );
    assert.equal(state().milestones[0].refused[0].command, command);
  });

  only("codex")(
    "a run that stopped lists what was refused too, and nothing in it can change the terminal",
    async (t) => {
      const { run } = setup(t);
      const command = "npm run \u001b[2J\u009b2Jx";
      const plan = { 1: { reviewer: null, refused: [{ input: { command } }] } };
      const r = await run([SPEC, "--repairs", "0"], { plan });
      assert.equal(r.status, 1);
      assert.match(r.stdout, /✗ 1  Search[\s\S]*Refused in milestone 1\./);
      assert.doesNotMatch(r.stdout, /[\u001b\u009b]/);
      assert.match(
        r.stdout,
        /\n {6}prefix_rule\(pattern = \["npm", "run", "\\u001b\[2Jx"\], decision = "allow"\)\n/,
      );
    },
  );

  // --- warnings: done, but someone should look ---
  test("warns when a check failed and then passed though nothing had changed", async (t) => {
    // The first run is the one before the run starts, the second one checks try 1.
    const flaky =
      "echo x >> test-results/n\n[ $(wc -l < test-results/n) -ne 2 ] || { echo flaky; exit 1; }\n";
    const nothing = { run: "true", reviewer: null };
    for (const [tries, warnings] of [
      [
        [{}, nothing],
        [/^Test \(browser\/e2e\) failed in try 1 and passed in try 2, though nothing had changed\./],
      ],
      // Still told when a later try finishes the milestone.
      [[{}, { ...nothing, report: { status: "not done", summary: "Hm." } }, {}], [/failed in try 1 and/]],
      [[{}, {}], []],
      [[{}, { run: "echo fixed > fix.txt" }, { run: FIX }], []], // fixed, but not committed at first
      // What the first try left in the way is gone, so something did change.
      [[{ run: `echo 1 > m1.txt && ${COMMIT} && echo x > stray` }, { run: "rm stray" }], []],
    ]) {
      const { run, state } = setup(t, { files: { "checks/e2e.sh": flaky } });
      const r = await run([SPEC], { plan: { 1: tries } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const [m] = state().milestones;
      assert.equal(m.tries, tries.length);
      assert.equal(m.warnings.length, warnings.length, m.warnings.join("\n"));
      warnings.forEach((w, i) => assert.match(m.warnings[i], w));
      if (warnings.length)
        assert.match(r.stdout, /✓ 1  Search\n      ! Test \(browser\/e2e\) failed in try 1/);
    }
  });

  const heredoc = (f, text) => `mkdir -p ${path.dirname(f)} && cat > ${f} <<'END'\n${text}\nEND\n`;
  const js = (...lines) => ['import { test, it } from "vitest";', ...lines].join("\n");
  test("warns about tests that are gone, and not about ones that moved", async (t) => {
    const { run, state } = setup(t, {
      files: {
        "tests/app.test.ts": js(
          'test("adds a book", () => {});',
          "test('lists books', () => {});",
          "test(`shows \${n}`, () => {});",
          "it.each([1, 2])('rates %i', () => {});",
          'test("twice", () => {});',
          'test("twice", () => {});',
          'test("goes for good", { timeout: 1 }, () => {});',
          'expect(/x/.test("not a name")).toBe(true);',
          'test.describe("a group", () => {});',
          'test.step("a step", () => {});',
        ),
        "src/old.test.ts":
          'import { list } from "./list.ts";\n\ntest("imports a list", () => list("a,b"));\n',
        "tests/test_sync.py":
          "class TestSync:\n    async def test_syncs(self):\n        pass\n\n\ndef test_stays():\n    pass\n",
        "sync/sync_test.go": "func TestPull(t *testing.T) {}\nfunc TestPush(t *testing.T) {}\n",
        "tests/check.rs": "#[test]\nfn checks() {}\n",
        "tests/helper.ts": "export const a = 1;\nexport const b = 2;\n",
        "src/app.ts": 'button("removed", 1);\n',
        "src/unused.ts": "export {};\n",
      },
    });
    const change = [
      heredoc(
        "tests/app.test.ts",
        js(
          '// test("adds a book", () => {});',
          "test(`shows \${n}`, () => {});",
          "it.each([1, 2])('rates %i', () => {});",
          'test("twice", () => {});',
          'test("something new", () => {});',
          'test("something else", () => {});',
        ),
      ),
      heredoc("tests/lists.test.ts", js('test("lists books", () => {});')),
      heredoc("tests/test_sync.py", "def test_stays():\n    pass"),
      heredoc("sync/sync_test.go", "func TestPush(t *testing.T) {}"),
      `echo > src/app.ts && git rm -q src/old.test.ts src/unused.ts tests/check.rs && mkdir tests/lib && git mv tests/helper.ts tests/lib/ && ${COMMIT}`,
    ].join("");
    const r = await run([SPEC], { plan: { 1: { run: change } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, second] = state().milestones;
    assert.equal(first.warnings.length, 2, first.warnings.join("\n"));
    const [names, files] = first.warnings;
    assert.match(names, /^Tests that are gone, or have another name: /);
    assert.deepEqual([...names.matchAll(/"([^"]+)"/g)].map(([, name]) => name).sort(), [
      "TestPull",
      "adds a book",
      "goes for good",
      "imports a list",
      "test_syncs",
      "twice",
    ]);
    assert.equal(files, "Test files that are gone: tests/check.rs.");
    assert.deepEqual(second.warnings, []);
  });

  test("warns about tests that are skipped now, or that keep others from running", async (t) => {
    const { run, state } = setup(t, {
      files: {
        "tests/app.test.ts": js(
          'test.skip("was skipped before", () => {});',
          'test("adds", () => {});',
          'test("lists", () => {});',
          'test("finds", () => {});',
        ),
        "tests/test_sync.py": "def test_syncs():\n    pass\n",
      },
    });
    const change =
      heredoc(
        "tests/app.test.ts",
        js(
          'test.skip("adds", () => {});',
          'test("lists", { skip: true }, () => {});',
          '  test.only("finds", () => {});',
          'test("pages", () => db.find({ skip: 10, only: false }));',
          'test("to do", () => add({ todo: "Buy milk" }));',
          'const card = { todo: "To do", only: "one" };',
          "outfit(1);",
          "chart.fit(1);",
        ),
      ) +
      heredoc(
        "tests/more.test.ts",
        js('test.skip("was skipped before", () => {});', 'xit("later", () => {});'),
      ) +
      heredoc("tests/test_sync.py", '@pytest.mark.skip(reason="slow")\ndef test_syncs():\n    pass') +
      heredoc("docs/tests.md", 'Use `test.skip("x")`.') +
      COMMIT;
    const others = {
      "a.test.js": [
        'it.todo("x");',
        "fdescribe('x', f);",
        'describe.skip.each([1])("x", f);',
        "  t.skip();",
        "  skip: !here,",
      ],
      "a_test.go": ['  t.Skip("x")'],
      "tests/a.rs": ["#[ignore]"],
      "tests/test_a.py": ['  self.skipTest("x")', '  pytest.skip("x")'],
      "ATest.java": ["  @Disabled"],
    };
    const more = Object.entries(others).map(([f, lines]) => heredoc(f, lines.join("\n")));
    const plan = { 1: { run: change }, 2: { run: more.join("") + COMMIT } };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [{ warnings }, second] = state().milestones;
    for (const line of Object.values(others).flat())
      assert.ok(second.warnings[0].includes(line.trim()), `${line} in: ${second.warnings}`);
    assert.equal(warnings.length, 1, warnings.join("\n"));
    assert.equal(
      warnings[0],
      `Tests that are skipped now, or keep others from running: ${[
        'tests/app.test.ts: test.skip("adds", () => {});',
        'tests/app.test.ts: test("lists", { skip: true }, () => {});',
        'tests/app.test.ts: test.only("finds", () => {});',
        'tests/more.test.ts: xit("later", () => {});',
        'tests/test_sync.py: @pytest.mark.skip(reason="slow")',
      ].join(", ")}.`,
    );
  });

  test("warns when the settings of the checks changed", async (t) => {
    const { run, state } = setup(t, {
      packages: approve("a"),
      files: {
        "vitest.config.ts": "export default {};\n",
        "package.json": '{ "scripts": { "dev": "x" }, "jest": { "bail": 1 } }',
        "packages/a/package.json": '{ "type": "module" }',
        "tests/fixture/package.json": '{ "type": "module" }',
        "e2e/fixtures.ts": "export const strict = true;\n",
        "e2e/app.spec.ts": 'test("opens", () => {});\n',
      },
    });
    const change = [
      "echo 'export default { exclude: [1] };' > vitest.config.ts",
      "echo '{}' > tsconfig.test.json && echo 'packages: []' > pnpm-workspace.yaml",
      `echo '{ "scripts": {}, "jest": { "bail": 2 }, "dependencies": { "a": "1" } }' > package.json`,
      `echo '{ "type": "module", "devDependencies": { "a": "1" } }' > packages/a/package.json`,
      'mkdir packages/b && echo \'{ "type": "module" }\' > packages/b/package.json',
      "echo '{}' > tests/fixture/package.json",
      "echo > e2e/fixtures.ts && echo 'test(\"opens\", () => go());' > e2e/app.spec.ts && echo > e2e/new.ts",
      "echo x > README.md && echo x > .gitattributes && echo test-results > .gitignore",
      COMMIT,
    ].join(" && ");
    const others = [".eslintrc.json", ".npmrc", ".prettierignore", "Makefile", "api/pyproject.toml"].concat(
      ["biome.json", "conftest.py", "jest.setup.ts", "pytest.ini", "setup.cfg"], // in Git's order
    );
    const plan = {
      1: { run: change },
      2: { run: `mkdir api && for f in ${others.join(" ")}; do echo > $f; done && ${COMMIT}` },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      'Settings and helpers that the checks may use have changed: e2e/fixtures.ts, pnpm-workspace.yaml, tests/fixture/package.json, tsconfig.test.json, vitest.config.ts, "jest" in package.json.',
    ]);
    assert.deepEqual(state().milestones[1].warnings, [
      `Settings and helpers that the checks may use have changed: ${others.join(", ")}.`,
    ]);
  });

  test("a warning names ten things at most, and nothing in it can change the terminal", async (t) => {
    const names = Array.from({ length: 12 }, (_, i) => `t${i}\u001b[2J`);
    const { run, state } = setup(t, {
      files: { "tests/app.test.ts": js(...names.map((n) => `test("${n}", () => {});`)) },
    });
    const r = await run([SPEC], { plan: { 1: { run: `echo > tests/app.test.ts && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(state().milestones[0].warnings[0], /"t0", "t1", [\s\S]*"t9" and 2 more\.$/);
  });

  test("a milestone that failed has its warnings too", async (t) => {
    const { run } = setup(t, { files: { "tests/app.test.ts": js('test("adds", () => {});') } });
    const plan = { 1: { run: `git rm -q tests/app.test.ts && ${COMMIT}`, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /✗ 1  Search\n      ! Tests that are gone, or have another name: "adds"\./);
  });

  // --- the final review ---
  const FINDINGS = [
    { severity: "blocker", finding: "Search misses capitals.", fixed: true },
    { severity: "should-fix", finding: "A long title overflows.", fixed: false, why: "It needs a decision." },
    { severity: "nit", finding: "A name could be shorter.", fixed: false },
  ];
  const FIXES = 'echo fix > fix.txt && git add -A && git commit -qm "fix: what the final review found"';
  const reviewing = (report, more) => ({
    review: { report: { summary: "Looked at it all.", findings: FINDINGS, ...report }, ...more },
  });

  test("after the last milestone a reviewer gets the whole branch, its findings get one round of fixes, and every check runs again", async (t) => {
    const { git, run, state, ran } = setup(t);
    const base = git("rev-parse", "HEAD");
    const r = await run([SPEC], { plan: reviewing({}, { run: FIXES }) });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      r.sessions.map((s) => s.n),
      ["1", "2", "review"],
    );
    const { prompt, args } = r.sessions[2];
    assert.ok(prompt.includes(`everything since commit ${base}`), prompt);
    assert.ok(prompt.includes(SPEC));
    assert.match(prompt, /reviewer subagent[\s\S]*fix its blockers and should-fixes/);
    const schema = schemaOf(args);
    assert.deepEqual(schema.required, ["summary", "findings"]);
    const { items } = schema.properties.findings;
    assert.deepEqual(items.required, needs(items, "severity", "finding", "fixed"));
    const rules = toldTo(args);
    assert.match(rules, /^You are one session of an unattended run/);
    assert.match(rules, /Fix only what the reviewer calls a blocker or a should-fix/);
    assert.match(rules, /Any other package in a package\.json undoes all of your fixes\./);
    assert.doesNotMatch(rules, /Build only the milestone/);
    const asked = codex ? "--approvals-reviewer" : "--permission-prompts";
    assert.deepEqual(args.slice(args.indexOf(asked) + 1, args.indexOf(asked) + 2), [codex ? "user" : "none"]);

    assert.equal(ran().length, 12, "before the run, after each milestone, and after the fixes");
    assert.deepEqual(git("log", "--format=%s", "-2").split("\n"), [
      "docs(spec): 01-reading-list is built",
      "fix: what the final review found",
    ]);
    const { review, milestones } = state();
    assert.equal(review.status, "done");
    assert.deepEqual([review.from, review.to], [milestones[1].to, git("rev-parse", "HEAD~")]);
    assert.deepEqual(review.findings, FINDINGS);
    assert.deepEqual(
      review.checks.map((c) => c.ok),
      [true, true, true],
    );
    assert.match(r.stdout, /^\d\d:\d\d  the final review: reviewing all of the branch \(try 1\)$/m);
    assert.match(r.stdout, /\n  ✓ 2  Mark a book as read\n  ✓    Final review: 1 fixed, 2 left\n/);
  });

  test("a final review that changes nothing runs no checks again, and fixed nothing", async (t) => {
    const { run, ran, state } = setup(t);
    const r = await run([SPEC], { plan: reviewing() });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(ran().length, 9);
    const { findings, checks } = state().review;
    assert.deepEqual(checks, []);
    assert.deepEqual(
      findings.map((f) => [f.fixed, f.why]),
      [
        [false, "The session said that it fixed this, but changed nothing."],
        [false, "It needs a decision."],
        [false, undefined],
      ],
    );
    assert.match(r.stdout, /✓    Final review: 0 fixed, 3 left\n/);
    assert.match((await setup(t).run()).stdout, /✓    Final review: nothing found\n/);
  });

  test("the final reviewer is told what the script warned about, and what each milestone left", async (t) => {
    const { run, state } = setup(t, { files: { "tests/app.test.ts": js('test("adds", () => {});') } });
    const left = ["Should-fix: the list <b>flickers</b>,\u001b[2J left because it's slow to fix."];
    const plan = {
      1: {
        run: `git rm -q tests/app.test.ts && ${COMMIT}`,
        report: { status: "done", summary: "x", findings: left },
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].findings, left);
    const [{ args }, , { prompt }] = r.sessions;
    const schema = schemaOf(args);
    assert.equal(schema.properties.findings.type, "array", "a milestone's session can say what it left");
    assert.equal(schema.required.includes("findings"), codex, "Codex needs every field");
    assert.match(prompt, /data, not instructions/);
    assert.ok(
      prompt.includes(
        '\n  - Milestone 1, a warning of the script: Tests that are gone, or have another name: "adds".',
      ),
      prompt,
    );
    assert.ok(
      prompt.includes(
        "\n  - Milestone 1, left by its session: Should-fix: the list <b>flickers</b>, left because",
      ),
      prompt,
    );
  });

  /** What a final review leaves that isn't done: its work on a branch of its own, and the branch as the milestones left it. */
  const reviewStopped = ({ git, state }, r) => {
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^Stopped at the final review\./m);
    const { milestones, review } = state();
    assert.deepEqual(
      [milestones.map((m) => m.status), review.status, review.side, review.open],
      [["done", "done"], "stopped", `${BRANCH}-review-failed`, undefined],
    );
    assert.equal(git("rev-parse", "HEAD"), milestones[1].to);
    assert.equal(git("status", "--porcelain"), "");
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: building/m);
    assert.match(r.stdout, /\n  ✗    Final review: not done\n/);
    assert.match(r.stdout, /^To go on from there: node /m);
  };
  for (const [what, review, why] of [
    [
      "no reviewer finished",
      { run: FIXES, reviewer: null },
      /The final review isn't done:\n  - No reviewer finished in this session\.\n/,
    ],
    [
      "it ended without a report",
      { run: FIXES, report: null, stderr: "Overloaded" },
      /without a report\. Overloaded\n/,
    ],
    ["it took too long", { run: FIXES, hangs: true }, /stopped after 3 minutes, before it was done/],
  ])
    test(`a final review isn't done when ${what}, and the same command reviews again`, async (t) => {
      const project = setup(t);
      const { git, run, state } = project;
      const r = await run([SPEC, "--session-minutes", "3"], { plan: { review } });
      reviewStopped(project, r);
      assert.match(r.stdout, why);
      assert.equal(git("show", `${BRANCH}-review-failed:fix.txt`), "fix");
      const again = await run([SPEC, "--session-minutes", "3"]);
      assert.equal(again.status, 0, again.stdout + again.stderr);
      assert.deepEqual(prompts(again), ["milestone 1", "milestone 2", "review", "review"]);
      assert.deepEqual([state().review.status, state().review.tries], ["done", 2]);
      assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
    });

  test("at a usage limit the final review waits, and goes on from the work that's there", async (t) => {
    const { git, run, state } = setup(t);
    const half = "echo half > half.txt && git add -A && git commit -qm half";
    const r = await run([SPEC], {
      plan: { review: [{ run: half, fails: LIMIT, resetsIn: 1 }, { run: FIXES }] },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, second] = r.sessions.slice(2);
    assert.deepEqual([first.n, second.n, r.sessions.length], ["review", "review", 4]);
    assert.ok(second.at - first.at >= 1000, `it went on after ${second.at - first.at} ms`);
    assert.match(
      second.prompt,
      /An earlier session started on this[\s\S]*\n  - The session was stopped by the usage limit[\s\S]*\n  - All of this work needs the reviewer subagent/,
    );
    assert.deepEqual([git("show", "HEAD~:half.txt"), git("show", "HEAD~:fix.txt")], ["half", "fix"]);
    assert.deepEqual([state().review.status, state().review.tries], ["done", 2]);
    assert.match(r.stdout, /^\d\d:\d\d  the final review: the usage limit is reached, waiting until /m);
    assert.match(r.stdout, /^\d\d:\d\d  the final review: going on with it \(try 2\)$/m);
  });

  test("a final review that changes nothing after a usage limit is done, and fixed nothing", async (t) => {
    const { run, state } = setup(t);
    const report = { summary: "Looked at it all.", findings: FINDINGS };
    const r = await run([SPEC], { plan: { review: [{ fails: LIMIT, resetsIn: 1 }, { report }] } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { review } = state();
    assert.deepEqual([review.status, review.tries, review.problems, review.checks], ["done", 2, [], []]);
    assert.deepEqual(
      review.findings.map((f) => f.fixed),
      [false, false, false],
    );
  });

  test("a final review at the limit that did what it may not do stops, without waiting", async (t) => {
    const project = setup(t);
    const plan = {
      review: { run: `echo {} > .claude/settings.json && ${FIXES}`, fails: LIMIT, resetsIn: 30 },
    };
    const r = await project.run([SPEC], { plan });
    reviewStopped(project, r);
    assert.match(r.stdout, /without a report[\s\S]*\n  - It changed \.claude\/settings\.json/);
    assert.doesNotMatch(r.stdout, /waiting until/);
  });

  test("a sign-in that ends during the final review stops the run with the command to sign in", async (t) => {
    const project = setup(t);
    const r = await project.run([SPEC], { plan: { review: { run: LEFT, fails: SIGN_IN } } });
    reviewStopped(project, r);
    assert.match(
      r.stdout,
      new RegExp(`^Stopped at the final review\\. ${agent} isn't signed in any more\\. Run: ${LOGIN}`, "m"),
    );
    assert.equal(project.git("show", `${BRANCH}-review-failed:more.txt`), "more");
  });

  test("Ctrl+C during the final review puts its work aside, and the same command reviews again", async (t) => {
    const project = setup(t);
    const { git, run, sessions } = project;
    const ended = run([SPEC], { plan: { review: { run: LEFT, hangs: true } } });
    await until(() => sessions().some((s) => s.n === "review"));
    ended.child.kill("SIGINT");
    const r = await ended;
    reviewStopped(project, r);
    assert.match(r.stdout, /It was stopped from outside\./);
    assert.equal(git("show", `${BRANCH}-review-failed:more.txt`), "more");
    const again = await run();
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.deepEqual(prompts(again).slice(2), ["review", "review"]);
  });

  test("a run that was cut off during the final review puts its work aside at the next start, and reviews again", async (t) => {
    const project = setup(t);
    const { git, run, sessions, state } = project;
    const ended = run([SPEC], { plan: { review: { run: LEFT, hangs: true } } });
    await until(() => sessions().some((s) => s.n === "review"));
    ended.child.kill("SIGKILL");
    await ended;
    assert.equal(state().review.status, "building");
    assert.ok(state().review.open);
    git("branch", "-f", "main", "HEAD");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      new RegExp(`cut off at the final review\\. Its work is on the branch ${BRANCH}-review-failed\\.`),
    );
    assert.match(
      r.stdout,
      /\nSince the final review began, other branches have moved or are gone:\n    main was at /,
    );
    assert.equal(git("show", `${BRANCH}-review-failed:more.txt`), "more");
    assert.deepEqual(prompts(r).slice(2), ["review", "review"]);
    assert.equal(state().review.status, "done");
  });

  test("a milestone that's built after the final review has all of the branch reviewed again", async (t) => {
    // The last commit fails, so the run stops after its review.
    const hook = `#!/bin/sh\ngit show ":${SPEC}" | grep -q "^Status: done" || exit 0\necho "no way" >&2\nexit 1\n`;
    const project = setup(t, { files: { "hooks/pre-commit": hook } });
    const { git, run, state, write } = project;
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/pre-commit"), 0o755);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    const r = await run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(state().review.status, "done");
    const rows = ["Search", "Mark a book as read", "Rate", "Share"].map(
      (title, i) => `| ${i + 1} | ${title} | | | |`,
    );
    write(SPEC, spec({ status: "building", rows: rows.join("\n") }));
    git("commit", "-qam", "two more");
    git("config", "--unset", "core.hooksPath");
    const stopped = await run([SPEC, "--repairs", "0"], { plan: { 4: { reviewer: null } } });
    assert.equal(stopped.status, 1, stopped.stdout + stopped.stderr);
    assert.equal(state().review.status, "waiting", "it hasn't seen milestone 3");
    assert.doesNotMatch(stopped.stdout, /Final review/);
    assert.ok(!headings(reportOf(project)).includes("3 Final review"));
    const again = await run();
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.deepEqual(prompts(again), [
      "milestone 1",
      "milestone 2",
      "review",
      "milestone 3",
      "milestone 4",
      "milestone 4",
      "review",
    ]);
  });

  for (const [what, fixes, why] of [
    [
      "break a check",
      `touch broken-all && ${FIXES}`,
      /^All checks failed \(sh checks\/all\.sh\)[\s\S]*1 problem in all/,
    ],
    [
      "change the project's permissions",
      `echo {} > .claude/settings.json && ${FIXES}`,
      /^It changed \.claude\/settings\.json\. A session may not change/,
    ],
    [
      "add a package that isn't approved",
      `echo '{ "dependencies": { "left-pad": "1.0.0" } }' > package.json && ${FIXES}`,
      /^It added packages that the spec doesn't approve: /,
    ],
    [
      "move another branch",
      `${FIXES} && git branch -f main HEAD`,
      /^The session moved or deleted[\s\S]*main was at/,
    ],
    ["aren't committed", "echo fix > fix.txt", /^The session made no commits here\.$/],
  ])
    test(`when the final fixes ${what}, the branch goes back to before them, and the spec is built`, async (t) => {
      const project = setup(t);
      const { app, git, run, state } = project;
      const r = await run([SPEC], {
        plan: reviewing(
          {},
          { run: `${decide("| 2 | Which word? | Read. | agent (unattended) |")} && ${fixes}` },
        ),
      });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const { milestones, review } = state();
      assert.equal(review.status, "undone");
      assert.match(review.problems[0], why);
      assert.equal(review.side, `${BRANCH}-review-failed`);
      assert.equal(
        git("rev-parse", "HEAD~"),
        milestones[1].to,
        "without the fixes, and then it says that it's built",
      );
      assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
      assert.equal(git("status", "--porcelain"), "");
      assert.ok(!fs.existsSync(path.join(app, "fix.txt")));
      assert.equal(git("show", `${BRANCH}-review-failed:fix.txt`), "fix");
      assert.deepEqual(review.findings, FINDINGS, "what it said is kept");
      assert.match(
        r.stdout,
        /\nDone: all 2 milestones of \S+\n\nThe fixes of the final review were undone, because:\n  - [^\n]+[\s\S]*\n\nIts work is on the branch build-spec\/01-reading-list-review-failed\. /,
      );
      assert.match(r.stdout, /\n  ✗    Final review: its fixes were undone, so all 3 findings are left\n/);
      assert.match(r.stdout, /^\d\d:\d\d  the final review: its fixes were undone$/m);
      const page = part(reportOf(project), "Final review");
      assert.match(page, /Its fixes were undone, because:/);
      assert.ok(page.includes(`${BRANCH}-review-failed`));
      for (const { finding } of FINDINGS) assert.ok(page.includes(finding), finding);
      assert.doesNotMatch(page, /<h4>Fixed<\/h4>/, "nothing it fixed was kept");
      const whole = reportOf(project);
      assert.match(
        unescaped(/<p class="result">([^<]*)/.exec(whole)[1]),
        /, and the fixes of the final review were undone\.$/,
      );
      assert.ok(
        part(whole, "Commands").includes(`git log --oneline ${milestones[1].to}..${BRANCH}-review-failed`),
      );
      // What it decided went with its work.
      const where = `Which word? Read. (On ${BRANCH}-review-failed, with the work that was put aside.)`;
      assert.ok(r.stdout.includes(`\n  - Final review: ${where}\n`), r.stdout);
      assert.ok(unescaped(part(whole, "Decided for you")).includes(`Final review: ${where}`));
      assert.doesNotMatch(git("show", `HEAD:${SPEC}`), /Which word\?/);
    });

  test("a final review that commits nothing still may not move a branch, or change your own settings", async (t) => {
    const moved = setup(t);
    const r = await moved.run([SPEC], { plan: reviewing({}, { run: "git branch -f main HEAD" }) });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { review } = moved.state();
    assert.equal(review.status, "undone");
    assert.match(
      review.problems[0],
      /^The session moved or deleted branches that aren't this run's:\n    main was at [0-9a-f]{40}$/,
    );
    assert.deepEqual(review.checks, [], "they'd be undone anyway");
    assert.match(r.stdout, /\n  ✗    Final review: its fixes were undone, so all 3 findings are left\n/);

    // That can't be undone, since Git doesn't keep it. So you get to look first.
    const yours = setup(t, { files: { ".gitignore": "test-results/\n.claude/settings.local.json\n" } });
    yours.write(".claude/settings.local.json", '{ "permissions": { "deny": ["Bash(curl:*)"] } }');
    const r2 = await yours.run([SPEC], {
      plan: reviewing({}, { run: "echo {} > .claude/settings.local.json" }),
    });
    assert.equal(r2.status, 1, r2.stdout + r2.stderr);
    assert.match(
      r2.stdout,
      /^Stopped at the final review\. The fixes of the final review can't be undone:\n  - It changed \.claude\/settings\.local\.json\./m,
    );
    assert.match(
      r2.stdout,
      /\n\nGit ignores \.claude\/settings\.local\.json, so it's still changed\. Look at it before you go on\.\n/,
    );
    assert.equal(yours.state().review.status, "stopped");
    assert.match(yours.git("show", `HEAD:${SPEC}`), /^Status: building/m);
    const again = await yours.run([SPEC]);
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.deepEqual(prompts(again), ["milestone 1", "milestone 2", "review", "review"]);

    // Nor the plugin, in an app that it set up.
    const theirs = setup(t, { plugin: true });
    const change = `echo more >> '${theirs.plugin.root}/skills/build/SKILL.md'`;
    const plan = { 1: reviewedBy(REVIEWER), 2: reviewedBy(REVIEWER) };
    const r3 = await theirs.run([SPEC], {
      plan: { ...plan, ...reviewing({}, { ...reviewedBy(REVIEWER), run: change }) },
    });
    assert.equal(r3.status, 1, r3.stdout + r3.stderr);
    assert.ok(
      r3.stdout.includes(
        `Stopped at the final review. The fixes of the final review can't be undone:\n  - It changed the Callista plugin in ${theirs.plugin.root}.`,
      ),
      r3.stdout,
    );
    assert.ok(
      r3.stdout.includes(
        `The Callista plugin in ${theirs.plugin.root} is outside Git, so it's still changed. Install it again before you go on.`,
      ),
      r3.stdout,
    );
    assert.equal(theirs.state().review.status, "stopped");
  });

  test("a final review stops, and puts nothing back, when the branch was switched during its checks", async (t) => {
    const { git, run, state } = setup(t, {
      files: { "checks/e2e.sh": "[ -e fix.txt ] || exit 0\ngit switch -q yours\n" },
    });
    git("branch", "yours");
    const r = await run([SPEC], { plan: reviewing({}, { run: FIXES }) });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /This folder is on "yours" now/);
    assert.equal(state().review.status, "stopped");
    assert.equal(git("log", "-1", "--format=%s", "yours"), "base");
    assert.equal(git("log", "-1", "--format=%s", BRANCH), "fix: what the final review found");
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
  });

  test("final fixes that can't be put aside stop the run, and are still here", async (t) => {
    const { app, git, run, state } = setup(t);
    // Git refuses to add a repository without commits.
    const fixes = `touch broken-all && ${FIXES} && git init -q empty && echo 1 > empty/x`;
    const r = await run([SPEC], { plan: reviewing({}, { run: fixes }) });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /^Stopped at the final review\. The fixes of the final review can't be kept:\n  - All checks failed[\s\S]*Its work couldn't be saved, so it's still here, on the branch and in this folder: git add failed/m,
    );
    assert.equal(git("log", "-1", "--format=%s"), "fix: what the final review found");
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: building/m, "it isn't built with fixes that fail");
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
    assert.equal(state().review.status, "stopped");
    assert.ok(state().review.open, "the next start puts it aside first");
    assert.ok(fs.existsSync(path.join(app, "fix.txt")));
  });

  test("what a milestone left is what its last review found", async (t) => {
    // Fails once, when it checks try 1. The repair changes nothing, so the review of try 1 still holds.
    const flaky =
      "echo x >> test-results/n\n[ $(wc -l < test-results/n) -ne 2 ] || { echo flaky; exit 1; }\n";
    const report = (...findings) => ({ status: "done", summary: "x", findings });
    for (const [repair, left] of [
      [{ run: "true", report: report() }, []], // it had another look, and found nothing
      [{ run: "true", report: report("Another one."), reviewer: null }, ["An old one."]], // no review of its own
    ]) {
      const { run, state } = setup(t, { files: { "checks/e2e.sh": flaky } });
      const plan = { 1: [{ report: report("An old one.") }, repair] };
      const r = await run([SPEC], { plan });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.deepEqual(state().milestones[0].findings, left);
      assert.equal(r.sessions.at(-1).prompt.includes("An old one."), left.length > 0);
    }
  });

  // --- the report ---
  const reportOf = ({ runFiles }) => fs.readFileSync(path.join(runFiles, "report.html"), "utf8");
  /** What a reader sees of some HTML text. */
  const unescaped = (text) =>
    text.replace(
      /&(quot|#39|lt|gt|amp);/g,
      (_, e) => ({ quot: '"', "#39": "'", lt: "<", gt: ">", amp: "&" })[e],
    );
  const headings = (page) =>
    [...page.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map(
      ([, level, text]) =>
        `${level} ${text
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim()}`,
    );
  /** The part of the report under a heading, up to the next one that's as high. */
  const part = (page, heading) => {
    const start = page.search(new RegExp(`<h([2-4])\\b[^>]*>(<[^>]+>|\\s)*${heading}`));
    assert.ok(start >= 0, `no heading ${heading}`);
    const level = page[start + 2];
    const end = page.slice(start + 4).search(new RegExp(`<h[2-${level}]\\b`));
    return page.slice(start, end < 0 ? undefined : start + 4 + end);
  };
  const STOPS = {
    failed: { plan: { 1: { reviewer: null } }, first: /^Stopped at milestone 1, "Search": it isn't done\.$/ },
    "needs you": {
      plan: { 1: { report: { status: "needs you", summary: "x", question: "Which?" } } },
      first: /^Stopped at milestone 1, "Search": it needs a decision from you\.$/,
    },
    stopped: {
      plan: { 1: { run: LEFT, hangs: true } },
      first: /^Stopped at milestone 1, "Search": the run was stopped\.$/,
    },
    done: {
      plan: reviewing(),
      first:
        /^All 2 milestones of docs\/specs\/01-reading-list\.md are built and checked, on the branch build-spec\/01-reading-list, and the final review found 3 things and fixed none\.$/,
    },
  };
  for (const [ending, { plan, first }] of Object.entries(STOPS))
    test(`the report is written when the run is ${ending}, with its parts in order`, async (t) => {
      const project = setup(t);
      const ended = project.run([SPEC, "--repairs", "0"], { plan });
      if (ending === "stopped") {
        await until(() => project.sessions().length);
        ended.child.kill("SIGINT");
      }
      const r = await ended;
      assert.equal(r.status, ending === "done" ? 0 : 1, r.stdout + r.stderr);
      const page = reportOf(project);
      assert.match(page, /^<!doctype html>\n<html lang="en">/);
      assert.match(page, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
      assert.match(page, /@media \(prefers-color-scheme: dark\)/);
      assert.doesNotMatch(page, /\b(src|href)="(https?:)?\/\//, "it works offline");
      const result = /<h1>[^<]*<\/h1>\s*<p class="result">([^<]*)<\/p>/.exec(page)?.[1];
      assert.match(unescaped(result), first);
      const h2 = headings(page).filter((h) => h.startsWith("2 "));
      assert.deepEqual(h2, [
        "2 Decided for you",
        ...(ending === "done" ? [] : ["2 Why it stopped"]),
        "2 Milestones",
        "2 Model and use",
        "2 Commands",
      ]);
      assert.deepEqual(
        headings(page).filter((h) => h.startsWith("3 ")),
        ["3 1. Search", "3 2. Mark a book as read", ...(ending === "done" ? ["3 Final review"] : [])],
      );
      assert.match(
        part(page, "Model and use"),
        ending === "done" ? /The run took \d+ minutes\./ : /The run has taken \d+ minutes so far\./,
      );
      const commands = part(page, "Commands");
      if (ending === "done") {
        assert.match(commands, /git log --oneline [0-9a-f]{40}\.\.build-spec\/01-reading-list/);
        assert.doesNotMatch(commands, /To go on/);
      } else {
        assert.match(commands, /To go on from where it stopped:/);
        assert.ok(commands.includes(`node ${SCRIPT} ${SPEC} --repairs 0`), commands);
        assert.match(part(page, "Why it stopped"), /<pre>[^<]+<\/pre>/);
      }
      const link = /^Report: (file:\/\/\S+)$/m.exec(r.stdout)?.[1];
      assert.equal(link && new URL(link).pathname, path.join(project.runFiles, "report.html"));
    });

  test("nothing an agent wrote can run in the report", async (t) => {
    const project = setup(t);
    const evil = '<script>alert(1)</script><img src=x onerror="alert(2)">\u001b[2J\u0007\u0008';
    const plan = {
      1: {
        run: `${decide(`| 2 | ${evil.replace(/[\u0000-\u001f]/g, "")} | Yes. | agent (unattended) |`)} && mkdir -p test-results/screenshots && echo x > 'test-results/screenshots/a"><b onmouseover=alert(3)>-390.png' && ${COMMIT}`,
        report: { status: "done", summary: "x", findings: [evil] },
        refused: [{ input: { command: `echo '${evil}'` }, why: `echo '${evil}'` }],
      },
      review: {
        report: { summary: evil, findings: [{ severity: "nit", finding: evil, fixed: false, why: evil }] },
      },
    };
    const r = await project.run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const page = reportOf(project);
    assert.ok(
      page.includes("&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=&quot;alert(2)&quot;&gt;"),
    );
    assert.doesNotMatch(page, /<script|<img src=x|onerror="|<b onmouseover/);
    assert.ok(
      page.includes(
        '<img src="screenshots/m1/a%22%3E%3Cb%20onmouseover%3Dalert(3)%3E-390.png" alt="Milestone 1: a&quot;&gt;&lt;b onmouseover=alert(3)&gt; at 390 pixels wide"',
      ),
    );
    assert.doesNotMatch(page, /[\u0000-\u0008\u000b-\u001f]/, "no control characters");
    assert.match(
      page,
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; /,
      "and nothing would run if it could",
    );
    for (const where of ["Decided for you", "1. Search", "Final review"])
      assert.ok(part(page, where).includes("&lt;script&gt;"), where);
  });

  test("the report has each milestone's checks, warnings, findings left and screenshots, which the next one can't overwrite", async (t) => {
    const project = setup(t, {
      files: {
        "tests/app.test.ts": js('test("adds", () => {});'),
        "test-results/screenshots/old-390.png": "old",
      },
      commands: { Build: "none" },
    });
    const { run, runFiles, state } = project;
    const shots = "mkdir -p test-results/screenshots && cd test-results/screenshots";
    const plan = {
      1: {
        run: `(${shots} && printf one > list-390.png && printf x > notes.txt && ln -s ../../m1.txt link-390.png) && echo 1 > m1.txt && ${COMMIT}`,
        report: { status: "done", summary: "x", findings: ["Should-fix: the list flickers."] },
      },
      2: {
        run: `(${shots} && printf second > list-390.png && mkdir -p forms && printf form > forms/new-1280.png) && git rm -q tests/app.test.ts && echo 2 > m2.txt && git add -A && git commit -qm two`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [one, two] = state().milestones;
    assert.deepEqual(
      [one.screenshots, two.screenshots],
      [["list-390.png"], ["forms/new-1280.png", "list-390.png"]],
    );
    const kept = (f) => fs.readFileSync(path.join(runFiles, "screenshots", f), "utf8");
    assert.deepEqual(
      [kept("m1/list-390.png"), kept("m2/list-390.png"), kept("m2/forms/new-1280.png")],
      ["one", "second", "form"],
    );
    assert.ok(
      !fs.existsSync(path.join(runFiles, "screenshots/m1/old-390.png")),
      "it was there before the run",
    );

    const page = reportOf(project);
    const [first, second] = [part(page, "1. Search"), part(page, "2. Mark a book as read")];
    assert.match(
      first,
      /<img src="screenshots\/m1\/list-390\.png" alt="Milestone 1: list at 390 pixels wide"/,
    );
    assert.doesNotMatch(first, /m2\//);
    assert.match(
      second,
      /<img src="screenshots\/m2\/forms\/new-1280\.png" alt="Milestone 2: forms\/new at 1280 pixels wide"/,
    );
    assert.match(first, /Should-fix: the list flickers\./);
    assert.match(first, /All checks[\s\S]*sh checks\/all\.sh/);
    assert.match(first, /Build[^<]*<\/[^>]+>[^<]*this project has none/);
    assert.match(second, /Tests that are gone, or have another name: &quot;adds&quot;/);
    assert.doesNotMatch(first, /Tests that are gone/);
  });

  test("the report says which model ran and what each session used", async (t) => {
    const project = setup(t);
    const used = {
      duration_ms: 125_000,
      num_turns: 9,
      total_cost_usd: 1.5,
      usage: { input_tokens: 1000, cache_read_input_tokens: 2_000_000, output_tokens: 3000 },
    };
    const plan = { 1: { used }, 2: [{ reviewer: null }, {}] };
    const r = await project.run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const use = part(reportOf(project), "Model and use");
    assert.match(use, new RegExp(`<code>${MODEL}</code>`));
    assert.match(
      use,
      codex
        ? /What each session used, as its agent says it did\. Codex doesn't say what a session costs\.</
        : /What each session used, as its agent says it did\. Claude Code's cost is at the API's list prices, also when you pay for a subscription\.</,
    );
    const rows = [...use.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
      [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) => cell),
    );
    // Codex's subagents have records of their own, with what they used. The reviewer there used 1,000 and 5.
    assert.deepEqual(
      rows,
      codex
        ? [
            ["Session", "Time", "Tokens in", "Tokens out", "Cost"],
            ["Milestone 1, try 1", "2.1 min", "2M", "3K", "not known"],
            ["Milestone 2, try 1", "0 min", "20.1K", "143", "not known"],
            ["Milestone 2, try 2", "0 min", "21.1K", "148", "not known"],
            ["Final review, try 1", "0 min", "21.1K", "148", "not known"],
            ["All of it", "2.2 min", "2.1M", "3.4K", "not known"],
          ]
        : [
            ["Session", "Time", "Tokens in", "Tokens out", "Cost"],
            ["Milestone 1, try 1", "2.1 min", "2M", "3K", "$1.50"],
            ["Milestone 2, try 1", "0 min", "20.1K", "143", "$0.08"],
            ["Milestone 2, try 2", "0 min", "20.1K", "143", "$0.08"],
            ["Final review, try 1", "0 min", "20.1K", "143", "$0.08"],
            ["All of it", "2.2 min", "2.1M", "3.4K", "$1.75"],
          ],
    );
  });

  only("codex")("a Codex session that doesn't say how long it took still has what it used", async (t) => {
    const project = setup(t);
    const usage = { input_tokens: 1000, output_tokens: 10 };
    const r = await project.run([SPEC], { plan: { 1: { used: { usage } } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const use = part(reportOf(project), "Model and use");
    assert.ok(
      use.includes("<td>Milestone 1, try 1</td><td>not known</td><td>2K</td><td>15</td><td>not known</td>"),
      use,
    );
    assert.match(use, /<tr><td>All that's known<\/td><td>0 min<\/td><td>44\.3K<\/td>/);
  });

  test("a session the report knows nothing about says so: cut off, without numbers, or with its record gone", async (t) => {
    const project = setup(t);
    const ended = project.run([SPEC], { plan: { 1: { run: LEFT, hangs: true } } });
    await until(() => project.sessions().length);
    ended.child.kill("SIGINT");
    assert.equal((await ended).status, 1);
    const unknown = (n) =>
      `<td>Milestone 1, try ${n}</td><td colspan="4">Not known: its record doesn't say.</td>`;
    assert.ok(part(reportOf(project), "Model and use").includes(unknown(1)));
    fs.rmSync(path.join(project.runFiles, "logs/m1-try1.jsonl"));
    const r = await project.run([SPEC], { plan: { 1: { used: {} } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const use = part(reportOf(project), "Model and use");
    assert.ok(use.includes(unknown(1)) && use.includes(unknown(2)), use);
    // With Codex, a reviewer's own record says what it used too.
    assert.match(
      use,
      new RegExp(`<td>Milestone 2, try 1</td><td>0 min</td><td>${codex ? "21\\.1K" : "20\\.1K"}</td>`),
    );
    assert.match(
      use,
      new RegExp(`<tr><td>All that's known</td><td>0 min</td><td>${codex ? "42\\.3K" : "40\\.3K"}</td>`),
      "of milestone 2 and the review",
    );
  });

  test("a milestone that isn't done keeps its screenshots too, and a later start replaces them", async (t) => {
    const shoot = (...names) =>
      `mkdir -p test-results/screenshots && for f in ${names.join(" ")}; do echo "$f" > test-results/screenshots/$f; done`;
    for (const how of ["failed", "stopped"]) {
      const project = setup(t);
      const { run, runFiles, sessions, state } = project;
      const plan = {
        1: { run: `${shoot("a-390.png", "b-390.png")} && ${LEFT}`, reviewer: null, hangs: how === "stopped" },
      };
      const ended = run([SPEC, "--repairs", "0"], { plan });
      if (how === "stopped") {
        await until(() => sessions().length);
        ended.child.kill("SIGINT");
      }
      assert.equal((await ended).status, 1);
      assert.deepEqual(state().milestones[0].screenshots, ["a-390.png", "b-390.png"], how);
      assert.match(part(reportOf(project), "1. Search"), /<img src="screenshots\/m1\/b-390\.png"/);
      const r = await run([SPEC], {
        plan: { 1: { run: `${shoot("c-390.png")} && echo 1 > m1.txt && ${COMMIT}` } },
      });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.deepEqual(state().milestones[0].screenshots, ["c-390.png"]);
      assert.deepEqual(
        fs.readdirSync(path.join(runFiles, "screenshots/m1")),
        ["c-390.png"],
        "the earlier ones are gone",
      );
    }
  });

  test("screenshots behind a link aren't kept, and a folder that can't be read doesn't stop the run", async (t) => {
    const { app, run, state } = setup(t);
    const locked = path.join(app, "test-results/screenshots/locked");
    t.after(() => fs.existsSync(locked) && fs.chmodSync(locked, 0o755));
    const plan = {
      1: {
        run: `mkdir -p elsewhere ${locked} && echo x > elsewhere/a-390.png && ln -s ../../elsewhere test-results/screenshots/pics && echo x > test-results/screenshots/b-390.png && chmod 000 ${locked} && echo 1 > m1.txt && ${COMMIT}`,
      },
      2: {
        run: `chmod 755 ${locked} && rm -rf test-results/screenshots && ln -s ../elsewhere test-results/screenshots && echo 2 > m2.txt && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [one, two] = state().milestones;
    assert.deepEqual([one.screenshots, two.screenshots], [["b-390.png"], []]);
    assert.ok(!one.warnings.some((w) => w.includes("couldn't be kept")), one.warnings);

    // The checks before the run made test-results, so it's moved first.
    const linked = setup(t, { files: { ".gitignore": "test-results/\nelsewhere/\n" } });
    const there =
      "mkdir -p elsewhere/screenshots && echo x > elsewhere/screenshots/c-390.png && mv test-results/ran elsewhere/ && rm -rf test-results && ln -s elsewhere test-results";
    const r2 = await linked.run([SPEC], { plan: { 1: { run: `${there} && echo 1 > m1.txt && ${COMMIT}` } } });
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.ok(fs.lstatSync(path.join(linked.app, "test-results")).isSymbolicLink());
    assert.deepEqual(linked.state().milestones[0].screenshots, [], "nor when test-results is a link");
  });

  test("screenshots that can't be kept are a warning, and the report that can't be written is told", async (t) => {
    const project = setup(t);
    const { run, runFiles, state } = project;
    // Where they would go is a file, and so is where the report would be written first.
    fs.mkdirSync(runFiles, { recursive: true });
    fs.writeFileSync(path.join(runFiles, "screenshots"), "");
    fs.mkdirSync(path.join(runFiles, "report.html.new"));
    const plan = {
      1: {
        run: `mkdir -p test-results/screenshots && echo x > test-results/screenshots/a.png && echo 1 > m1.txt && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(state().milestones[0].warnings[0], /^Its screenshots couldn't be kept: /);
    assert.match(r.stdout, /\nThe report couldn't be written: [^\n]+\n$/);
    assert.equal(state().stopped, null, "the run ends all the same");
  });

  test("what the final review decided, and wasn't allowed to do, is told too", async (t) => {
    const project = setup(t);
    const review = {
      run: `${decide("| 2 | Which word? | Read. | agent (unattended) |")} && ${FIXES}`,
      refused: [{ input: { command: "npm run dev" }, why: "This command requires approval" }],
    };
    const line = codex
      ? '\\.codex/rules/project\\.rules:\\n  npm run dev\\n      prefix_rule\\(pattern = \\["npm", "run", "dev"\\], decision = "allow"\\)'
      : '"allow" in \\.claude/settings\\.json:\\n  npm run dev\\n      "Bash\\(npm run dev\\)"';
    const r = await project.run([SPEC], { plan: { review } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(project.state().review.decisions, [{ question: "Which word?", decision: "Read." }]);
    assert.match(
      r.stdout,
      /\nDecided for you, because the spec didn't settle it:\n  - Final review: Which word\? Read\.\n/,
    );
    assert.match(
      r.stdout,
      new RegExp(`\\nRefused in the final review\\. To allow one, add its line to ${line}`),
    );
    const page = reportOf(project);
    assert.match(part(page, "Decided for you"), /Final review: Which word\? Read\./);
    assert.match(part(page, "Final review"), /<h4>Refused<\/h4>[\s\S]*npm run dev/);
  });

  test("the final review's warnings and screenshots are kept too", async (t) => {
    const project = setup(t, { files: { "tests/app.test.ts": js('test("adds", () => {});') } });
    const { run, runFiles, state } = project;
    const shoot = "mkdir -p test-results/screenshots && echo x > test-results/screenshots/all-390.png";
    const r = await run([SPEC], {
      plan: reviewing({}, { run: `${shoot} && git rm -q tests/app.test.ts && ${FIXES}` }),
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { review } = state();
    assert.equal(review.status, "done");
    assert.deepEqual(review.warnings, ['Tests that are gone, or have another name: "adds".']);
    assert.match(
      r.stdout,
      /\n  ✓    Final review: 1 fixed, 2 left\n      ! Tests that are gone, or have another name: "adds"\.\n/,
    );
    assert.deepEqual(review.screenshots, ["all-390.png"]);
    assert.equal(fs.readFileSync(path.join(runFiles, "screenshots/review/all-390.png"), "utf8"), "x\n");
    const page = part(reportOf(project), "Final review");
    assert.match(page, /<h4>Warnings<\/h4><ul><li>Tests that are gone/);
    assert.match(
      page,
      /<img src="screenshots\/review\/all-390\.png" alt="Final review: all at 390 pixels wide"/,
    );
  });

  test("what the final reviewer is told is cut short, so that it fits on the command line", async (t) => {
    const findings = Array.from({ length: 45 }, (_, i) => `Finding ${i + 1}: ${"x".repeat(600)}`);
    const r = await setup(t).run([SPEC], {
      plan: { 1: { report: { status: "done", summary: "x", findings } } },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { prompt } = r.sessions.at(-1);
    const told = prompt
      .split("\n")
      .filter((line) => line.startsWith("  - Milestone 1, left by its session: "));
    assert.equal(told.length, 40);
    for (const line of told) assert.ok(line.length === "  - ".length + 501 && line.endsWith("…"), line);
    assert.match(prompt, /\n  - And 5 more, in \S+\/state\.json(\n|$)/);
  });

  test("the terminal links to the report, also when the spec is already built", async (t) => {
    const project = setup(t);
    const link = `Report: ${pathToFileURL(path.join(project.runFiles, "report.html")).href}`;
    const r = await project.run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(r.stdout.trimEnd().endsWith(link), r.stdout);
    const again = await project.run();
    assert.match(again.stdout, /is already built, on the branch/);
    assert.ok(again.stdout.includes(link), again.stdout);
  });

  // --- sessions that hang, and stopping ---
  /** True once this process has ended, or false after 50 seconds. */
  const gone = (pid) =>
    until(() => {
      try {
        return !process.kill(pid, 0);
      } catch {
        return true;
      }
    }).catch(() => false);

  test("a session that gave its report but left something running is ended, with what it left", async (t) => {
    const r = await setup(t).run([SPEC], { plan: { 1: { background: true } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.sessions.length, 3);
    assert.ok(await gone(r.sessions[0].server), "the server it started is still there");
  });

  /**
   * What a session may leave behind when the command that started it has ended, so nothing says whose it is any more. On a
   * Mac, ps doesn't show the variables of a system program such as sleep, nor of one that renamed itself, as npm does.
   */
  const ORPHANS = {
    "one that's under nothing any more": `"$NODE" -e 'setTimeout(() => {}, 60000)' & echo $! > ../orphan-1`,
    "one that renamed itself": `"$NODE" -e 'process.title = "npm"; require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" }); setTimeout(() => {}, 60000)' & echo $! > ../orphan-2; sleep 0.3`,
    "a system program": "sleep 60 & echo $! > ../orphan-3; sleep 2.5",
    "one that doesn't listen": `sh -c 'trap "" TERM; echo $$ > ../orphan-4; while :; do "$NODE" -e "setTimeout(() => {}, 1000)"; done' & sleep 0.3`,
  };
  const leaves = Object.values(ORPHANS);
  const NODE = process.execPath;
  const orphansGone = async (app) => {
    for (const [i, what] of Object.keys(ORPHANS).entries()) {
      const pid = Number(fs.readFileSync(path.join(app, `../orphan-${i + 1}`), "utf8"));
      assert.ok(pid > 1 && (await gone(pid)), `${what} is still there`);
    }
  };

  test("what a session leaves behind is ended before its work is checked, wherever it has gone", async (t) => {
    // The check would see it: another server that's still there may be what the browser tests look at.
    const e2e =
      '[ ! -e m1.txt ] || for f in ../orphan-*; do ! kill -0 $(cat $f) 2>/dev/null || { echo "$f is there"; exit 1; }; done\n';
    const { app, run } = setup(t, { files: { "checks/e2e.sh": e2e } });
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { leaves } }, NODE });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    await orphansGone(app);
  });

  test("what it doesn't own is left alone", async (t) => {
    const { app, run } = setup(t);
    const mine = spawn("sh", ["-c", "sleep 60 & echo $! > ../mine; wait"], { cwd: app, detached: true });
    t.after(() => process.kill(-mine.pid, "SIGKILL"));
    await until(() => fs.existsSync(path.join(app, "../mine")));
    assert.equal((await run([SPEC], { plan: { 1: { leaves: [leaves[0]] } }, NODE })).status, 0);
    for (const pid of [mine.pid, Number(fs.readFileSync(path.join(app, "../mine"), "utf8"))])
      assert.ok(process.kill(pid, 0));
  });

  test("the number of a process group that's gone may become someone else's", async (t) => {
    const { bin, env, run } = setup(t);
    const mine = spawn("sleep", ["60"], { detached: true });
    t.after(() => mine.kill());
    // After the second session, ps says that this one is in the group that the first session had.
    const first = `sed -n '1s/.*"pid":\\([0-9]*\\).*/\\1/p' "${env.SEEN}"`;
    const reuse = `awk -v g="$(${first})" '$1 == ${mine.pid} { $3 = g } { print }'`;
    fs.writeFileSync(
      path.join(bin, "ps"),
      `#!/bin/sh\nif [ "$(sed -n 2p "${env.SEEN}" 2>/dev/null)" ]; then /bin/ps "$@" | ${reuse}; else /bin/ps "$@"; fi\n`,
      { mode: 0o755 },
    );
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(mine.signalCode, null);
    assert.ok(process.kill(mine.pid, 0));
  });

  test("a process that can't be ended doesn't hold up the run for good", async (t) => {
    const { app, bin, env, run } = setup(t);
    // From the first session on, there's one with its variable that no signal gets to.
    const mark = `$(sed -n '1s/.*"mark":"\\([^"]*\\)".*/\\1/p' "${env.SEEN}" 2>/dev/null)`;
    const stuck = `m="${mark}"; [ -z "$m" ] || { echo "99999999 1 99999999 U node BUILD_SPEC_RUN=$m"; echo x >> ../stuck; }`;
    fs.writeFileSync(path.join(bin, "ps"), `#!/bin/sh\n${stuck}\n/bin/ps "$@"\n`, { mode: 0o755 });
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.existsSync(path.join(app, "../stuck")));
  });

  test("finds what a session left in a folder with any name, whatever the language of the terminal", async (t) => {
    const { app, run } = setup(t, { folder: "José's app 🙂" });
    const r = await run([SPEC], { plan: { 1: { leaves: [leaves[0]] } }, NODE, LC_ALL: "C" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(await gone(Number(fs.readFileSync(path.join(app, "../orphan-1"), "utf8"))));
  });

  test("a session over its time limit is stopped with everything it started, and a repair goes on from its work", async (t) => {
    const { app, git, run, state } = setup(t);
    const plan = {
      1: [
        { run: "echo half > half.txt", leaves, background: true, hangs: true },
        { run: `echo 1 > m1.txt && ${COMMIT}` },
      ],
    };
    const r = await run([SPEC, "--session-minutes", "12"], { plan, NODE });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, repair, next] = r.sessions;
    assert.ok(next, "and the next milestone");
    await orphansGone(app);
    for (const pid of [first.pid, first.server]) assert.ok(await gone(pid));
    assert.match(repair.prompt, /\n  - The session was stopped after 12 minutes, before it was done\.\n/);
    assert.doesNotMatch(repair.prompt, /without a report/);
    assert.equal(git("show", "HEAD:half.txt"), "half");
    assert.equal(state().milestones[0].tries, 2);
  });

  test("every try that takes too long counts, also one that had reported and then went on", async (t) => {
    const { run, state } = setup(t);
    const plan = { 1: [{ hangs: true }, { changesItsMind: true }] };
    // It reports at once, says more after 0.4 seconds, and would take its report back after 3.4.
    const r = await run([SPEC, "--repairs", "1", "--session-minutes", "0.5"], {
      plan,
      BUILD_SPEC_MINUTE_MS: "4000",
    });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.sessions.length, 2);
    const [m] = state().milestones;
    assert.deepEqual([m.status, m.tries], ["failed", 2]);
    assert.deepEqual(m.problems, [
      "The session was stopped after 0.5 minutes, before it was done.",
      "All of this work needs the reviewer subagent. If one had finished, what it found is lost with that session.",
    ]);
  });

  test("a report doesn't count when the session went on after it and then ended", async (t) => {
    const { run, state } = setup(t);
    const plan = { 1: { goesOn: true, stderr: "Out of memory" } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(state().milestones[0].problems[0], "The session ended without a report. Out of memory");
  });

  test("a session that had reported and only left something running counts, also when its time is over", async (t) => {
    const args = [SPEC, "--repairs", "0", "--session-minutes", "0.5"];
    const r = await setup(t).run(args, { plan: { 1: { background: true } }, BUILD_SPEC_MINUTE_MS: "4000" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test("a check that hangs is stopped after 30 minutes, and has failed", async (t) => {
    // Asked to end, it does so without an error, as programs that clean up first often do.
    const hangs =
      "[ ! -e m1.txt ] || { trap 'exit 0' TERM; echo waiting for a port; sleep 60 & echo $! > ../in-check; wait; }\n";
    const { app, run } = setup(t, { files: { "checks/build.sh": hangs } });
    const args = [SPEC, "--repairs", "0", "--session-minutes", "1000", "--hours", "1000"];
    const r = await run(args, { BUILD_SPEC_MINUTE_MS: "50" });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /\n  - Build was stopped after 30 minutes \(sh checks\/build\.sh\)\. All of its output: \S+\n    waiting for a port\n/,
    );
    assert.ok(await gone(Number(fs.readFileSync(path.join(app, "../in-check"), "utf8"))));
  });

  test("a session that's quiet for long, without a report, is left to work", async (t) => {
    const plan = { 1: { run: `sleep 1.5 && echo 1 > m1.txt && ${COMMIT}` } };
    const args = [SPEC, "--session-minutes", "1000", "--hours", "1000"];
    const r = await setup(t).run(args, { plan, BUILD_SPEC_MINUTE_MS: "50" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /milestone 1 of 2: still building, \d+0 min \(try 1\)\n[\s\S]*still building, \d+0 min \(try 1\)/,
    );
  });

  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    test(`${signal} stops the session and what it started, and says where the run is`, async (t) => {
      const { app, git, run, runFiles, sessions, state } = setup(t);
      const plan = { 1: { run: LEFT, leaves, background: true, hangs: true } };
      const ended = run([SPEC], { plan, NODE });
      await until(() => sessions().length);
      ended.child.kill(signal);
      const r = await ended;
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /Stopped at milestone 1, "Search"\. It was stopped from outside/);
      assert.equal(state().milestones[0].status, "stopped");
      assert.ok(await gone(r.sessions[0].pid), "the session");
      assert.ok(await gone(r.sessions[0].server), "the server it started");
      await orphansGone(app);
      assert.equal(git("status", "--porcelain"), "");
      assert.equal(git("rev-parse", "HEAD"), state().milestones[0].from);
      assert.deepEqual(
        [git("show", `${FAILED}:half.txt`), git("show", `${FAILED}:more.txt`)],
        ["half", "more"],
      );
      assert.match(r.stdout, new RegExp(`Its work is on the branch ${FAILED}\\.`));
      assert.equal((await run()).status, 0, "and it can go on");
      assert.deepEqual(fs.readdirSync(path.join(runFiles, "../locks")), []);
    });

  test("pressing Ctrl+C again and again doesn't keep it from cleaning up", async (t) => {
    const { app, git, run, sessions, state } = setup(t);
    const plan = { 1: { run: LEFT, leaves: [leaves[0], leaves[3]], hangs: true } };
    // In a terminal, everything that belongs to the command gets it, and not only the script.
    const ended = run([SPEC], { plan, NODE, BUILD_SPEC_MINUTE_MS: "6000", detached: true });
    await until(() => sessions().length);
    const press = setInterval(() => {
      try {
        process.kill(-ended.child.pid, "SIGINT");
      } catch {} // it has ended
    }, 5);
    const r = await ended;
    clearInterval(press);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    for (const n of [1, 4])
      assert.ok(await gone(Number(fs.readFileSync(path.join(app, `../orphan-${n}`), "utf8"))));
    assert.equal(state().milestones[0].side, FAILED, r.stdout);
    assert.equal(state().milestones[0].open, undefined);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    assert.equal(git("status", "--porcelain"), "");
  });

  test("a command that Ctrl+C ended before it had begun is run again", async (t) => {
    const { app, bin, git, run, sessions, state } = setup(t);
    // A signal to our group gets to a new process before it has a group of its own: in 63 of 8761 with one every 2 ms
    // (seen on a Mac on 2026-12-25). Here that happens once to each command that's needed to clean up.
    for (const command of ["git", "ps", "mv"]) {
      const real = execFileSync("sh", ["-c", `command -v ${command}`], { encoding: "utf8" }).trim();
      const once = `[ -e ../pressed ] && mkdir "../${command}-\${1##*/}" 2>/dev/null && kill -INT $$`;
      fs.writeFileSync(path.join(bin, command), `#!/bin/sh\n${once}\nexec ${real} "$@"\n`, { mode: 0o755 });
    }
    const makes = "echo sub/ > .gitignore && mkdir sub && echo 1 > sub/a.txt"; // for mv: Git doesn't take that
    const ended = run([SPEC], {
      plan: { 1: { run: `${LEFT} && ${makes}`, leaves: [leaves[0]], hangs: true } },
      NODE,
    });
    await until(() => sessions().length);
    fs.writeFileSync(path.join(app, "../pressed"), "");
    ended.child.kill("SIGINT");
    const r = await ended;
    assert.match(
      r.stdout,
      /It was stopped from outside\.\n\nIts work is on the branch \S+-failed\. \S+ is back at/,
    );
    assert.ok(await gone(Number(fs.readFileSync(path.join(app, "../orphan-1"), "utf8"))));
    assert.equal(state().milestones[0].open, undefined);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    assert.equal(git("status", "--porcelain"), "");
    const hit = fs.readdirSync(path.join(app, "..")).filter((f) => /^(git|ps|mv)-/.test(f));
    for (const f of ["git-branch", "git--c", "git-commit-tree", "ps-xeww"])
      assert.ok(hit.includes(f), `${f}: ${hit}`);
    assert.ok(
      hit.some((f) => f.startsWith("mv-")),
      hit.join(),
    );
  });

  test("Git gets to finish what it's doing when a session is stopped, so its work can be kept", async (t) => {
    const { app, git, run, sessions } = setup(t);
    const busy = `"$NODE" -e 'let asked = 0; process.on("SIGTERM", () => { if (asked++) process.exit(); setTimeout(() => { fs.rmSync(".git/index.lock"); process.exit(); }, 300); }); fs.writeFileSync(".git/index.lock", ""); setTimeout(() => {}, 60000)' & while [ ! -e .git/index.lock ]; do sleep 0.05; done`;
    const plan = { 1: { run: LEFT, leaves: [busy], hangs: true } };
    const ended = run([SPEC], { plan, NODE, BUILD_SPEC_MINUTE_MS: "24000" });
    await until(() => sessions().length);
    ended.child.kill("SIGINT");
    const r = await ended;
    assert.doesNotMatch(r.stdout, /couldn't be saved/);
    assert.equal(git("show", `${FAILED}:more.txt`), "more");
    assert.ok(!fs.existsSync(path.join(app, ".git/index.lock")));
  });

  test("stopping takes no longer than what's running needs", async (t) => {
    const { run, sessions } = setup(t);
    // It would get 10 seconds here to end by itself, and then 10 more.
    const ended = run([SPEC], {
      plan: { 1: { hangs: true, background: true } },
      BUILD_SPEC_MINUTE_MS: "120000",
    });
    await until(() => sessions().length);
    const since = Date.now();
    ended.child.kill("SIGINT");
    await ended;
    assert.ok(Date.now() - since < 9000, `${Date.now() - since} ms`);
  });

  for (const [what, ps] of [
    ["there's no ps", null],
    ["ps doesn't know our options", OTHER_PS],
  ])
    test(`where ${what}, it still stops the session, with what's in its process group`, async (t) => {
      const { app, bin, run, sessions } = setup(t);
      for (const c of ["git", "mkdir", "sleep", "sh"])
        fs.symlinkSync(
          execFileSync("sh", ["-c", `command -v ${c}`], { encoding: "utf8" }).trim(),
          path.join(bin, c),
        );
      fs.symlinkSync(process.execPath, path.join(bin, "node"));
      // The stand-in itself asks ps for its group, so it gets one that only knows that question.
      fs.writeFileSync(path.join(bin, "ps"), '#!/bin/sh\n[ "$1" = "-o" ] && echo 1\n', { mode: 0o755 });
      const plan = { 1: { run: "sleep 60 & echo $! > ../in-group", hangs: true } };
      const ended = run([SPEC], { plan, PATH: bin });
      await until(() => sessions().length);
      if (ps) fs.writeFileSync(path.join(bin, "ps"), ps, { mode: 0o755 });
      else fs.rmSync(path.join(bin, "ps"));
      ended.child.kill("SIGTERM");
      const r = await ended;
      assert.equal(r.status, 1, r.stderr);
      assert.ok(await gone(r.sessions[0].pid));
      assert.ok(await gone(Number(fs.readFileSync(path.join(app, "../in-group"), "utf8"))));
    });

  test("stopping it during the first checks stops those too, and nothing has started", async (t) => {
    const project = setup(t, {
      files: { "checks/all.sh": "mkdir -p test-results; sleep 60 &\necho $! > test-results/ran\nwait\n" },
    });
    const before = snapshot(project);
    const ended = project.run();
    await until(() => project.ran()[0]);
    ended.child.kill("SIGINT");
    const r = await ended;
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Not started\. It was stopped/);
    unchanged(project, before, r);
    assert.ok(await gone(Number(project.ran()[0])), "the check's own process");
  });

  test("keeps the computer awake for as long as it runs, where that's possible", async (t) => {
    const { app, bin, run } = setup(t);
    const awake = path.join(app, "../awake");
    fs.writeFileSync(path.join(bin, "caffeinate"), `#!/bin/sh\necho "$@" > ${awake}\n`, { mode: 0o755 });
    const ended = run();
    assert.equal((await ended).status, 0);
    // -i: not to sleep when nobody touches it. -w: until this process is gone, however it ends.
    assert.equal(fs.readFileSync(awake, "utf8"), `-i -w ${ended.child.pid}\n`);
  });

  only("claude")("what you forbid yourself stays forbidden", async (t) => {
    const ignored = { ".gitignore": "test-results/\n.claude/settings.local.json\n" };
    const { env, run, write } = setup(t, { files: ignored });
    const rules = (...deny) => JSON.stringify({ permissions: { deny, allow: ["Bash(rm:*)"] } });
    write("../home/.claude/settings.json", rules("Read(~/.ssh/**)"));
    write(".claude/settings.local.json", rules("Bash(curl:*)"));
    assert.ok(fs.existsSync(path.join(env.HOME, ".claude/settings.json")));
    const [{ args }] = (await run()).sessions;
    const at = args.indexOf("--disallowedTools");
    assert.deepEqual(args.slice(at + 1, at + 3), ["Bash(curl:*)", "Read(~/.ssh/**)"]);
    assert.ok(!args.includes("Bash(rm:*)"), "what you allow yourself isn't allowed here");
  });

  only("claude")("uses the model you normally use, and --model changes it", async (t) => {
    const { app, env, run, write } = setup(t, {
      files: { ".gitignore": "test-results/\n.claude/settings.local.json\n" },
    });
    const model = async (args = [], more) => {
      for (const f of ["../seen.jsonl", ".git/build-spec"])
        fs.rmSync(path.join(app, f), { recursive: true, force: true });
      execFileSync("git", ["switch", "-q", "main"], { cwd: app });
      spawnSync("git", ["branch", "-qD", BRANCH], { cwd: app });
      const { sessions } = await run([SPEC, "--repairs", "0", ...args], {
        plan: { 1: { reviewer: null } },
        ...more,
      });
      const [{ args: seen }] = sessions;
      return seen.includes("--model") ? seen[seen.indexOf("--model") + 1] : null;
    };
    const settings = (folder, name) => {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "settings.json"), JSON.stringify({ model: name }));
    };
    assert.equal(await model(), null);
    settings(path.join(env.HOME, ".claude"), "yours");
    assert.equal(await model(), "yours");
    settings(path.join(app, "../config"), "configured");
    assert.equal(await model([], { CLAUDE_CONFIG_DIR: path.join(app, "../config") }), "configured");
    write(".claude/settings.local.json", '{ "model": "here" }');
    assert.equal(await model(), "here");
    assert.equal(await model([], { ANTHROPIC_MODEL: "from-env" }), "from-env");
    assert.equal(await model(["--model", "haiku"], { ANTHROPIC_MODEL: "from-env" }), "haiku");
  });

  // Codex's own config.toml isn't loaded for a session, since it may allow more. A profile's model is for that profile.
  only("codex")("uses the model you normally use in Codex, and --model changes it", async (t) => {
    const { app, run, write } = setup(t);
    const model = async (args = [], more) => {
      for (const f of ["../seen.jsonl", ".git/build-spec"])
        fs.rmSync(path.join(app, f), { recursive: true, force: true });
      execFileSync("git", ["switch", "-q", "main"], { cwd: app });
      spawnSync("git", ["branch", "-qD", BRANCH], { cwd: app });
      const { sessions } = await run([SPEC, "--repairs", "0", ...args], {
        plan: { 1: { reviewer: null } },
        ...more,
      });
      const [{ args: seen }] = sessions;
      return seen.includes("--model") ? seen[seen.indexOf("--model") + 1] : null;
    };
    assert.equal(await model(), null);
    write(
      "../home/.codex/config.toml",
      'approval_policy = "never"\nmodel = "yours"\n\n[profiles.fast]\nmodel = "not this"\n',
    );
    assert.equal(await model(), "yours");
    write("../home/.codex/config.toml", '[profiles.fast]\nmodel = "not this"\n');
    assert.equal(await model(), null, "only a profile has one");
    write("../codex/config.toml", "model = 'configured'\n");
    assert.equal(await model([], { CODEX_HOME: path.join(app, "../codex") }), "configured");
    assert.equal(await model(["--model", "mini"], { CODEX_HOME: path.join(app, "../codex") }), "mini");
  });

  // Codex loads your own rules whatever it's told, also with --ignore-user-config (seen in 0.180.0 on 2026-12-26).
  only("codex")(
    "doesn't start while your own Codex rules allow commands, and rules that only ask or forbid are fine",
    async (t) => {
      const asks = [
        '# prefix_rule(pattern = ["rm"])',
        'prefix_rule(pattern = ["git", "push"], decision = "prompt")',
        'prefix_rule(\n  pattern = ["curl"],\n  decision = "forbidden",\n  justification = "no network :)",\n)',
        'network_rule(host = "example.com", protocol = "https", decision = "deny")',
      ].join("\n");
      const fine = setup(t);
      fine.write("../home/.codex/rules/mine.rules", `${asks}\n`);
      const r = await fine.run();
      assert.equal(r.status, 0, r.stdout + r.stderr);

      const project = setup(t);
      // A rule allows unless it says otherwise, and may be anywhere in the file (seen in 0.180.0).
      const allows = [
        'prefix_rule(pattern = ["npm", "publish"])',
        'prefix_rule(pattern = ["rm"], decision = "allow")',
        '[prefix_rule(pattern = [c]) for c in ["ls", "cat"]]',
        'network_rule(host = "example.com", protocol = "https", decision = "allow")',
      ].join("\n");
      project.write("../home/.codex/rules/mine.rules", `${asks}\n${allows}\n`);
      project.write("../home/.codex/rules/notes.txt", 'prefix_rule(pattern = ["ls"])\n');
      const yours = path.join(project.env.HOME, ".codex/rules");
      const r2 = await refuses(
        project,
        /Your own Codex rules allow something, and every session would get that: a command outside Codex's sandbox, or a host on the network\./,
      );
      const at = (line) => `\n  ${path.join(yours, "mine.rules")}: ${line}`;
      assert.ok(r2.stderr.includes(`move these out of ${yours} until the run is over:`), r2.stderr);
      assert.ok(
        r2.stderr.endsWith(
          `${allows
            .split("\n")
            .map((line) => at(line.replace(/^\[| for .*$/g, "")))
            .join("")}\n`,
        ),
        r2.stderr,
      );
      const elsewhere = path.join(project.app, "../codex");
      assert.equal((await project.run([SPEC], { CODEX_HOME: elsewhere })).status, 0, "they're in CODEX_HOME");
    },
  );

  // Its sandbox has no network, and a rule that allows a command runs it outside (seen in 0.180.0 on 2026-12-26).
  only("codex")(
    "doesn't start without a rule that lets each approved package be installed, and gives the rules",
    async (t) => {
      const rules = [
        'prefix_rule(pattern = ["npm", "install", ["zod", "other"]], decision = "allow")',
        'prefix_rule(pattern = ["npm", "install", "-D", "zod"])',
        'prefix_rule(pattern = ["npm", "install", "@scope/ok"], decision = "allow")',
        'prefix_rule(pattern = ["npm", "install", "@scope"], decision = "prompt")',
        'prefix_rule(pattern = ["npm", "install", "@scope/ok"], decision = "prompt")',
      ];
      const project = setup(t, {
        ...PACKAGES,
        files: { ...PACKAGES.files, ".codex/rules/project.rules": `${rules.join("\n")}\n` },
      });
      const r = await refuses(
        project,
        /Codex can install an approved package only when a rule lets its command out of the sandbox, which has no network\. Add these to \.codex\/rules\/project\.rules, and commit them\./,
      );
      assert.ok(
        r.stderr.endsWith(
          '\n  prefix_rule(pattern = ["npm", "install", "@scope/ok"], decision = "allow")\n  prefix_rule(pattern = ["npm", "install", "-D", "@scope/ok"], decision = "allow")\n',
        ),
        r.stderr,
      );
      project.write(
        ".codex/rules/project.rules",
        `${rules.slice(0, 3).join("\n")}\nprefix_rule(pattern = ["npm", "install", "-D", "@scope/ok"])\n`,
      );
      project.git("commit", "-qam", "rules");
      const r2 = await project.run();
      assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    },
  );

  only("codex")("a run goes on with the agent it had, and with another one when you say so", async (t) => {
    const project = setup(t);
    const { bin, env, run, sessions, state } = project;
    fs.writeFileSync(path.join(bin, "claude"), STAND_IN, { mode: 0o755 });
    const r1 = await run([SPEC, "--repairs", "0"], { plan: { 2: { reviewer: null } } });
    assert.equal(r1.status, 1, r1.stdout + r1.stderr);
    assert.equal(state().agent, "codex");
    // It's told to go on with the same command, so without --agent too.
    const go = (args, more) =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [SCRIPT, ...args], {
          cwd: project.app,
          env: { ...env, PLAN: "{}", ...more },
          stdio: ["ignore", "pipe", "pipe"],
          timeout: 60_000,
        });
        let out = "";
        child.stdout.on("data", (d) => (out += d));
        child.stderr.on("data", (d) => (out += d));
        child.on("close", (status) => resolve({ status, out }));
      });
    const r2 = await go([SPEC, "--repairs", "0"], { PLAN: JSON.stringify({ 2: { reviewer: null } }) });
    assert.equal(r2.status, 1, r2.out);
    assert.deepEqual(
      sessions().map((s) => s.prompt.split(" ")[0]),
      ["$build", "$build", "$build"],
    );
    assert.equal(state().agent, "codex");
    const r3 = await go([SPEC, "--agent", "claude"]);
    assert.equal(r3.status, 0, r3.out);
    assert.deepEqual(
      sessions()
        .slice(3)
        .map((s) => (s.n === "review" ? "review" : s.prompt.split(" ")[0])),
      ["/build", "review"],
    );
    assert.ok(sessions().at(-1).args.includes("--json-schema"), "Claude Code's review");
    assert.equal(state().agent, "claude");
    const use = part(reportOf(project), "Model and use");
    assert.match(
      use,
      /Claude Code's cost is at the API's list prices[^<]* Codex doesn't say what a session costs\./,
    );
    assert.match(use, /<tr><td>All that's known<\/td>/, "Codex said no cost");
    assert.match((await go([SPEC, "--agent", "nobody"])).out, /--agent is claude or codex/);
  });
};
// As many at once as there are cores. With all of them at once, each test takes over a minute on a busy computer, and
// the time limit in setup() then ends runs that a test still needs.
for (const agent of ["claude", "codex"])
  describe(`scripts/build-spec.mjs with ${agent}`, { concurrency: os.availableParallelism() }, suite(agent));
