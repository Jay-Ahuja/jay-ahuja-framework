#!/usr/bin/env node
// PreToolUse hook for Bash. settings.json permission rules match on how a command STARTS,
// so `git -C . push`, `cd x && git push`, `git -c a=b push` or `rm -fr` can slip past them.
// This hook reads the WHOLE command and answers:
//   deny: force-push, --no-verify, history-destroying deletes of the repo itself
//   ask:  push, reset --hard, clean -f, branch -D, rebase, rm -r -f (any spelling)
// Anything else: no decision (normal permission rules apply).
import { readFileSync } from "node:fs";

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // not our business; never block on a parse failure
}
const command = String(input?.tool_input?.command ?? "");

// Split into simple commands on ; && || | and newlines (good enough for policy; not a shell parser).
// Quotes are dropped so `bash -c "git push"` and `sh -c 'git push'` are seen as the commands they run.
const parts = command
  .replace(/["']/g, " ")
  .split(/;|&&|\|\||\||\n/)
  .map((p) => p.trim().replace(/^(?:\S*\/)?(?:bash|sh|zsh)\s+-c\s+/, ""))
  .filter(Boolean);

const findings = [];
for (const raw of parts) {
  // Drop leading env assignments and wrappers like `sudo`, `env X=1`, `command`, `exec`, `time`.
  const words = raw.split(/\s+/);
  while (
    words.length &&
    (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]) ||
      ["sudo", "env", "command", "exec", "time", "nohup"].includes(words[0]))
  )
    words.shift();
  const [bin, ...rest] = words;
  if (!bin) continue;

  if (/(^|\/)git$/.test(bin)) {
    // Skip git's global options to find the subcommand: -C <path>, -c <k=v>, --git-dir=..., --work-tree ..., etc.
    let i = 0;
    while (i < rest.length && rest[i].startsWith("-")) {
      if (["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(rest[i])) i += 2;
      else i += 1;
    }
    const sub = rest[i];
    const args = rest.slice(i + 1);
    const has = (...flags) =>
      args.some((a) => flags.includes(a) || flags.some((f) => f.startsWith("--") && a.startsWith(f + "=")));
    const shortFlag = (ch) => args.some((a) => /^-[a-zA-Z]+$/.test(a) && a.includes(ch));

    if (args.includes("--no-verify") || (sub === "commit" && shortFlag("n"))) {
      findings.push([
        "deny",
        `"${raw}" skips the pre-commit checks (--no-verify). Fix what the checks report instead.`,
      ]);
    }
    if (sub === "push") {
      // --force, -f (alone or combined like -fu), --force-with-lease, --mirror, or a +refspec
      const forced =
        has("--force", "--force-with-lease", "--force-if-includes", "--mirror") ||
        shortFlag("f") ||
        args.some((a) => a.startsWith("+"));
      if (forced)
        findings.push([
          "deny",
          `"${raw}" force-pushes, which can destroy history on the remote. Ask the user to do it themselves if it's really needed.`,
        ]);
      else if (has("--delete") || shortFlag("d") || args.some((a) => a.startsWith(":")))
        findings.push(["ask", `"${raw}" deletes a remote branch.`]);
      else findings.push(["ask", `"${raw}" pushes to the remote.`]);
    }
    if (sub === "reset" && has("--hard", "--merge", "--keep"))
      findings.push(["ask", `"${raw}" discards uncommitted work.`]);
    if (sub === "clean" && (shortFlag("f") || has("--force")))
      findings.push(["ask", `"${raw}" permanently deletes untracked files.`]);
    if (sub === "branch" && (shortFlag("D") || (has("--delete") && has("--force"))))
      findings.push(["ask", `"${raw}" force-deletes a branch.`]);
    if (sub === "rebase") findings.push(["ask", `"${raw}" rewrites history.`]);
    if ((sub === "checkout" || sub === "restore") && args.includes("."))
      findings.push(["ask", `"${raw}" discards local changes.`]);
    if (sub === "filter-branch" || sub === "filter-repo" || (sub === "update-ref" && shortFlag("d")))
      findings.push(["deny", `"${raw}" rewrites or deletes history.`]);
  }

  if (/(^|\/)rm$/.test(bin)) {
    const flags = rest.filter((a) => a.startsWith("-")).join("");
    const recursive = /r|R/.test(flags.replace(/--[a-z-]+/g, "")) || rest.includes("--recursive");
    const force = /f/.test(flags.replace(/--[a-z-]+/g, "")) || rest.includes("--force");
    const targets = rest.filter((a) => !a.startsWith("-"));
    if (recursive && targets.some((t) => /^(\/|~|\$HOME|\.git\/?$|\.\.?\/?$)/.test(t))) {
      findings.push(["deny", `"${raw}" would delete the home folder, root, the repo itself or its .git.`]);
    } else if (recursive && force) {
      findings.push(["ask", `"${raw}" deletes recursively without confirmation.`]);
    }
  }
}

if (findings.length === 0) process.exit(0);
const decision = findings.some(([d]) => d === "deny") ? "deny" : "ask";
const reason = findings
  .filter(([d]) => d === decision)
  .map(([, r]) => r)
  .join(" ");
process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: decision,
      permissionDecisionReason: `git-guard: ${reason}`,
    },
  }),
);
process.exit(0);
