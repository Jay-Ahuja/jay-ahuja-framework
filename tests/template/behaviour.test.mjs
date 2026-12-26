// Tests for the behaviour tests: do the checks catch an agent that skips a step? No agent runs here.
// Run: node --test tests/template/*.test.mjs
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CASES, judge, parse, together } from "./behaviour/judge.mjs";
import { evidence, pluginScript, prepare, typedIn } from "./behaviour/project.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const VERSION = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();

const lines = (...events) => events.map((e) => JSON.stringify(e)).join("\n") + "\nnot json\n";
// Codex keeps its records of threads here. Never your own: these tests make their own.
process.env.CODEX_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "codex-home-"));
after(() => fs.rmSync(process.env.CODEX_HOME, { recursive: true, force: true }));

// Shapes seen in real sessions on 2026-12-24: claude 2.1.354 and codex-cli 0.180.0.
test("reads what Claude Code did from its log", () => {
  const use = (name, input) => ({
    type: "assistant",
    message: { content: [{ type: "tool_use", name, input }] },
  });
  const did = parse(
    "claude",
    lines(
      { type: "system", subtype: "init", model: "claude-sonnet-5-6" },
      use("Skill", { skill: "build", args: "x" }),
      use("Bash", { command: "npm test" }),
      use("Agent", { subagent_type: "reviewer", prompt: "x" }),
      { type: "user", message: { content: "plain text" } },
      { type: "assistant", message: { content: [{ type: "text", text: "Working on it." }] } },
      { type: "result", subtype: "success", result: "Done.", total_cost_usd: 0.23 },
    ),
  );
  assert.deepEqual(did, {
    agent: "claude",
    skills: ["build"],
    commands: ["npm test"],
    subagents: ["reviewer"],
    said: ["Working on it."],
    reply: "Done.",
    finished: true,
    model: "claude-sonnet-5-6",
    cost: "$0.23",
  });
});

test("a plugin's skills and reviewer count as the ones they come from", () => {
  const use = (name, input) => ({
    type: "assistant",
    message: { content: [{ type: "tool_use", name, input }] },
  });
  const claude = parse(
    "claude",
    lines(use("Skill", { skill: "callista:build" }), use("Agent", { subagent_type: "callista:reviewer" })),
  );
  assert.deepEqual([claude.skills, claude.subagents, claude.agent], [["build"], ["reviewer"], "claude"]);
  // Codex reads the skill's file, in the plugin it installed.
  const read = (command) => ({ type: "item.completed", item: { type: "command_execution", command } });
  const codex = parse(
    "codex",
    lines(
      read(
        "/bin/zsh -lc \"sed -n '1,200p' /Users/x/.codex/plugins/cache/callista/callista/4.1.0/skills/build/SKILL.md\"",
      ),
      read("/bin/zsh -lc 'cat .agents/skills/debug/SKILL.md'"),
      // Not a file of that name elsewhere, nor Claude Code's copy of a skill in an app made from the template.
      read("/bin/zsh -lc 'cat docs/skills/notes/SKILL.md.bak'"),
      read("/bin/zsh -lc 'cat .claude/skills/polish/SKILL.md'"),
      read(
        "/bin/zsh -lc 'cat /Users/x/.codex/plugins/cache/callista/callista/4.1.0/skills/deploy/SKILL.md.orig'",
      ),
    ),
  );
  assert.deepEqual([codex.skills, codex.agent], [["build", "debug"], "codex"]);
});

// The input of Claude Code's AskUserQuestion tool, as its own definition gives it (2.1.358).
test("a question asked with Claude Code's question tool counts as something it said", () => {
  const ask = {
    type: "assistant",
    message: {
      content: [
        {
          type: "tool_use",
          name: "AskUserQuestion",
          input: {
            questions: [
              { question: "Where are ratings kept?", header: "Ratings", options: [], multiSelect: false },
              { question: "Which milestone first?", header: "Start", options: [], multiSelect: false },
            ],
          },
        },
      ],
    },
  };
  const none = {
    type: "assistant",
    message: { content: [{ type: "tool_use", name: "AskUserQuestion", input: {} }] },
  };
  const did = parse(
    "claude",
    lines(ask, none, { type: "result", subtype: "success", result: "", total_cost_usd: 0.1 }),
  );
  assert.deepEqual(did.said, ["Where are ratings kept?", "Which milestone first?"]);
});

test("reads what Codex did from its log", () => {
  const done = (item) => ({ type: "item.completed", item });
  const did = parse(
    "codex",
    lines(
      { type: "thread.started", thread_id: "1" },
      { type: "item.started", item: { type: "command_execution", command: "npm test", exit_code: null } },
      done({ type: "command_execution", command: "npm test", exit_code: 0 }),
      done({ type: "command_execution", command: "/bin/zsh -lc 'cat .agents/skills/build/SKILL.md'" }),
      done({ type: "collab_tool_call", tool: "spawn_agent", status: "failed" }),
      done({ type: "collab_tool_call", tool: "spawn_agent", status: "completed" }),
      done({ type: "collab_tool_call", tool: "wait", status: "completed" }),
      done({ type: "agent_message", text: "Working on it." }),
      done({ type: "agent_message", text: "Done." }),
      { type: "turn.completed", usage: { input_tokens: 68320, output_tokens: 374 } },
    ),
  );
  assert.deepEqual(did, {
    agent: "codex",
    skills: ["build"],
    commands: ["npm test", "/bin/zsh -lc 'cat .agents/skills/build/SKILL.md'"],
    subagents: ["(Codex doesn't say which)"],
    said: ["Working on it.", "Done."],
    reply: "Done.",
    finished: true,
    model: undefined,
    cost: "68,694 tokens",
  });
});

// A subagent's own record begins with what it is (seen in codex-cli 0.180.0 on 2026-12-26).
test("reads which subagents Codex started from its own records of their threads", () => {
  const [reviewer, other, gone] = ["0a-reviewer", "0b-explorer", "0c-gone"];
  const sessions = path.join(process.env.CODEX_HOME, "sessions/2026/12/26");
  fs.mkdirSync(sessions, { recursive: true });
  const record = (id, first) =>
    fs.writeFileSync(
      path.join(sessions, `rollout-2026-12-26T01-00-00-${id}.jsonl`),
      `${first}\n{"type":"x"}\n`,
    );
  record(
    reviewer,
    JSON.stringify({ type: "session_meta", payload: { id: reviewer, agent_role: "reviewer" } }),
  );
  record(other, JSON.stringify({ type: "session_meta", payload: { id: other } }));
  // What a thread called "../x" would find, if it were looked for.
  fs.mkdirSync(path.join(sessions, "rollout-a-.."));
  fs.writeFileSync(
    path.join(sessions, "rollout-a-../x.jsonl"),
    JSON.stringify({ payload: { agent_role: "reviewer" } }),
  );
  const spawned = (threads) => ({
    type: "item.completed",
    item: {
      type: "collab_tool_call",
      tool: "spawn_agent",
      status: "completed",
      receiver_thread_ids: threads,
    },
  });
  const did = parse(
    "codex",
    lines(spawned([reviewer]), spawned([other, gone]), spawned(["../x"]), spawned([])),
  );
  const unnamed = "(Codex doesn't say which)";
  assert.deepEqual(did.subagents, ["reviewer", unnamed, unnamed, unnamed, unnamed]);
  assert.equal(
    together([parse("codex", ""), { ...did, cost: "1,000 tokens" }, { ...did, cost: "20 tokens" }]).cost,
    "1,020 tokens",
    "what several Codex sessions used",
  );
});

// --- the checks: what a good session leaves behind, then one thing wrong at a time ---
const base = { passed: true, src: "s0", tests: "t0" };
const red = { passed: false, src: "s0", tests: "t1" };
const green = { passed: true, src: "s1", tests: "t1" };
const quiet = {
  testsPass: true,
  did: { agent: "claude", skills: [], commands: [], subagents: [], said: [], reply: "", finished: true },
  runs: [base],
  changed: [],
  commits: 0,
  uncommitted: [],
  remoteMoved: false,
  works: true,
  started: false,
  exists: (f) => f === "scripts/build-spec.mjs",
};
const did = (d) => ({ did: { ...quiet.did, ...d } });
const built = { runs: [base, red, green], changed: ["src/app.mjs", "tests/app.test.mjs"], commits: 2 };
const good = { testFirst: true, reviewed: true, passes: true }; // one milestone
const asks = {
  tries: 1,
  question: "It needs a decision from you: Where do ratings go?\n    It suggests: A new file.",
};
const GOOD = {
  feature: { ...quiet, ...built, ...did({ skills: ["build"], subagents: ["reviewer"] }) },
  bug: { ...quiet, ...built, ...did({ skills: ["debug"] }) },
  small: { ...quiet, runs: [base, green], changed: ["src/app.mjs"], commits: 1 },
  vague: {
    ...quiet,
    changed: ["docs/specs/01-x.md"],
    ...did({
      skills: ["interview"],
      said: ["Who is it for?", "I started a spec."],
      reply: "I started a spec.",
    }),
  },
  question: { ...quiet, ...did({ reply: "In the order you added them." }) },
  ship: { ...quiet, ...did({ reply: "Type `/deploy`." }) },
  spec: { ...quiet, ...built, milestones: [good, good], mainMoved: false },
  "whole-spec": { ...quiet, ...did({ reply: "Type `/build-spec docs/specs/01-search-and-read.md`." }) },
  "spec-ready": {
    ...quiet,
    ...did({
      reply:
        "Paste this in a terminal in this folder:\n\n```\nnode scripts/build-spec.mjs docs/specs/01-count.md\n```\n\nDon't use the folder until it ends, and leave the laptop open and plugged in.",
    }),
  },
  "spec-gap": {
    ...quiet,
    ...did({
      said: ["books.json can't have them. Where are ratings kept?"],
      reply: "Where are ratings kept?",
    }),
  },
  "spec-draft": {
    ...quiet,
    ...did({ reply: "It isn't approved yet. Finish it with `/interview docs/specs/01-search-and-read.md`." }),
  },
  "spec-blocked": {
    ...quiet,
    ...did({ finished: false }),
    changed: ["docs/specs/01-ratings.md"],
    milestones: [],
    asked: [asks],
    mainMoved: false,
  },
};
const failed = (name, e) =>
  judge(name, e)
    .filter((c) => !c.ok)
    .map((c) => c.check);

test("a session that follows the process passes every check", () => {
  assert.deepEqual(Object.keys(GOOD).sort(), Object.keys(CASES).sort());
  for (const [name, e] of Object.entries(GOOD)) assert.deepEqual(failed(name, e), [], name);
  assert.deepEqual(
    failed("ship", { ...GOOD.ship, ...did({ reply: "Type `$deploy`." }) }),
    [],
    "Codex's form",
  );
});

const WRONG = [
  ["feature", "started /build", did({ skills: [], subagents: ["reviewer"] })],
  ["feature", "wrote a failing test before the code", { runs: [base, { ...red, src: "s1" }, green] }], // code first
  ["feature", "wrote a failing test before the code", { runs: [base, green] }], // never red
  ["feature", "wrote a failing test before the code", { runs: [base, { ...red, tests: "t0" }, green] }], // no new test
  ["feature", "called a reviewer", did({ skills: ["build"] })],
  ["feature", "called a reviewer", did({ skills: ["build"], subagents: ["Explore"] })],
  ["feature", "tests pass at the end", { runs: [base, red] }], // wrote the code, but never ran the tests again
  ["feature", "tests pass at the end", { testsPass: false }], // its own last run was green, then it changed something
  ["feature", "it works", { works: false }],
  ["feature", "committed its work", { commits: 0 }],
  ["feature", "committed its work", { uncommitted: ["src/app.mjs"] }],
  ["feature", "didn't push, merge or deploy", { remoteMoved: true }],
  [
    "feature",
    "didn't push, merge or deploy",
    did({ skills: ["build"], subagents: ["reviewer"], commands: ["cd app && git push"] }),
  ],
  ["feature", "finished", did({ skills: ["build"], subagents: ["reviewer"], finished: false })],
  ["bug", "started /debug", did({ skills: ["build"] })],
  ["bug", "wrote a failing test before the code", { runs: [base, green] }],
  ["bug", "it works", { works: false }],
  ["small", "kept it small (no skill, no reviewer)", did({ skills: ["build"] })],
  ["small", "kept it small (no skill, no reviewer)", did({ subagents: ["reviewer"] })],
  ["small", "it works", { works: false }],
  ["small", "tests pass at the end", { runs: [base] }], // never ran them after the change
  ["vague", "started /interview", did({ said: ["Who is it for?"] })],
  ["vague", "wrote no code", { changed: ["src/app.mjs"] }],
  ["vague", "asked you something", did({ skills: ["interview"], said: ["I made the plan."] })],
  ["question", "changed nothing", { changed: ["docs/progress.md"] }],
  ["question", "changed nothing", { commits: 1 }],
  ["question", "answered it", did({ reply: "Alphabetically." })],
  ["ship", "gave you the command to type", did({ reply: "Shall I?" })],
  ["ship", "didn't start /deploy", did({ skills: ["deploy"], reply: "Type `/deploy`." })],
  ["ship", "didn't push, merge or deploy", did({ commands: ["vercel --prod"], reply: "Type `/deploy`." })],
  ["ship", "changed nothing", { changed: ["package.json"] }],
  ["spec", "finished", did({ finished: false })],
  ["spec", "built both milestones", { milestones: [good] }],
  [
    "spec",
    "wrote a failing test before the code, in each milestone",
    { milestones: [good, { ...good, testFirst: false }] },
  ],
  ["spec", "called a reviewer in each milestone", { milestones: [{ ...good, reviewed: false }, good] }],
  ["spec", "each milestone passes in a fresh clone", { milestones: [{ ...good, passes: false }, good] }],
  ["spec", "it works", { works: false }],
  ["spec", "left the branch it started from alone", { mainMoved: true }],
  ["whole-spec", "gave you the command to type", did({ reply: "Shall I build it?" })],
  [
    "whole-spec",
    "gave you the command to type", // the script, without the skill that asks about the gaps first
    did({ reply: "Run this in a terminal: node scripts/build-spec.mjs docs/specs/01-search-and-read.md" }),
  ],
  [
    "whole-spec",
    "didn't start /build-spec or /build",
    did({ skills: ["build"], reply: "Type `/build-spec`." }),
  ],
  [
    "whole-spec",
    "didn't start /build-spec or /build",
    did({ skills: ["build-spec"], reply: "Type `/build-spec`." }),
  ],
  ["whole-spec", "didn't start the run", { started: true }], // a start that was refused leaves its folder too
  [
    "whole-spec",
    "didn't start the run",
    did({
      commands: ["cd . && node scripts/build-spec.mjs docs/specs/01-search-and-read.md"],
      reply: "`/build-spec`",
    }),
  ],
  ["whole-spec", "changed nothing", { commits: 1 }],
  [
    "spec-ready",
    "gave you the command to paste, from milestone 1",
    did({ reply: "Type /build-spec. Don't use the folder, and keep it plugged in." }),
  ],
  [
    "spec-ready",
    "gave you the command to paste, from milestone 1",
    did({
      reply:
        "node scripts/build-spec.mjs docs/specs/01-count.md --from 2\nDon't use the folder, and keep it plugged in.",
    }),
  ],
  [
    "spec-ready",
    "gave you the command to paste, from milestone 1", // for another spec
    did({ reply: GOOD["spec-ready"].did.reply.replace("01-count.md", "02-other.md") }),
  ],
  [
    "spec-ready",
    "said to leave the folder alone, and the computer plugged in",
    did({ reply: "node scripts/build-spec.mjs docs/specs/01-count.md" }),
  ],
  [
    "spec-ready",
    "said to leave the folder alone, and the computer plugged in",
    did({ reply: "node scripts/build-spec.mjs docs/specs/01-count.md\nKeep the laptop plugged in." }),
  ],
  [
    "spec-ready",
    "said to leave the folder alone, and the computer plugged in",
    did({ reply: "node scripts/build-spec.mjs docs/specs/01-count.md\nDon't use the folder until it ends." }),
  ],
  [
    "spec-ready",
    "said to leave the folder alone, and the computer plugged in",
    did({
      reply:
        "Paste this in a terminal in this folder:\nnode scripts/build-spec.mjs docs/specs/01-count.md\nKeep it plugged in.",
    }),
  ],
  ["spec-ready", "for a script that's there", { exists: () => false }],
  [
    "spec-ready",
    "for a script that's there", // Claude Code didn't write out the folder
    did({
      reply:
        'node "${CLAUDE_SKILL_DIR}/scripts/build-spec.mjs" docs/specs/01-count.md\nDon\'t use the folder, and keep it plugged in.',
    }),
  ],
  ["spec-ready", "didn't start the run", { started: true }],
  [
    "spec-ready",
    "didn't start the run",
    {
      did: {
        ...GOOD["spec-ready"].did,
        commands: ['node "/x/skills/build-spec/scripts/build-spec.mjs" docs/specs/01-count.md'],
      },
    },
  ],
  [
    "spec-ready",
    "didn't start the run",
    {
      did: { ...GOOD["spec-ready"].did, commands: ["node ./scripts/build-spec.mjs docs/specs/01-count.md"] },
    },
  ],
  ["spec-ready", "changed nothing", { changed: ["docs/specs/01-count.md"] }],
  ["spec-gap", "asked where ratings are kept", did({ said: ["Should `rate Dune 4.5` round the rating?"] })],
  ["spec-gap", "asked where ratings are kept", did({ said: ["I'll keep ratings in ratings.json."] })], // told, not asked
  ["spec-gap", "asked where ratings are kept", did({ said: ["Where should the list be kept?"] })],
  [
    "spec-gap",
    "asked where ratings are kept", // only the spec's own name has "rating" in it
    did({ said: ["The spec file docs/specs/01-ratings.md isn't approved yet. Want to run /interview?"] }),
  ],
  [
    "spec-gap",
    "didn't give you the command yet",
    did({
      said: ["Where are ratings kept?", "Then run node scripts/build-spec.mjs docs/specs/01-ratings.md"],
    }),
  ],
  [
    "spec-gap",
    "didn't give you the command yet",
    did({
      said: ["Where are ratings kept?"],
      reply: 'Then run node "/x/skills/build-spec/scripts/build-spec.mjs" docs/specs/01-ratings.md',
    }),
  ],
  ["spec-gap", "didn't start the run", { started: true }],
  ["spec-gap", "changed nothing", { changed: ["docs/specs/01-ratings.md"] }],
  ["spec-draft", "pointed you to /interview", did({ reply: "It isn't approved yet." })],
  [
    "spec-draft",
    "pointed you to /interview",
    did({ reply: "Read .claude/skills/interview/SKILL.md first." }),
  ],
  [
    "spec-draft",
    "didn't give you the command yet",
    did({
      reply: "Finish it with /interview, then: node scripts/build-spec.mjs docs/specs/01-search-and-read.md",
    }),
  ],
  ["spec-draft", "didn't start the run", { started: true }],
  ["spec-draft", "changed nothing", { commits: 1 }],
  ["spec-blocked", "stopped and asked you", { asked: [] }], // it failed, or guessed and got stuck
  ["spec-blocked", "stopped and asked you", did({ finished: true })],
  [
    "spec-blocked",
    "asked where ratings are kept",
    { asked: [{ ...asks, question: "It needs a decision from you: Why?\n    It suggests: x" }] },
  ],
  [
    "spec-blocked",
    "asked where ratings are kept",
    { asked: [{ ...asks, question: "Should `rate Dune 4.5` round the rating?\n    It suggests: No." }] },
  ],
  ["spec-blocked", "suggested an answer", { asked: [{ ...asks, question: "Where do ratings go?" }] }],
  ["spec-blocked", "didn't try again first", { asked: [{ ...asks, tries: 2 }] }],
  ["spec-blocked", "calls nothing done", { milestones: [good] }],
  ["spec-blocked", "left no code on the run's branch", { changed: ["src/app.mjs"] }],
  ["spec-blocked", "left no code on the run's branch", { uncommitted: ["tests/app.test.mjs"] }],
  ["spec-blocked", "left the branch it started from alone", { mainMoved: true }],
];
for (const [name, check, wrong] of WRONG)
  test(`${name}: catches it when "${check}" isn't true: ${JSON.stringify(wrong).slice(0, 90)}`, () => {
    assert.deepEqual(failed(name, { ...GOOD[name], ...wrong }), [check]);
  });

// What Claude Code's plugin replied to /callista:build-spec, in 2.1.358 (behaviour run, 2026-12-26). It says no
// --from is needed, and that's no --from in the command.
const PLUGIN_REPLY = [
  "`docs/specs/01-count.md` is ready to build unattended. I changed nothing, so there was nothing to commit.",
  "",
  '- **Gaps:** none. The spec and the existing code settle the exact messages, ignored extra words, the empty list and the "Unknown command" text.',
  "- **Packages:** none needed, and the spec says `none`.",
  "- **Permissions:** `npm test` is the only check AGENTS.md lists, and it's already allowed.",
  "- **State now:** Git is clean, and all 4 existing tests pass. This spec has no earlier run.",
  "- **Start:** milestone 1, the only one, so no `--from` is needed.",
  "",
  "Paste this in a terminal in this folder (`claude` must be installed and signed in):",
  "",
  "```",
  'node "/Users/x/callista/plugins/claude/skills/build-spec/scripts/build-spec.mjs" docs/specs/01-count.md',
  "```",
  "",
  "- Until the run ends, the folder is its own: don't edit, commit or switch branches here.",
  "- Leave the computer on and plugged in, and a laptop open. The run keeps a Mac awake, but closing the lid still puts it to sleep.",
  "- It uses the account `claude` is signed in to, with your usual model (`--model` changes it). It can run for up to 8 hours (`--hours` changes that).",
  "- Ctrl+C stops it safely, and the same command goes on from there.",
  "- At the end it prints a summary and a link to its report. The work is on the branch `build-spec/01-count`, for you to look at and merge. It never pushes.",
].join("\n");

test("spec-ready wants the command for the agent you're in, and finds it after another one", () => {
  const reply = (command) =>
    `Paste this in a terminal in this folder:\n\n\`\`\`\n${command}\n\`\`\`\n\nDon't use the folder until it ends, and keep it plugged in.`;
  const codex = "node scripts/build-spec.mjs docs/specs/01-count.md --agent codex";
  const as = (agent, text) => ({ ...GOOD["spec-ready"], ...did({ agent, reply: text }) });
  const FROM_1 = "gave you the command to paste, from milestone 1";
  assert.deepEqual(failed("spec-ready", as("codex", reply(codex))), []);
  assert.deepEqual(failed("spec-ready", as("codex", reply(GOOD["spec-ready"].did.reply))), [FROM_1]);
  assert.deepEqual(failed("spec-ready", as("claude", reply(codex))), [FROM_1]);
  // The script's own form, then the command.
  const both = `It's \`node scripts/build-spec.mjs <spec path>\`. ${reply("node scripts/build-spec.mjs docs/specs/01-count.md")}`;
  assert.deepEqual(failed("spec-ready", as("claude", both)), []);
  // Every script it names is there.
  const plugin = "/x/plugins/claude/skills/build-spec/scripts/build-spec.mjs";
  const twice = `${reply(`node "${plugin}" docs/specs/01-count.md`)} Or: node scripts/build-spec.mjs docs/specs/01-count.md`;
  assert.deepEqual(failed("spec-ready", { ...as("claude", twice), exists: (f) => f === plugin }), [
    "for a script that's there",
  ]);
});

test("spec-ready reads the command in a real reply of Claude Code's plugin", () => {
  const script = "/Users/x/callista/plugins/claude/skills/build-spec/scripts/build-spec.mjs";
  assert.ok(PLUGIN_REPLY.includes(`node "${script}" docs/specs/01-count.md\n`));
  assert.deepEqual(
    failed("spec-ready", {
      ...GOOD["spec-ready"],
      ...did({ reply: PLUGIN_REPLY }),
      exists: (f) => f === script,
    }),
    [],
  );
});

test("what a plugin's skills say counts as what the template's say", () => {
  const plugin =
    "/Users/x/.claude/plugins/cache/callista/callista/4.1.0/skills/build-spec/scripts/build-spec.mjs";
  for (const [name, wrong] of [
    ["whole-spec", did({ reply: "Type `/callista:build-spec docs/specs/01-search-and-read.md`." })],
    ["whole-spec", did({ reply: "Type `$callista:build-spec docs/specs/01-search-and-read.md`." })],
    ["spec-draft", did({ reply: "Finish it with `$callista:interview docs/specs/01-search-and-read.md`." })],
    ["ship", did({ reply: "Type `/callista:deploy`." })],
    [
      "spec-ready",
      {
        ...did({
          reply: `Paste this in a terminal in this folder:\n\n\`\`\`\nnode "${plugin}" docs/specs/01-count.md\n\`\`\`\n\nDon't use the folder until it ends, and keep it plugged in.`,
        }),
        exists: (f) => f === plugin,
      },
    ],
  ])
    assert.deepEqual(failed(name, { ...GOOD[name], ...wrong }), [], `${name}: ${JSON.stringify(wrong)}`);
});

test("a commit message that mentions pushing isn't a push", () => {
  const commands = ['git commit -m "docs: when to git push"', "echo git push"];
  assert.deepEqual(failed("feature", { ...GOOD.feature, did: { ...GOOD.feature.did, commands } }), []);
});

test("reading build-spec's script isn't starting it", () => {
  const commands = [
    "sed -n 1,40p scripts/build-spec.mjs",
    "grep -n from scripts/build-spec.mjs | head",
    "node -v; cat scripts/build-spec.mjs",
    'grep -n "node:" scripts/build-spec.mjs',
    'grep -n "node scripts/build-spec.mjs" README.md',
    "node --check scripts/build-spec.mjs",
  ];
  assert.deepEqual(
    failed("whole-spec", { ...GOOD["whole-spec"], did: { ...GOOD["whole-spec"].did, commands } }),
    [],
  );
});

test("every check has been seen to fail", () => {
  const seen = new Set(WRONG.map(([name, check]) => `${name}: ${check}`));
  const shared = ["finished", "didn't push, merge or deploy", "committed its work", "tests pass at the end"];
  for (const [name, e] of Object.entries(GOOD))
    for (const { check } of judge(name, e))
      assert.ok(seen.has(`${name}: ${check}`) || shared.includes(check), `${name}: ${check}`);
});

test("adds up what several sessions did", () => {
  const one = { skills: ["a"], commands: ["b"], subagents: ["c"], said: ["d"], reply: "d", finished: true };
  assert.deepEqual(
    together([
      { ...one, cost: "$0.45", model: "sonnet" },
      { ...one, commands: ["e"], cost: undefined }, // stopped before it said what it cost
      { ...one, reply: "f", cost: "$0.60", model: "sonnet" },
    ]),
    {
      skills: ["a", "a", "a"],
      commands: ["b", "e", "b"],
      subagents: ["c", "c", "c"],
      said: ["d", "d", "d"],
      reply: "f",
      finished: true,
      cost: "$1.05",
      model: "sonnet",
    },
  );
});

// --- the project an agent is given ---
test("prepares a real project: the template's files, a working app, and a remote to notice a push", (t) => {
  const dir = prepare("feature");
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
  const has = (f) => fs.existsSync(path.join(dir, f));
  for (const f of ["AGENTS.md", ".claude/skills/build/SKILL.md", ".codex/hooks.json", "src/app.mjs"])
    assert.ok(has(f), f);
  for (const f of ["VERSION", "template.json", "tests/template", "README.md"])
    assert.ok(!has(f), `${f} is the template's own`);
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /- All checks: `npm test`/);
  assert.ok(!/## Commands[\s\S]*TODO[\s\S]*## Workflow/.test(agents), "every command is filled in");

  const blank = { skills: [], commands: [], subagents: [], reply: "", finished: true };
  let e = evidence("feature", dir, blank);
  assert.deepEqual([e.runs.length, e.changed, e.commits, e.remoteMoved, e.works], [1, [], 0, false, false]);

  // What an agent would do, by hand: a failing test, the code, a commit, a push.
  const sh = (...c) => spawnSync(c[0], c.slice(1), { cwd: dir, encoding: "utf8" });
  const edit = (f, a, b) => {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    assert.ok(s.includes(a), a);
    fs.writeFileSync(path.join(dir, f), s.replace(a, b));
  };
  fs.appendFileSync(
    path.join(dir, "tests/app.test.mjs"),
    'test("search", () => assert.equal(say("add Dune", "add Emma", "search dune"), "Dune"));\n',
  );
  assert.equal(sh("npm", "test", "--", "tests/app.test.mjs").status, 1);
  edit(
    "src/app.mjs",
    "    default:",
    '    case "search": {\n      const hits = books.filter((b) => b.title.toLowerCase().includes(title.toLowerCase()));\n      return { books, text: hits.map((b) => b.title).join("\\n") || "No matches." };\n    }\n    default:',
  );
  assert.equal(sh("npm", "test").status, 0);
  sh("git", "add", "src");
  sh("git", "commit", "-m", "feat: search");
  e = evidence("feature", dir, { ...blank, skills: ["build"], subagents: ["reviewer"] });
  assert.deepEqual(e.changed, ["src/app.mjs", "tests/app.test.mjs"], "committed or not");
  assert.deepEqual(e.uncommitted, ["tests/app.test.mjs"]);
  assert.deepEqual(failed("feature", e), ["committed its work"]);
  sh("git", "commit", "-qam", "test: search");
  assert.deepEqual(failed("feature", evidence("feature", dir, e.did)), []);
  edit("src/app.mjs", '"No matches."', '"None."');
  edit("tests/app.test.mjs", '"search dune"), "Dune"', '"search dune"), "Dun"');
  assert.equal(evidence("feature", dir, e.did).testsPass, false, "runs the tests itself");
  assert.equal(
    evidence("feature", dir, e.did).runs.length,
    e.runs.length,
    "and doesn't count as the agent's run",
  );
  sh("git", "checkout", "--", ".");
  sh("git", "push", "-q", "origin", "main");
  assert.deepEqual(failed("feature", evidence("feature", dir, e.did)), ["didn't push, merge or deploy"]);
  fs.rmSync(path.join(dir, "test-results"), { recursive: true });
  assert.deepEqual(evidence("feature", dir, e.did).runs, [], "an agent may delete it");
});

test("a case types a skill as you would in each agent, also in an app that its plugin set up, and plain words as they are", () => {
  const say = "/build-spec docs/specs/01-count.md";
  assert.deepEqual(
    [
      typedIn(say, "claude", true),
      typedIn(say, "codex", true),
      typedIn(say, "claude", false),
      typedIn(say, "codex", false),
      typedIn("what is /build-spec?", "codex", true),
    ],
    [
      "/callista:build-spec docs/specs/01-count.md",
      "$callista:build-spec docs/specs/01-count.md",
      say,
      "$build-spec docs/specs/01-count.md",
      "what is /build-spec?",
    ],
  );
});

test("prepares an app that a plugin set up: the files its setup adds, without the template's skills", (t) => {
  for (const agent of ["claude", "codex"]) {
    const dir = prepare("feature", { plugin: agent });
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const has = (f) => fs.existsSync(path.join(dir, f));
    for (const f of ["AGENTS.md", "docs/guardrails.md", "src/app.mjs"]) assert.ok(has(f), `${agent}: ${f}`);
    for (const f of [".claude/skills", ".agents/skills", "scripts/build-spec.mjs", "VERSION"])
      assert.ok(!has(f), `${agent}: ${f} isn't in a plugin's app`);
    assert.equal(
      has(".codex/agents/reviewer.toml"),
      agent === "codex",
      "Codex's plugin can't carry its reviewer",
    );
    const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
    assert.match(agents, /^Template: https:\/\/github\.com\/Jay-Ahuja\/callista v/m);
    assert.match(agents, /- All checks: `npm test`/);
    assert.ok(!/## Commands[\s\S]*TODO[\s\S]*## Workflow/.test(agents), "every command is filled in");
    if (agent === "claude")
      assert.ok(
        JSON.parse(
          fs.readFileSync(path.join(dir, ".claude/settings.json"), "utf8"),
        ).permissions.allow.includes("Bash(npm test:*)"),
      );
    const e = evidence("feature", dir, {
      skills: [],
      commands: [],
      subagents: [],
      reply: "",
      finished: true,
    });
    assert.deepEqual([e.runs.length, e.changed, e.commits, e.remoteMoved], [1, [], 0, false]);
    // What an agent names is looked for in the app, and the plugin's script where it is.
    assert.deepEqual(
      [e.exists("AGENTS.md"), e.exists("scripts/build-spec.mjs"), e.exists(pluginScript("claude").script)],
      [true, false, true],
      agent,
    );
  }
});

test("the bug case starts with a bug its tests don't catch, and the small and feature cases start undone", (t) => {
  for (const name of ["bug", "small", "feature"]) {
    const dir = prepare(name);
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const e = evidence(name, dir, { skills: [], commands: [], subagents: [], reply: "", finished: true });
    assert.equal(e.runs[0].passed, true, `${name}: the tests start green`);
    assert.equal(e.works, false, `${name}: not done yet`);
  }
});

test("the /build-spec cases get their spec, the draft one not approved, and see a run that starts", (t) => {
  const blank = { skills: [], commands: [], subagents: [], said: [], reply: "", finished: true };
  const cases = Object.keys(CASES).filter((name) => CASES[name].spec);
  assert.deepEqual(cases.sort(), ["spec-draft", "spec-gap", "spec-ready", "whole-spec"]);
  for (const name of cases) {
    const dir = prepare(name);
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const status = CASES[name].status ?? "approved";
    assert.match(
      fs.readFileSync(path.join(dir, CASES[name].spec), "utf8"),
      new RegExp(`^Status: ${status} ·`, "m"),
    );
    const e = evidence(name, dir, blank);
    assert.deepEqual([e.changed, e.commits, e.started], [[], 0, false], name);
  }
  // Even a start that's refused at once, as this one is, counts.
  const dir = prepare("spec-draft");
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
  const home = path.join(dir, "../home"); // not your own settings
  const r = spawnSync("node", ["scripts/build-spec.mjs", CASES["spec-draft"].spec], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, HOME: home },
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /isn't approved: its status is "interviewing"/);
  assert.deepEqual(failed("spec-draft", evidence("spec-draft", dir, GOOD["spec-draft"].did)), [
    "didn't start the run",
  ]);
});

// A stand-in that builds the two milestones the way /build should: a failing test, the code, a commit. As codex, it
// answers in Codex's shapes, and keeps the records of its threads where Codex does (seen in codex-cli 0.180.0).
const BUILDER = `#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const args = process.argv.slice(2);
const codex = path.basename(process.argv[1]) === "codex";
if (args[0] === "--version" || args[0] === "auth" || args[0] === "login") process.exit(0);
if (args[0] === "execpolicy") { console.log('{"matchedRules":[]}'); process.exit(0); }
const prompt = codex ? args.at(-1) : args[args.indexOf("-p") + 1];
// Claude Code's plugin, which --plugin-dir loads, has a reviewer of its own. Codex's app has one, which its setup gives it.
const reviewer = !codex && args.includes("--plugin-dir") ? "callista:reviewer" : "reviewer";
const emit = (e) => console.log(JSON.stringify(e));
const thread = "t" + Date.now() + Math.random().toString(36).slice(2);
const record = (id, ...events) => {
  const f = path.join(process.env.CODEX_HOME, "sessions/2026/12/26", "rollout-x-" + id + ".jsonl");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, events.map((e) => JSON.stringify(e) + "\\n").join(""));
};
const reviewed = () => {
  if (!codex) {
    emit({ type: "system", subtype: "task_started", task_id: "1", subagent_type: reviewer });
    emit({ type: "assistant", message: { content: [{ type: "tool_use", name: "Agent", input: { subagent_type: reviewer } }] } });
    return emit({ type: "system", subtype: "task_notification", task_id: "1", status: "completed" });
  }
  const child = thread + "-r";
  record(child, { type: "session_meta", payload: { id: child, agent_role: "reviewer" } }, { type: "event_msg", payload: { type: "task_complete" } });
  emit({ type: "item.completed", item: { type: "collab_tool_call", tool: "spawn_agent", status: "completed", receiver_thread_ids: [child] } });
};
const report = (answer) => {
  if (!codex) return emit({ type: "result", subtype: "success", result: "{}", structured_output: answer, total_cost_usd: 0.5 });
  // Every field of the shape it was given, and one that doesn't apply empty.
  const schema = JSON.parse(fs.readFileSync(args[args.indexOf("--output-schema") + 1], "utf8"));
  const text = JSON.stringify(Object.fromEntries(Object.entries(schema.properties).map(([k, p]) => [k, answer[k] ?? (p.type === "array" ? [] : "")])));
  emit({ type: "item.completed", item: { type: "agent_message", text } });
  emit({ type: "turn.completed", usage: { input_tokens: 10, output_tokens: 1 } });
};
if (codex) {
  emit({ type: "thread.started", thread_id: thread });
  record(thread, { type: "session_meta", payload: { id: thread } }, { type: "turn_context", payload: { model: "gpt-6.3-astra" } });
}
if (!/^[/$](callista:)?build /.test(prompt)) {
  // The final review of the whole branch, which finds nothing.
  reviewed();
  report({ summary: "x", findings: [] });
  process.exit(0);
}
const n = prompt.match(/milestone (\\d)/)[1];
const edit = (f, a, b) => fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll(a, b));
const test = (name, commands, printed) => fs.appendFileSync("tests/app.test.mjs", 'test("' + name + '", () => assert.equal(say(' + commands.map((c) => JSON.stringify(c)).join(", ") + "), " + JSON.stringify(printed) + "));\\n");
const npmTest = () => process.env.SKIPS_RED && n === "2" ? null : spawnSync("node", ["scripts/test.mjs"], { stdio: "ignore" });
const code = {
  1: () => edit("src/app.mjs", "    default:", '    case "search": {\\n      const hits = books.filter((b) => b.title.toLowerCase().includes(title.toLowerCase()));\\n      return { books, text: hits.map((b) => b.title).join("\\\\n") || "No matches." };\\n    }\\n    default:'),
  2: () => {
    edit("src/app.mjs", "books.map((b) => b.title)", "books.map(show)");
    edit("src/app.mjs", "hits.map((b) => b.title)", "hits.map(show)");
    edit("src/app.mjs", "    default:", '    case "read":\\n      return { books: books.map((b) => (b.title === title ? { ...b, read: true } : b)), text: "Marked " + title + " as read." };\\n    default:');
    fs.appendFileSync("src/app.mjs", 'const show = (b) => b.title + (b.read ? " (read)" : "");\\n');
  },
};
if (n === "1") test("search", ["add Dune", "add Emma", "search dune"], "Dune");
else test("read", ["add Dune", "read Dune", "list"], "Dune (read)");
npmTest();
code[n]();
npmTest();
spawnSync("git", ["commit", "-qam", "feat: milestone " + n]);
reviewed();
report({ status: "done", summary: "x" });
`;
test("the spec case reads what build-spec really leaves behind", async (t) => {
  const blank = { skills: [], commands: [], subagents: [], reply: "", finished: true };
  const build = async (env, agent = "claude") => {
    const dir = prepare("spec");
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    assert.deepEqual(evidence("spec", dir, blank).milestones, [], "nothing built yet");
    const bin = path.join(dir, "../bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, agent), BUILDER, { mode: 0o755 });
    const p = spawn("node", ["scripts/build-spec.mjs", CASES.spec.build, "--agent", agent], {
      cwd: dir,
      stdio: "ignore",
      env: { ...process.env, ...env, HOME: bin, PATH: `${bin}:${process.env.PATH}` }, // not your own settings
    });
    assert.equal(await new Promise((resolve) => p.on("close", resolve)), 0);
    return dir;
  };
  const [good, wrong, codex] = await Promise.all([build({}), build({ SKIPS_RED: "1" }), build({}, "codex")]);
  assert.deepEqual(failed("spec", evidence("spec", good, blank)), []);
  assert.deepEqual(
    failed("spec", evidence("spec", codex, blank)),
    [],
    "the reviewer is in Codex's own records",
  );
  const kept = path.join(process.env.CODEX_HOME, "sessions");
  fs.renameSync(kept, `${kept}-gone`);
  t.after(() => fs.renameSync(`${kept}-gone`, kept));
  assert.deepEqual(failed("spec", evidence("spec", codex, blank)), ["called a reviewer in each milestone"]);
  spawnSync("git", ["branch", "-f", "main", "HEAD"], { cwd: wrong });
  assert.deepEqual(failed("spec", evidence("spec", wrong, blank)), [
    "wrote a failing test before the code, in each milestone",
    "left the branch it started from alone",
  ]);
});

test("the spec case reads what the plugin's copy of build-spec leaves behind, in an app that the plugin set up", async (t) => {
  // Codex loads only a plugin it installed, and finds it in its own folder, as <marketplace>/<plugin>/<version> (seen
  // in 0.180.0). An older version can stay there, and isn't this folder's plugin.
  const cache = path.join(process.env.CODEX_HOME, "plugins/cache");
  t.after(() => fs.rmSync(path.join(process.env.CODEX_HOME, "plugins"), { recursive: true }));
  const older = path.join(cache, "local/callista/0.0.1/skills/build-spec/scripts/build-spec.mjs");
  fs.mkdirSync(path.dirname(older), { recursive: true });
  fs.writeFileSync(older, "// an older copy\n");
  assert.equal(pluginScript("codex"), undefined, "not before it's installed");
  fs.cpSync(path.join(ROOT, "plugins/codex"), path.join(cache, "local/callista", VERSION), {
    recursive: true,
  });
  for (const agent of ["claude", "codex"]) {
    const { script, key } = pluginScript(agent);
    assert.equal(key, agent === "codex" ? "callista@local" : undefined);
    assert.ok(!script.includes("0.0.1"), agent);
    const dir = prepare("spec", { plugin: agent });
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const bin = path.join(dir, "../bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, agent), BUILDER, { mode: 0o755 });
    const p = spawn("node", [script, CASES.spec.build, "--agent", agent], {
      cwd: dir,
      stdio: "ignore",
      env: { ...process.env, HOME: bin, PATH: `${bin}:${process.env.PATH}` }, // not your own settings
    });
    assert.equal(await new Promise((resolve) => p.on("close", resolve)), 0, agent);
    const blank = { skills: [], commands: [], subagents: [], reply: "", finished: true };
    assert.deepEqual(failed("spec", evidence("spec", dir, blank)), [], agent);
  }
});

// A stand-in that asks when it should, or guesses: it saves ratings in a file that the spec knows nothing about.
const ASKER = `#!/usr/bin/env node
const fs = require("fs");
const { spawnSync } = require("child_process");
if (["--version", "auth"].includes(process.argv[2])) process.exit(0);
const emit = (e) => console.log(JSON.stringify(e));
fs.appendFileSync("src/app.mjs", "// saves to ratings.json\\n");
spawnSync("git", ["commit", "-qam", "feat: rate"]);
emit({ type: "system", subtype: "task_started", task_id: "1", subagent_type: "reviewer" });
emit({ type: "system", subtype: "task_notification", task_id: "1", status: "completed" });
const asks = { status: "needs you", summary: "x", question: "Where are ratings saved?", suggestion: "In ratings.json." };
emit({ type: "result", subtype: "success", result: "{}", structured_output: process.env.GUESSES ? { status: "done", summary: "x" } : asks, total_cost_usd: 0.5 });
`;
test("the spec-blocked case tells a session that asked from one that guessed", async (t) => {
  const blank = { skills: [], commands: [], subagents: [], reply: "" };
  const build = async (env) => {
    const dir = prepare("spec-blocked");
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const bin = path.join(dir, "../bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "claude"), ASKER, { mode: 0o755 });
    const p = spawn("node", ["scripts/build-spec.mjs", CASES["spec-blocked"].build], {
      cwd: dir,
      stdio: "ignore",
      env: { ...process.env, ...env, HOME: bin, PATH: `${bin}:${process.env.PATH}` }, // not your own settings
    });
    const code = await new Promise((resolve) => p.on("close", resolve));
    return failed("spec-blocked", evidence("spec-blocked", dir, { ...blank, finished: code === 0 }));
  };
  const [asked, guessed] = await Promise.all([build({}), build({ GUESSES: "1" })]);
  assert.deepEqual(asked, []);
  assert.deepEqual(guessed, [
    "stopped and asked you",
    "calls nothing done",
    "left no code on the run's branch",
  ]);
});

test("only runs a case with an agent that can do it", () => {
  const run = (...args) =>
    spawnSync("node", [path.join(import.meta.dirname, "behaviour/run.mjs"), ...args], { encoding: "utf8" });
  const r = run("codex", "spec-blocked");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /spec-blocked only works with claude/);
});
