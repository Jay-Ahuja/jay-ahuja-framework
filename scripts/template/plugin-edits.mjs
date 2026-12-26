// Where the plugins say something different from the template. scripts/template/plugins.mjs applies these.
//
// `from` must be in the file exactly once, or the build stops: when you reword a skill, reword it here too. `to` is one
// text for every agent, or one per agent. Write paths and commands the template's way (`docs/reference/…`, `/build`);
// the build turns them into each agent's own.

/**
 * Skills that aren't in the plugins. /template-sync compares an app with the template, and a plugin's app has no skills to
 * compare. /build-spec needs scripts/build-spec.mjs, which comes to the plugins in milestone 8 of
 * docs/specs/01-unattended-build.md. Until then, nothing in a plugin mentions it.
 */
export const LEFT_OUT = ["template-sync", "build-spec"];

/** Files a skill uses, copied into its folder: template path → path in the skill's folder. A folder ends in "/". */
export const BUNDLES = {
  "bootstrap-project": {
    "docs/reference/e2e-nextjs-sqlite/": "references/e2e-nextjs-sqlite/",
    "docs/reference/e2e-vite-indexeddb/": "references/e2e-vite-indexeddb/",
    "docs/reference/pre-commit/": "references/pre-commit/",
    "scripts/template/setup.mjs": "scripts/setup.mjs",
  },
  build: {
    "scripts/cross-review.mjs": "scripts/cross-review.mjs",
    ".claude/agents/reviewer.md": "references/reviewer.md", // the script reads it
  },
  deploy: { "docs/reference/deploy-wizard.sh": "references/deploy-wizard.sh" },
  grilling: { "docs/specs/TEMPLATE.md": "references/spec-template.md" },
  "parallel-plan": { "docs/tasks/TEMPLATE.md": "references/task-template.md" },
  retro: { "scripts/template-pr.mjs": "scripts/template-pr.mjs" },
};
/** Files a skill can use from another skill's folder. Its own bundle comes first. */
export const BORROWED = { "scripts/template/setup.mjs": "../bootstrap-project/scripts/setup.mjs" };

// What a skill starts with. A plugin is on in every project, also ones that have nothing to do with Callista, and an
// app can be opened in an agent it was never set up for.
const SETUP =
  "Run `git init` if this folder isn't a repository yet, then `node scripts/template/setup.mjs --app .`. It adds the files Callista needs and never changes one that's there. For each file under \"kept yours\" that isn't one of the project's own docs, compare the two and fold in what's missing, including the `Template:` line in AGENTS.md. Ask when they contradict each other.";
const NOT_SET_UP = "**If AGENTS.md has no `Template:` line, this project isn't set up for Callista";
const LEAVE_IT = "carry on with their request the way you would without it.";
const STAND_DOWN = `${NOT_SET_UP}, so don't follow this skill.** If the user typed its name, tell them to type \`/bootstrap-project <idea>\` first. Otherwise ${LEAVE_IT}`;
const INTERVIEW = `${NOT_SET_UP}.** If the user didn't type this skill's name, don't follow it: ${LEAVE_IT} If they did, set the project up first. ${SETUP}`;
const CLAUDE_SETTINGS =
  "**If only `.claude/settings.json` is missing,** another agent set this project up. Run `node scripts/template/setup.mjs --app .`, and tell the user what it added.";
// A name git-guard refuses like any .env file, and that no project has, so nothing is printed when git-guard is off.
const CODEX_GUARD =
  "**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node scripts/template/setup.mjs --app .`, and fold in what's missing from any `.codex/` file under \"kept yours\". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.";

/** The paragraphs a skill starts with. */
export function opening(skill, agent) {
  if (skill === "explain-code") return []; // it only reads, so it works anywhere
  const setUp = { "bootstrap-project": `**Add Callista's files first.** ${SETUP}`, interview: INTERVIEW }[
    skill
  ];
  return [
    setUp ?? STAND_DOWN,
    ...(agent === "claude" ? [CLAUDE_SETTINGS] : []),
    ...(agent === "codex" ? [CODEX_GUARD] : []),
  ];
}

export const SKILL_EDITS = {
  interview: [
    {
      from: "   - To build all of its milestones while they're away: `/build-spec <spec path>`, which only the user can start.\n",
      to: "",
    },
  ],
  "bootstrap-project": [
    { from: "Set up a new app from this template —", to: "Set up a new app —" },
    {
      from: "   **After copying, delete both folders from the project:** their placeholder imports break typecheck. Keep `docs/reference/deploy-wizard.sh` for `/deploy`. The harness has:",
      to: "   Copy only the files its README lists. The harness has:",
    },
    { from: "     - Add `docs/reference` to `.prettierignore`.\n", to: "" },
    {
      from: "   - Record where the app came from at the top of AGENTS.md: `Template: <template repo URL> v<contents of VERSION>`. Ask for the URL if the git remote doesn't show it. `/template-sync` and `/retro` use this line.",
      to: "   - Keep the `Template:` line that setup wrote at the top of AGENTS.md. `/retro` uses it.",
    },
    {
      from: '   - **Remove the template\'s own files**, listed under `templateOnly` in `template.json` (its README, contributor docs, template CI, template tests and checks, `VERSION`, which you just recorded, and `template.json` itself). Write a short README for the app instead: what it is, how to run it (the Commands), and "Built with <template URL>".',
      to: '   - Write a short README for the app: what it is, how to run it (the Commands), and "Built with <the URL in the Template line>".',
    },
    {
      from: '   - Add those commands to `allow` in .claude/settings.json (e.g. `"Bash(npm run e2e:*)"`, `"Bash(npm run db:seed:*)"`, `"Bash(npm run screens:*)"`, `"Bash(npx playwright:*)"`).\n',
      to: {
        claude:
          '   - Add those commands to `allow` in .claude/settings.json (e.g. `"Bash(npm run e2e:*)"`, `"Bash(npm run db:seed:*)"`, `"Bash(npm run screens:*)"`, `"Bash(npx playwright:*)"`).\n',
        codex: "",
        antigravity: "",
      },
    },
    {
      from: '   - Do the same for Codex in `.codex/rules/project.rules`, one line per command: `prefix_rule(pattern = ["npm", "run", "e2e"], decision = "allow")`. This runs them outside Codex\'s sandbox, which has no network, so list only this project\'s own scripts and never a bare `npm` or `npx`.\n',
      to: {
        claude: "",
        codex:
          '   - Allow those commands in `.codex/rules/project.rules`, one line per command: `prefix_rule(pattern = ["npm", "run", "e2e"], decision = "allow")`. This runs them outside Codex\'s sandbox, which has no network, so list only this project\'s own scripts and never a bare `npm` or `npx`.\n',
        antigravity: "",
      },
    },
    { from: "Run `node scripts/agent-files.mjs --check`. Commit, then", to: "Commit, then" },
  ],
  deploy: [
    {
      from: "from `docs/reference/deploy-wizard.sh` (or this project's copy)",
      to: "from `docs/reference/deploy-wizard.sh`",
    },
  ],
  retro: [
    {
      from: 'A problem the template has already fixed becomes "copy the template\'s fix", not a new proposal.',
      to: "A problem the template has already fixed isn't a new proposal: a fix to a skill or the reviewer comes with an update of the plugin, and any other becomes \"copy the template's fix\".",
    },
    {
      from: "After changing a skill or subagent in `.claude/`, run `node scripts/agent-files.mjs`, which updates the copies other agents read, and commit those too.",
      to: "The skills and the reviewer come from the Callista plugin, so a fix to one of them is a _template_ fix: never edit the installed plugin, because the next update replaces it.",
    },
  ],
};

const only = (agent) =>
  `The skills come from the Callista plugin for ${agent}. In an agent that doesn't have it, follow the rules below without them.`;

const NO_CLAUDE_SETTINGS =
  "## Enforced by .claude/settings.json (Claude Code only)\n\nThis project gets that file when it's set up for Claude Code too.\n";

/** Edits to the files setup writes into an app. */
export const APP_EDITS = {
  "AGENTS.md": [
    {
      from: "<!-- Template: <template repo URL> vX.Y.Z  (written by /bootstrap-project; used by /template-sync) -->",
      to: "Template: {TEMPLATE}",
    },
    { from: "`/template-sync` (template updates), ", to: "" },
    { from: "`/build-spec` (a whole spec, unattended), ", to: "" },
    {
      from: "reply with the exact command to type (in Codex: `$deploy`) and stop",
      to: "reply with the exact command to type and stop",
    },
    {
      from: "## Workflow\n",
      to: {
        claude: `## Workflow\n\n${only("Claude Code")}\n`,
        codex: `## Workflow\n\n${only("Codex")}\n`,
        antigravity: `## Workflow\n\n${only("Antigravity")}\n`,
      },
    },
  ],
  "docs/guardrails.md": [
    {
      from: "## Enforced by .claude/settings.json\n\n- **Blocked:** reading `.env` files, force-pushing.\n- **Needs your approval each time:** push, merge, rebase, `reset --hard`, `rm -rf`.\n- **Pre-approved:** read-only git commands, add and commit. Bootstrap adds the project's check, build, e2e and seed commands.\n",
      to: {
        claude:
          "## Enforced by .claude/settings.json\n\n- **Blocked:** reading `.env` files, force-pushing.\n- **Needs your approval each time:** push, merge, rebase, `reset --hard`, `rm -rf`.\n- **Pre-approved:** read-only git commands, add and commit. Bootstrap adds the project's check, build, e2e and seed commands.\n",
        codex: NO_CLAUDE_SETTINGS,
        antigravity: NO_CLAUDE_SETTINGS,
      },
    },
    {
      from: " _(To stop the permission prompt as well, move `Bash(git merge:*)` from `ask` to `allow` in .claude/settings.json. Codex always asks.)_",
      to: {
        claude:
          " _(To stop the permission prompt as well, move `Bash(git merge:*)` from `ask` to `allow` in .claude/settings.json.)_",
        codex: " _(Codex still asks you each time.)_",
        antigravity: "",
      },
    },
    {
      from: "## Enforced by the git-guard hook (.claude/hooks/git-guard.mjs)\n",
      to: {
        claude:
          "## Enforced by the git-guard hook (in the Callista plugin)\n\nIt runs in every project while the plugin is on, and in none while it's off or not installed.\n",
        codex: "## Enforced by the git-guard hook (.claude/hooks/git-guard.mjs)\n",
        antigravity:
          "## Enforced by the git-guard hook (in the Callista plugin)\n\nIt runs in every project while the plugin is on, and in none while it's off or not installed.\n",
      },
    },
    {
      from: "The same git-guard hook runs in both (`.codex/hooks.json`, `.agents/hooks.json`), and a test checks that the same commands are blocked, asked about or left alone in all three agents.",
      to: "**Each agent needs its own Callista plugin, and its own setup in this project.** Without them, nothing on this page protects the project in that agent. With them, the same commands are blocked, asked about or left alone in all three.",
    },
    {
      from: "After its own reviewer, `/build` also runs `scripts/cross-review.mjs`.",
      to: "After its own reviewer, `/build` also asks the other agent.",
    },
  ],
};
