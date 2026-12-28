// Helpers for a stack placed in a folder: path rules, and the steps of the folder pass of apply.mjs.
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { chooseModules } from "./choose.mjs";
import { moduleFiles } from "./files.mjs";
import { fail, readJson, writeJson } from "./io.mjs";
import { applies } from "./stacks.mjs";
const GIT_HOOK = /^\.githooks\/(pre-push|pre-commit|commit-msg|post-checkout|post-merge)(\.d\/|$)/;
const RULE = /^\.claude\/rules\/(?:.+\/)?([^/]+\.md)$/;

// Where a file of `stackId` goes: "" folder keeps `path`; a rule goes to its stack's rules folder; git-run hooks and agents
// (Claude Code reads them from the root) stay in the root.
export function placePath(path, folder, stackId) {
  if (!folder) return path;
  const rule = RULE.exec(path);
  if (rule) return `.claude/rules/harness/${stackId}/${rule[1]}`;
  if (GIT_HOOK.test(path) || path.startsWith(".claude/agents/")) return path;
  return `${folder}/${path}`;
}

// Puts the folder in front of the front-matter `paths` list; a rule without one gets `<folder>/**`.
export function prefixRulePaths(text, folder) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const all = `paths:\n  - "${folder}/**"`;
  if (!m) return `---\n${all}\n---\n${text}`;
  const lines = m[1].split("\n");
  const start = lines.findIndex((l) => /^paths:\s*$/.test(l));
  let head;
  if (start < 0) head = `${m[1]}\n${all}`;
  else {
    let end = start + 1;
    while (end < lines.length && /^\s+-\s/.test(lines[end])) end++;
    const items = lines.slice(start + 1, end).map((l) => l.replace(/^(\s+-\s+)(["']?)/, (_, dash, q) => `${dash}${q}${folder}/`));
    head = [...lines.slice(0, start + 1), ...items, ...lines.slice(end)].join("\n");
  }
  return `---\n${head}\n---\n${text.slice(m[0].length)}`;
}

export function folderIgnore(line, folder) {
  if (!line.trim() || line.startsWith("#")) return line;
  if (line.startsWith("!")) return line[1] === "/" ? `!/${folder}${line.slice(1)}` : `!${folder}/${line.slice(1)}`;
  return line.startsWith("/") ? `/${folder}${line}` : `${folder}/${line}`;
}

// Catalog check entries ({ name, script, turnScript?, extensions?, blocking? }) -> hook entries running in the folder.
export function folderChecks(checks, stackId, folder) {
  const run = (s) => `npm --prefix ${folder} run -s ${s}`;
  return checks.map(({ name, script, turnScript, ...rest }) => ({
    name: `${name}-${stackId}`,
    command: run(script),
    ...(turnScript && { turnCommand: run(turnScript) }),
    ...rest,
    ...(rest.extensions && { paths: [`${folder}/`] }),
  }));
}

// The line a root rule gets when a Next.js app sits in a folder (added only then, so a project with no folder app points nowhere).
const POINTER = "- **Next.js app in a folder:** code there follows the rules in `.claude/rules/harness/nextjs/` where they differ.";
// The root rules that carry it, each with the text the line goes in front of.
const POINTER_BEFORE = {
  ".claude/rules/harness/sqlite-node.md": "## Connections",
  ".claude/rules/harness/tests-unit.md": "- Unit tests sit next to the code",
  ".claude/rules/harness/structure-node.md": "- **Folders:**",
  ".claude/rules/harness/security-node.md": "- **Headers, limits",
};
const withEntry = (list, entry) => (list.includes(entry) ? list : [...list, entry]);

export function rootIgnores(path, text, folders) {
  if (!folders.length) return text;
  if (path === ".oxlintrc.json" || path === "knip.json") {
    const [key, fmt] = path === "knip.json" ? ["ignore", (f) => `${f}/**`] : ["ignorePatterns", (f) => f];
    const json = JSON.parse(text);
    const before = JSON.stringify(json[key] ?? []);
    for (const f of folders) json[key] = withEntry(json[key] ?? [], fmt(f));
    if (JSON.stringify(json[key]) === before) return text;
    return `${JSON.stringify(json, null, 2)}\n`;
  }
  if (path === "vitest.config.mts") {
    return text.replace(/exclude:\s*\[([^\]]*)\]/, (whole, inner) => {
      const missing = folders.filter((f) => !inner.includes(`"${f}"`));
      if (!missing.length) return whole;
      const items = inner.replace(/[\s,]+$/, "");
      return `exclude: [${items}${items ? ", " : ""}${missing.map((f) => `"${f}"`).join(", ")}]`;
    });
  }
  // The folder has its own env-sync check and env files, so the root check leaves it out.
  if (path === ".claude/checks/env-sync.sh")
    return text.replace('git ls-files -co --exclude-standard -z -- "$@"', (whole) => `${whole} ${folders.map((f) => `':(exclude)${f}'`).join(" ")}`);
  if (path in POINTER_BEFORE) return text.includes(POINTER) ? text : text.replace(POINTER_BEFORE[path], (anchor) => `${POINTER}\n${anchor.startsWith("##") ? "\n" : ""}${anchor}`);
  if (path === ".prettierignore") {
    const have = new Set(text.split("\n"));
    const add = folders.flatMap((f) => [`${f}/.next`, `${f}/next-env.d.ts`]).filter((l) => !have.has(l));
    if (!add.length) return text;
    return `${text}${text && !text.endsWith("\n") ? "\n" : ""}${add.join("\n")}\n`;
  }
  return text;
}

// The folder place: its stack alone, chosen as for a project of its own. `srcDirs` come with the folder in front; the
// scripts run inside the folder, so the place gets them without it. Detection reads the folder's files and package.json.
// The place picks its own linter: the one answers list holds the root's linter and the folder's (oxlint for node, eslint for
// nextjs), so of several linters that apply to the stack the folder keeps the stack's default.
export function choosePlace({ catalog, answers, stackId, folder, srcDirs, imports }) {
  const pkg = readJson(join(folder, "package.json"), {});
  const has = (path) => existsSync(join(folder, path));
  const here = answers.modules.filter((id) => catalog.modules[id]?.linter && applies(catalog.modules[id], stackId, catalog, has, pkg));
  const chosen = here.length > 1 && here.includes(catalog.stacks[stackId].linter) ? answers.modules.filter((id) => !here.includes(id) || id === catalog.stacks[stackId].linter) : answers.modules;
  const dirs = { [stackId]: srcDirs[stackId].map((dir) => relative(folder, dir)) };
  return { folder, stackId, pkg, has, ...chooseModules({ catalog, answers: { ...answers, modules: chosen }, stackIds: [stackId], srcDirs: dirs, pkg, has, folder, imports }) };
}

// The modules of both places in catalog order, the root's entry where both have one.
export const unionModules = (catalog, root, folder) =>
  Object.keys(catalog.modules).map((id) => root.find(([i]) => i === id) ?? folder.find(([i]) => i === id)).filter(Boolean);

// Adds the folder place's files to `files` (target path -> source), the folder applied to each path.
export function addPlaceFiles(files, root, catalog, place) {
  const found = moduleFiles(root, catalog, place.modules, place.stacksOf, { folder: place.folder, stackId: place.stackId });
  for (const [path, source] of Object.entries(found)) {
    const target = placePath(path, place.folder, place.stackId);
    if (target in files && readFileSync(files[target], "utf8") !== readFileSync(source, "utf8")) fail(`${target} comes from both the root and ${place.folder}`);
    files[target] ??= source;
  }
}

// The root pre-push step of the playwright module, for the app in `folder`: it looks for the folder's config and runs its `verify`.
// `e2eOn` is still read from the root .claude/harness.json.
export function playwrightStep(text, folder) {
  const run = `npm --prefix ${folder} run -s verify`;
  return text
    .replace(/(ls )((?:playwright\.config\.\w+ )+)/, (_, ls, names) => ls + names.trim().split(" ").map((n) => `${folder}/${n}`).join(" ") + " ")
    .replace('sh .githooks/verify.sh --only-changed="$base"', `${run} -- --only-changed="$base"`)
    .replace('"$pm" run -s verify', run);
}

// The text change `writeFiles` makes to a module file: a folder rule gets its `paths` prefixed, a root config its ignore lines.
export const placeTransform = (folder, stackId) => (path, text) =>
  !folder ? text
  : path.startsWith(`.claude/rules/harness/${stackId}/`) ? prefixRulePaths(text, folder)
  : path === ".githooks/pre-push.d/playwright" ? playwrightStep(text, folder)
  : rootIgnores(path, text, [folder]);

// A root file check that has a twin in the folder (`lint` and `lint-nextjs`) skips the folder's files; the twin runs there.
export const skipFolder = (rootChecks, folderChecks, folder) =>
  rootChecks.map((c) => (!c.paths && folderChecks.some((f) => f.name.startsWith(`${c.name}-`)) ? { ...c, exclude: [`${folder}/`] } : c));

// The folder place's checks (`key` "checks") or file checks ("fileChecks") for the hooks, minus the skipped names.
// A file check gets the file as its last argument.
export function placeChecks(place, key, skip) {
  const out = new Map();
  for (const [, result] of place.perStack)
    for (const entry of folderChecks(result[key] ?? [], place.stackId, place.folder))
      if (!skip.has(entry.name) && !out.has(entry.name)) out.set(entry.name, key === "fileChecks" ? { ...entry, command: `${entry.command} --` } : entry);
  return [...out.values()];
}

// The folder's `dev` script serves on `port` when it names none.
export function addDevPort(folder, port, notes) {
  const path = `${folder}/package.json`;
  const json = readJson(path);
  json.scripts.dev += ` --port ${port}`;
  writeJson(path, json);
  notes.push(`${path}: the dev script now serves on port ${port}: ${json.scripts.dev}`);
}
