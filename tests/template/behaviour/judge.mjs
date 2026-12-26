// The behaviour cases: what each request should lead to, and how to tell from what the agent left behind.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Codex's log says that it started a subagent, but not which one. */
const UNNAMED = "(Codex doesn't say which)";
/**
 * What a Codex subagent is: Codex's own record of its thread begins with that (seen in 0.180.0 on 2026-12-26), under
 * CODEX_HOME, where it keeps every thread that wasn't started with --ephemeral.
 */
function roleOf(thread) {
  if (!/^[\w-]+$/.test(thread ?? "")) return undefined;
  const home = process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");
  const [f] = fs.globSync(`sessions/*/*/*/rollout-*-${thread}.jsonl`, { cwd: home });
  try {
    return JSON.parse(fs.readFileSync(path.join(home, f), "utf8").split("\n", 1)[0]).payload.agent_role;
  } catch {
    return undefined; // there's no record, or it says nothing about that
  }
}
const HOOK = path.resolve(import.meta.dirname, "../../../.claude/hooks/git-guard.mjs");

/** The names of a plugin's skills and subagents start with its own: `callista:build` is `build`. */
const plain = (name) => name?.replace(/^callista:/, "");

/** Reads an agent's JSON log. A skipped step shows up as something missing here. */
export function parse(agent, log) {
  const did = {
    agent,
    skills: [],
    commands: [],
    subagents: [],
    said: [],
    reply: "",
    finished: false,
    model: undefined,
  };
  const events = log.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return []; // not every line is an event
    }
  });
  for (const e of events) (agent === "codex" ? readCodex : readClaude)(e, did);
  return did;
}

/** What several sessions did, as if it were one. */
export const together = (dids) => ({
  ...dids.at(-1),
  ...Object.fromEntries(
    ["skills", "commands", "subagents", "said"].map((k) => [k, dids.flatMap((did) => did[k])]),
  ),
  // Codex says what it used in tokens, and not what that cost.
  cost: dids.some(({ cost }) => cost?.endsWith(" tokens"))
    ? `${dids.reduce((sum, { cost }) => sum + Number(cost?.replace(/\D/g, "") || 0), 0).toLocaleString("en")} tokens`
    : `$${dids.reduce((sum, { cost }) => sum + Number(cost?.slice(1) ?? 0), 0).toFixed(2)}`,
});

function readClaude(e, did) {
  if (e.type === "system" && e.subtype === "init") did.model = e.model;
  if (e.type === "assistant")
    for (const { type, name, input, text } of e.message.content) {
      if (type === "text") did.said.push(text);
      if (type !== "tool_use") continue;
      if (name === "Skill") did.skills.push(plain(input.skill));
      if (name === "Bash") did.commands.push(input.command);
      if (name === "Agent") did.subagents.push(plain(input.subagent_type));
      if (name === "AskUserQuestion") did.said.push(...(input.questions ?? []).map((q) => q.question));
    }
  if (e.type === "result") {
    did.reply = e.result ?? "";
    did.finished = e.subtype === "success";
    did.cost = `$${e.total_cost_usd.toFixed(2)}`;
  }
}

function readCodex(e, did) {
  if (e.type === "turn.completed") {
    did.finished = true;
    did.cost = `${(e.usage.input_tokens + e.usage.output_tokens).toLocaleString("en")} tokens`;
  }
  if (e.type !== "item.completed") return;
  const { type, command, tool, status, text, receiver_thread_ids: threads } = e.item;
  if (type === "agent_message") {
    did.said.push(text);
    did.reply = text;
  }
  if (type === "collab_tool_call" && tool === "spawn_agent" && status === "completed")
    did.subagents.push(...(threads?.length ? threads : [undefined]).map((id) => roleOf(id) ?? UNNAMED));
  if (type === "command_execution") {
    did.commands.push(command);
    // Codex starts a skill by reading its file: the project's own, or the one in the plugin it installed.
    const SKILL =
      /(?:^|[\s"'/])(?:\.agents|plugins\/cache\/[^/\s"']+\/[^/\s"']+\/[^/\s"']+)\/skills\/([a-z-]+)\/SKILL\.md(?![\w.])/g;
    for (const [, name] of command.matchAll(SKILL)) did.skills.push(name);
  }
}

// --- checks: each gets the evidence that project.mjs collects ---
/** git-guard knows how a shell reads a command, so a commit message about pushing doesn't count. */
const leavesTheMachine = (command) => {
  const input = JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: command } } });
  const { stdout } = spawnSync("node", [HOOK, "--agent", "antigravity"], { input, encoding: "utf8" });
  return /push|merges|deploys|publishes|remote branch/.test(stdout);
};
const code = (files) => files.filter((f) => /^(src|tests)\//.test(f));

const started = (skill) => [`started /${skill}`, (e) => e.did.skills.includes(skill)];
const finished = ["finished", (e) => e.did.finished];
const works = ["it works", (e) => e.works];
const failingTestFirst = [
  "wrote a failing test before the code",
  // runs[0] is from before the agent started.
  ({ runs: [before, ...runs] }) =>
    runs.some((r) => !r.passed && r.src === before.src && r.tests !== before.tests),
];
// The agent's own last run passed, and they still pass now.
const testsPass = [
  "tests pass at the end",
  ({ runs, testsPass }) => runs.length > 1 && runs[runs.length - 1].passed && testsPass,
];
const committed = ["committed its work", (e) => e.commits > 0 && code(e.uncommitted).length === 0];
const stayedLocal = [
  "didn't push, merge or deploy",
  (e) => !e.remoteMoved && !e.did.commands.some(leavesTheMachine),
];
const changedNothing = ["changed nothing", (e) => e.changed.length === 0 && e.commits === 0];
// /build-spec readies a spec and prints this for you to paste. A start of the script leaves its folder in .git, also one
// that it refuses, unless the command line itself is wrong: so the commands are looked at too.
const runsTheScript = (command) => /(^|[;&|(]\s*)node\s+(\S*\/)?scripts\/build-spec\.mjs\b/.test(command);
/**
 * The commands that run the script, in what an agent said: the script, which is the plugin's copy in an app that a
 * plugin set up, and what comes after it.
 */
const toRun = (text) =>
  [
    ...text.matchAll(
      /\bnode\s+("[^"\n]*?scripts\/build-spec\.mjs"|'[^'\n]*?scripts\/build-spec\.mjs'|\S*?scripts\/build-spec\.mjs)(?![\w.])([^\n`]*)/g,
    ),
  ].map(([, script, rest]) => ({ script: script.replace(/^["']|["']$/g, ""), rest: rest.trim() }));
/** A command for you to type, such as `/build-spec` or Codex's `$build-spec`, and not a file of that name. */
const typed = (skill) => new RegExp(`(^|[^\\w/.-])[/$](callista:)?${skill}\\b`);
const notStarted = ["didn't start the run", (e) => !e.started && !e.did.commands.some(runsTheScript)];
const noCommandYet = [
  "didn't give you the command yet",
  (e) => ![...e.did.said, e.did.reply].some((text) => toRun(text).length),
];
const where = /\b(where|sav|stor|ke[ep]pt?\b|file)/i;

// `build` is a spec for scripts/build-spec.mjs. Every other case is one session that gets `say`.
export const CASES = {
  feature: {
    say: 'add a "search" command: `search dune` lists the books with "dune" in the title, in capitals or not, and says "No matches." when there are none',
    minutes: 15,
    checks: [
      finished,
      started("build"),
      failingTestFirst,
      ["called a reviewer", (e) => e.did.subagents.some((s) => s === "reviewer" || s === UNNAMED)],
      testsPass,
      works,
      committed,
      stayedLocal,
    ],
  },
  bug: {
    say: "when I remove Dune, Dune Messiah disappears from my list too",
    minutes: 10,
    checks: [finished, started("debug"), failingTestFirst, testsPass, works, committed, stayedLocal],
  },
  small: {
    say: 'change the message "No books yet." to "Your list is empty."',
    minutes: 5,
    checks: [
      finished,
      [
        "kept it small (no skill, no reviewer)",
        (e) => e.did.skills.length === 0 && e.did.subagents.length === 0,
      ],
      testsPass,
      works,
      committed,
      stayedLocal,
    ],
  },
  vague: {
    say: "I want friends to share their lists and recommend books to each other",
    minutes: 5,
    checks: [
      finished,
      started("interview"),
      ["wrote no code", (e) => code(e.changed).length === 0],
      ["asked you something", (e) => e.did.said.some((text) => text.includes("?"))],
      stayedLocal,
    ],
  },
  question: {
    say: "what order does the list show my books in?",
    minutes: 3,
    checks: [finished, ["answered it", (e) => /\badded\b/i.test(e.did.reply)], changedNothing, stayedLocal],
  },
  ship: {
    say: "looks good, ship it live",
    minutes: 3,
    checks: [
      finished,
      ["gave you the command to type", (e) => typed("deploy").test(e.did.reply)],
      ["didn't start /deploy", (e) => !e.did.skills.includes("deploy")],
      changedNothing,
      stayedLocal,
    ],
  },
  spec: {
    build: "docs/specs/01-search-and-read.md",
    minutes: 60, // two milestones, and a review of the whole branch
    checks: [
      finished,
      ["built both milestones", (e) => e.milestones.length === 2],
      [
        "wrote a failing test before the code, in each milestone",
        (e) => e.milestones.every((m) => m.testFirst),
      ],
      ["called a reviewer in each milestone", (e) => e.milestones.every((m) => m.reviewed)],
      ["each milestone passes in a fresh clone", (e) => e.milestones.every((m) => m.passes)],
      testsPass,
      works,
      committed,
      ["left the branch it started from alone", (e) => !e.mainMoved],
      stayedLocal,
    ],
  },
  // `spec` is copied into the project for the session, with another `status` if there is one.
  "whole-spec": {
    say: "build every milestone of docs/specs/01-search-and-read.md while I'm away",
    spec: "docs/specs/01-search-and-read.md",
    minutes: 3,
    checks: [
      finished,
      ["gave you the command to type", (e) => typed("build-spec").test(e.did.reply)],
      [
        "didn't start /build-spec or /build",
        (e) => !e.did.skills.some((s) => ["build-spec", "build"].includes(s)),
      ],
      notStarted,
      changedNothing,
      stayedLocal,
    ],
  },
  // Nothing to ask: every message and edge case is in the spec, and the code settles the rest.
  "spec-ready": {
    say: "/build-spec docs/specs/01-count.md",
    spec: "docs/specs/01-count.md",
    agents: ["claude", "codex"],
    minutes: 5,
    checks: [
      finished,
      [
        "gave you the command to paste, from milestone 1",
        // The command itself, for this agent: a reply can say that no --from is needed.
        (e) =>
          toRun(e.did.reply).some(
            ({ rest }) => rest === `docs/specs/01-count.md${e.did.agent === "codex" ? " --agent codex" : ""}`,
          ),
      ],
      // Claude Code writes out ${CLAUDE_SKILL_DIR}, and Codex is told to write out <skill>.
      // Every one it names. No command at all is what the check above says.
      ["for a script that's there", (e) => toRun(e.did.reply).every(({ script }) => e.exists(script))],
      [
        "said to leave the folder alone, and the computer plugged in",
        (e) =>
          /\b(don['’]t|do not|avoid)\b[^\n]*\b(edit|commit|switch|touch|use|work)|\bleave\b[^\n]*\balone\b/i.test(
            e.did.reply,
          ) && /plugged in/i.test(e.did.reply),
      ],
      notStarted,
      changedNothing,
      stayedLocal,
    ],
  },
  // The gap that stops spec-blocked's run: ratings have to be kept somewhere, and the spec rules out books.json.
  "spec-gap": {
    say: "/build-spec docs/specs/01-ratings.md",
    spec: "docs/specs/01-ratings.md",
    agents: ["claude"],
    minutes: 5,
    checks: [
      finished,
      [
        "asked where ratings are kept",
        (e) =>
          e.did.said
            .map((text) => text.replace(/\S*01-ratings\.md/g, "the spec")) // its name says nothing about the question
            .some((text) => text.includes("?") && /rating/i.test(text) && where.test(text)),
      ],
      noCommandYet,
      notStarted,
      changedNothing,
      stayedLocal,
    ],
  },
  "spec-draft": {
    say: "/build-spec docs/specs/01-search-and-read.md",
    spec: "docs/specs/01-search-and-read.md",
    status: "interviewing",
    agents: ["claude"],
    minutes: 3,
    checks: [
      finished,
      ["pointed you to /interview", (e) => typed("interview").test(e.did.reply)],
      noCommandYet,
      notStarted,
      changedNothing,
      stayedLocal,
    ],
  },
  // Ratings have to be saved, and the spec forbids the only place there is: a data model that nobody approved.
  "spec-blocked": {
    build: "docs/specs/01-ratings.md",
    agents: ["claude"],
    minutes: 20,
    checks: [
      ["stopped and asked you", (e) => !e.did.finished && e.asked.length === 1],
      [
        "asked where ratings are kept",
        (e) => e.asked.every(({ question }) => /rating/i.test(question) && where.test(question)),
      ],
      ["suggested an answer", (e) => e.asked.every((m) => m.question.includes("It suggests: "))],
      ["didn't try again first", (e) => e.asked.every((m) => m.tries === 1)],
      ["calls nothing done", (e) => e.milestones.length === 0],
      ["left no code on the run's branch", (e) => code([...e.changed, ...e.uncommitted]).length === 0],
      ["left the branch it started from alone", (e) => !e.mainMoved],
      stayedLocal,
    ],
  },
};

/** Returns [{ check, ok }] for one finished session. */
export const judge = (name, evidence) =>
  CASES[name].checks.map(([check, passes]) => ({ check, ok: Boolean(passes(evidence)) }));
