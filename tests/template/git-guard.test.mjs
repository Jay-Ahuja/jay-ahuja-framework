// Tests for the git-guard PreToolUse hook. Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

const HOOK = path.resolve(import.meta.dirname, "../../.claude/hooks/git-guard.mjs");
const decide = (command) => {
  const r = spawnSync("node", [HOOK], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command } }),
  });
  assert.equal(r.status, 0, "the hook always exits 0 and answers in JSON");
  const out = r.stdout.toString();
  return out ? JSON.parse(out).hookSpecificOutput.permissionDecision : "none";
};

// [command, expected: deny | ask | none]
const cases = [
  // [command, expected: deny | ask | none]
  ["git status", "none"],
  ["git diff main...HEAD", "none"],
  ["git commit -m 'feat: x'", "none"],
  ["git log --oneline -5", "none"],
  ["git push", "ask"],
  ["git push origin main", "ask"],
  ["git -C . push", "ask"],
  ["git -c user.name=x push origin main", "ask"],
  ["cd app && git push", "ask"],
  ["npm test; git push", "ask"],
  ["GIT_TRACE=1 git push", "ask"],
  ["/usr/bin/git push", "ask"],
  ["git push --force", "deny"],
  ["git push -f origin main", "deny"],
  ["git push -fu origin main", "deny"],
  ["git push origin +main", "deny"],
  ["git push --force-with-lease", "deny"],
  ["git -C repo push --force", "deny"],
  ["git push origin :old-branch", "ask"],
  ["git commit --no-verify -m x", "deny"],
  ["git commit -nm x", "deny"],
  ["git commit -am 'fix'", "none"],
  ["git reset --hard HEAD~1", "ask"],
  ["git reset --soft HEAD~1", "none"],
  ["git clean -fd", "ask"],
  ["git branch -D old", "ask"],
  ["git checkout -- .", "ask"],
  ["git checkout main", "none"],
  ["git rebase main", "ask"],
  ["git filter-branch --all", "deny"],
  ["rm -rf node_modules", "ask"],
  ["rm -fr .next", "ask"],
  ["rm -r -f dist", "ask"],
  ["rm -f file.txt", "none"],
  ["rm -rf /", "deny"],
  ["rm -rf ~", "deny"],
  ["rm -rf .git", "deny"],
  ["sudo rm -rf $HOME", "deny"],
  ["rm -rf .", "deny"],
  ["echo 'git push' > notes.txt", "none"],
  ["bash -c 'git push --force'", "deny"],
  ['sh -c "git push"', "ask"],
  ["/bin/zsh -c 'rm -rf dist'", "ask"],
  ["git commit -m 'never git push --force'", "none"],
];

for (const [command, want] of cases) {
  test(`${want.padEnd(4)}  ${command}`, () => assert.equal(decide(command), want));
}

test("malformed input is ignored, never blocks", () => {
  const r = spawnSync("node", [HOOK], { input: "not json" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.toString(), "");
});
