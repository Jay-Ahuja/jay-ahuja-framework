#!/usr/bin/env node
// Builds the Claude Code, Codex and Antigravity plugins from the template's own files. Never edit plugins/ by hand.
//
//   node scripts/template/plugins.mjs            write them
//   node scripts/template/plugins.mjs --check    write nothing; exit 1 if any file is missing, out of date or left over
//
// Run scripts/agent-files.mjs first after changing a skill: the Codex and Antigravity plugins start from its copies.
//
//   plugins/claude        skills, reviewer, git-guard
//   plugins/codex         skills. The reviewer, git-guard and the approval rules go into each app: a Codex plugin can't
//                         carry all three, and git-guard relies on the rules it was made with.
//   plugins/antigravity   skills, reviewer, git-guard
//   .claude-plugin/marketplace.json, .agents/plugins/marketplace.json     where Claude Code and Codex find them
//
// Every plugin's bootstrap-project skill carries app-files/, which its setup script adds to an app.
import fs from "node:fs";
import path from "node:path";
import { APP_EDITS, BORROWED, BUNDLES, LEFT_OUT, SKILL_EDITS, opening } from "./plugin-edits.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CHECK = process.argv.includes("--check");
const NAME = "callista";
const REPO = "https://github.com/Jay-Ahuja/callista";
const DESCRIPTION =
  "A five-command workflow for building apps: interview, set up, build test-first with an independent review, polish and deploy.";
const AUTHOR = { name: "Jay Ahuja", url: "https://github.com/Jay-Ahuja" };

const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const walk = (dir) =>
  fs.existsSync(path.join(ROOT, dir))
    ? fs
        .readdirSync(path.join(ROOT, dir), { withFileTypes: true })
        .filter((e) => e.name !== ".DS_Store")
        .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    : [];
const toJson = (value) => `${JSON.stringify(value, null, 2)}\n`;
const VERSION = read("VERSION").trim();
const SKILLS = fs
  .readdirSync(path.join(ROOT, ".claude/skills"))
  .filter((s) => fs.existsSync(path.join(ROOT, ".claude/skills", s, "SKILL.md")));

const AGENTS = {
  claude: { command: (s) => `/${NAME}:${s}`, dir: "${CLAUDE_SKILL_DIR}", skills: ".claude/skills" },
  codex: { command: (s) => `$${NAME}:${s}`, dir: "<skill>", skills: ".agents/skills" },
  antigravity: { command: (s) => `/${s}`, dir: "<skill>", skills: ".agents/skills" },
};

// ---------------------------------------------------------------------------------------------
// 1. Text
// ---------------------------------------------------------------------------------------------
function applyEdits(file, text, edits, agent) {
  for (const { from, to } of edits ?? []) {
    const times = text.split(from).length - 1;
    if (times !== 1)
      throw new Error(
        `${file}: scripts/template/plugin-edits.mjs replaces this text, which is there ${times} times instead of once:\n    ${from.trim()}`,
      );
    const into = typeof to === "string" ? to : to[agent];
    if (into === undefined)
      throw new Error(
        `${file}: scripts/template/plugin-edits.mjs has no text for ${agent} in place of this:\n    ${from.trim()}`,
      );
    text = text.replace(from, () => into);
  }
  return text;
}
const COMMAND = new RegExp(`(^|[^\\w./<$-])/(${SKILLS.join("|")})(?![\\w/-])`, "gm");
function inAgentsWords(text, agent) {
  text = text.replace(COMMAND, (_, before, s) => before + AGENTS[agent].command(s));
  if (agent !== "antigravity") text = text.replaceAll("`grilling`", `\`${NAME}:grilling\``);
  if (agent === "claude") text = text.replaceAll("`reviewer` subagent", `\`${NAME}:reviewer\` subagent`);
  return text;
}

// The skill's own folder, until the text is finished.
const HERE = "@@SKILL@@";
// These are only in the template, so a skill that still mentions one would send the agent to a file the app doesn't have.
const TEMPLATE_ONLY =
  /docs\/reference|docs\/(specs|tasks)\/TEMPLATE|docs\/(GUIDE|start)|agent-files\.mjs|template\.json|template-sync|(?<!@@SKILL@@\/)scripts\/(cross-review|template-pr|template\/setup)\.mjs/;
function noTemplateFiles(file, text) {
  const found = text.split("\n").find((line) => TEMPLATE_ONLY.test(line));
  if (found)
    throw new Error(
      `${file}: mentions a file that's only in the template. Bundle it or reword it in scripts/template/plugin-edits.mjs:\n    ${found.trim().slice(0, 200)}`,
    );
}

const ONLY_USER = /^\*\*Only the user starts this skill\.\*\*.*\n\n/m;
function skillText(name, agent) {
  const file = `${AGENTS[agent].skills}/${name}/SKILL.md`;
  let text = read(file).replace(/^<!-- Generated from .* -->\n\n/m, "");
  text = applyEdits(file, text, SKILL_EDITS[name], agent);

  const files = Object.entries({ ...BORROWED, ...BUNDLES[name] });
  const bundled = (t) =>
    files.reduce(
      (t, [source, target]) =>
        t
          .split(`node ${source}`)
          .map((part) => part.replaceAll(source, `${HERE}/${target}`))
          .join(`node "${HERE}/${target}"`),
      t,
    );
  text = bundled(text);
  const start = opening(name, agent).map(bundled);
  const dir = AGENTS[agent].dir;
  if (dir === "<skill>" && [text, ...start].some((t) => t.includes(HERE)))
    start.unshift("Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.");
  const at = ONLY_USER.exec(text) ?? /^---\n[\s\S]*?\n---\n\n/.exec(text);
  const end = at.index + at[0].length;
  text = text.slice(0, end) + start.map((p) => `${p}\n\n`).join("") + text.slice(end);
  noTemplateFiles(file, text);
  return inAgentsWords(text, agent).replaceAll(HERE, () => dir);
}

// ---------------------------------------------------------------------------------------------
// 2. The files each app gets
// ---------------------------------------------------------------------------------------------
const APP_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  ".gitignore",
  ".claude/LICENSE",
  ".claude/rules/",
  "docs/GLOSSARY.md",
  "docs/architecture.md",
  "docs/guardrails.md",
  "docs/progress.md",
  "docs/requirements.md",
];
const AGENT_APP_FILES = {
  claude: [".claude/settings.json"],
  codex: [".claude/hooks/", ".codex/"],
  antigravity: [],
};
const expand = (paths) => paths.flatMap((p) => (p.endsWith("/") ? walk(p.slice(0, -1)) : [p]));

function appFile(file, agent) {
  let text = applyEdits(file, read(file), APP_EDITS[file], agent).replace(
    "{TEMPLATE}",
    `${REPO} v${VERSION}`,
  );
  if (file === ".claude/LICENSE")
    text = text.replace(/\([^)]*\)/, "(AGENTS.md, CLAUDE.md, .claude/, .codex/ and the files in docs/)");
  if (file === ".claude/settings.json") {
    const { hooks: _, ...settings } = JSON.parse(text); // the plugin runs git-guard
    settings.permissions.allow = settings.permissions.allow.map((r) =>
      r.replace(/^Skill\(/, `Skill(${NAME}:`),
    );
    text = toJson(settings);
  }
  text = text.replace(/^# Generated from .*$/m, "# From the Callista plugin.");
  if (/\.(md|toml)$/.test(file)) {
    noTemplateFiles(file, text);
    text = inAgentsWords(text, agent);
  }
  return text;
}
// See target() in setup.mjs, which turns this back.
const storedAs = (file) =>
  `${file
    .split("/")
    .map((part) => part.replace(/^\./, "dot-"))
    .join("/")}.tmpl`;

// ---------------------------------------------------------------------------------------------
// 3. Manifests and READMEs
// ---------------------------------------------------------------------------------------------
const MANIFEST = {
  name: NAME,
  version: VERSION,
  description: DESCRIPTION,
  author: AUTHOR,
  homepage: REPO,
  repository: REPO,
  license: "MIT",
};
const INSTALL = {
  claude: `claude plugin marketplace add Jay-Ahuja/callista\nclaude plugin install ${NAME}@${NAME}`,
  codex: `codex plugin marketplace add Jay-Ahuja/callista\ncodex plugin add ${NAME}@${NAME}`,
  antigravity: `git clone ${REPO}\nagy plugin install ./callista/plugins/antigravity`,
};
const UPDATE = {
  claude: `claude plugin marketplace update ${NAME}\nclaude plugin update ${NAME}@${NAME}`,
  codex: `codex plugin marketplace upgrade ${NAME}\ncodex plugin add ${NAME}@${NAME}`,
  antigravity: "git -C callista pull\nagy plugin install ./callista/plugins/antigravity",
};
const TITLE = { claude: "Claude Code", codex: "Codex", antigravity: "Antigravity" };
const PROTECTION = {
  claude:
    "**git-guard runs in every project while the plugin is on,** not only in Callista's. It blocks force-pushes and commands that print `.env` files, and asks before a push, a merge or a production deploy.",
  codex:
    "**This plugin has only the skills, so installing it protects nothing.** Setup adds git-guard, its approval rules and the reviewer to each app. They work once you trust the folder and approve the hook with `/hooks`.",
  antigravity:
    "**Not tested in Antigravity yet:** this plugin follows its documentation. git-guard runs in every project while the plugin is on. It blocks force-pushes and commands that print `.env` files, and asks before a push, a merge or a production deploy.",
};
const readme = (agent) =>
  inAgentsWords(
    `# Callista for ${TITLE[agent]}

${DESCRIPTION}

## Install

\`\`\`sh
${INSTALL[agent]}
\`\`\`

## Start an app

Open ${TITLE[agent]} in a new, empty folder and type:

\`\`\`
/bootstrap-project a reading list where I add books and mark them read
\`\`\`

It first adds the files Callista keeps in each app: AGENTS.md, the testing, frontend and backend rules, and the project docs. It never changes a file that's already there. In a project without them, the skills stand down, except \`/explain-code\`, which only reads.

## Good to know

${PROTECTION[agent]}

An app made from the Callista template already has its own copy of the skills. Don't use the plugin there.

## Update

\`\`\`sh
${UPDATE[agent]}
\`\`\`

This updates the plugin. It doesn't update the files it added to your apps.${
      LEFT_OUT[agent].includes("build-spec")
        ? ""
        : " To go on with a run after an update, ask `/build-spec` for its command again: the one a run printed names the old version's copy of the script."
    }

The full guide: ${REPO}/blob/main/docs/GUIDE.md. This folder is built from the files in ${REPO}, so send changes there.
`,
    agent,
  );

// ---------------------------------------------------------------------------------------------
// 4. Put the builds together: path → { content, mode }
// ---------------------------------------------------------------------------------------------
const out = new Map();
const put = (file, content, source) =>
  out.set(file, {
    content: Buffer.from(content),
    executable: source !== undefined && (fs.statSync(path.join(ROOT, source)).mode & 0o100) !== 0,
  });
const copy = (source, file, agent) =>
  put(
    file,
    source.endsWith(".md") ? inAgentsWords(read(source), agent) : fs.readFileSync(path.join(ROOT, source)),
    source,
  );

function plugin(agent) {
  const at = `plugins/${agent}`;
  put(`${at}/LICENSE`, read("LICENSE"));
  put(`${at}/README.md`, readme(agent));

  for (const name of SKILLS.filter((s) => !LEFT_OUT[agent].includes(s))) {
    const from = `${AGENTS[agent].skills}/${name}`;
    for (const f of walk(from)) {
      const rest = f.slice(from.length + 1);
      if (rest === "SKILL.md") put(`${at}/skills/${name}/SKILL.md`, skillText(name, agent));
      else if (rest !== "agents/openai.yaml") copy(f, `${at}/skills/${name}/${rest}`, agent);
      else if (agent === "codex")
        put(`${at}/skills/${name}/${rest}`, read(f).replace(/^# Generated from .*\n/, ""));
    }
    for (const [source, target] of Object.entries(BUNDLES[name] ?? {}))
      for (const f of expand([source]))
        copy(f, `${at}/skills/${name}/${f.replace(source, () => target)}`, agent);
  }
  for (const f of expand([...APP_FILES, ...AGENT_APP_FILES[agent]]))
    put(`${at}/skills/bootstrap-project/app-files/${storedAs(f)}`, appFile(f, agent));

  if (agent === "codex")
    return put(
      `${at}/plugin.json`,
      toJson({ $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", ...MANIFEST }),
    );

  const reviewer = agent === "claude" ? ".claude/agents/reviewer.md" : ".agents/agents/reviewer.md";
  put(
    `${at}/agents/reviewer.md`,
    inAgentsWords(read(reviewer).replace(/^<!-- Generated from .* -->\n\n/m, ""), agent),
  );
  for (const f of walk(".claude/hooks")) copy(f, `${at}/hooks/${path.basename(f)}`, agent);
  if (agent === "claude") {
    put(`${at}/.claude-plugin/plugin.json`, toJson(MANIFEST));
    put(
      `${at}/hooks/hooks.json`,
      toJson({ hooks: JSON.parse(read(".claude/settings.json")).hooks }).replace(
        "${CLAUDE_PROJECT_DIR}/.claude/hooks/",
        () => "${CLAUDE_PLUGIN_ROOT}/hooks/",
      ),
    );
  } else {
    put(
      `${at}/plugin.json`,
      toJson({
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        displayName: "Callista",
        ...MANIFEST,
      }),
    );
    put(`${at}/hooks.json`, read(".agents/hooks.json").replace("./.claude/hooks/", "./hooks/"));
  }
}

try {
  for (const agent of Object.keys(AGENTS)) plugin(agent);
} catch (e) {
  console.error(`plugins: nothing written. ${e.message}`);
  process.exit(1);
}
put(
  ".claude-plugin/marketplace.json",
  toJson({
    name: NAME,
    description: DESCRIPTION,
    owner: AUTHOR,
    plugins: [{ name: NAME, source: "./plugins/claude", description: DESCRIPTION }],
  }),
);
put(
  ".agents/plugins/marketplace.json",
  toJson({
    name: NAME,
    plugins: [
      {
        name: NAME,
        source: { source: "local", path: "./plugins/codex" },
        policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
        category: "Productivity",
      },
    ],
  }),
);

// ---------------------------------------------------------------------------------------------
// 5. Compare, then write
// ---------------------------------------------------------------------------------------------
const changes = [];
for (const [f, { content, executable }] of out) {
  const at = path.join(ROOT, f);
  if (!fs.existsSync(at)) changes.push([f, "missing"]);
  else if (!fs.readFileSync(at).equals(content) || ((fs.statSync(at).mode & 0o100) !== 0) !== executable)
    changes.push([f, "out of date"]);
}
for (const f of walk("plugins")) if (!out.has(f)) changes.push([f, "left over from something removed"]);

if (CHECK && changes.length) {
  console.error(
    `plugins: ${changes.length} problem(s)\n${changes.map(([f, why]) => `  - ${f}: ${why}`).join("\n")}\n` +
      "Run: node scripts/template/plugins.mjs, then commit the result.",
  );
  process.exit(1);
}
for (const [f] of changes) {
  const at = path.join(ROOT, f);
  const file = out.get(f);
  if (file) {
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, file.content);
    fs.chmodSync(at, file.executable ? 0o755 : 0o644);
  } else {
    fs.rmSync(at);
    for (let d = path.dirname(f); !fs.readdirSync(path.join(ROOT, d)).length; d = path.dirname(d))
      fs.rmdirSync(path.join(ROOT, d));
  }
}
console.log(
  CHECK ? `plugins: ok (${out.size} files)` : `plugins: ${changes.length} changed, ${out.size} in total`,
);
