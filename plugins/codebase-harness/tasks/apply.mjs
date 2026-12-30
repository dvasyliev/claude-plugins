#!/usr/bin/env node
// Writes the chosen modules (modules.json, modules/) into the project in the current folder.
// Usage: node apply.mjs '{"stacks": ["nextjs"], "modules": [...], "skipChecks": [...], "docsLanguage": "English", "releaseOn": "push", "e2eOn": "push"}'
// An answer left out keeps its value from the last run (.claude/harness.json).
import { execSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { checkFolders, devPort, loadAnswers, packageManager, sourceDirs } from "./lib/answers.mjs";
import { chooseModules } from "./lib/choose.mjs";
import { dependabotConfig } from "./lib/dependabot.mjs";
import { editorSettings } from "./lib/editor.mjs";
import { moduleFiles, removeStale, writeFiles } from "./lib/files.mjs";
import { updateGitignore } from "./lib/gitignore.mjs";
import { harnessMd, writeHarnessJson } from "./lib/harness-files.mjs";
import { startLocal } from "./lib/local.mjs";
import { installPackages, installPython, runInstalls } from "./lib/install.mjs";
import { merge, unmerge } from "./lib/json-merge.mjs";
import { attempt, fail, readJson, write, writeJson } from "./lib/io.mjs";
import { takeOwnServers } from "./lib/mcp.mjs";
import { fillLibraryAnswers, librariesRule } from "./lib/libraries.mjs";
import { addDevPort, addPlaceFiles, choosePlace, folderIgnore, placeChecks, placeTransform, skipFolder, unionModules } from "./lib/places.mjs";
import { pluginPlan } from "./lib/plugins.mjs";
import { withReleaseAge } from "./lib/python.mjs";
import { auditedSkills, chosenSkills, ownedSkills, skillCommand, skillDir, userScope } from "./lib/skills.mjs";
import { applies, checkPaths, checkStacks } from "./lib/stacks.mjs";
import { makeUsage, onlyInstalledSkills, packageDependencies, pythonDepends, ruleScopes, scopeRule } from "./lib/usage.mjs";
import { checksWithCommands, ensureWorkspacePackage, packageOf, scriptsByPackage } from "./lib/workspace.mjs";

const root = join(import.meta.dirname, "..");
const old = readJson(".claude/harness.json", {});
const passed = JSON.parse(process.argv[2] || "{}");
const catalog = readJson(join(root, "modules.json"));
const answers = loadAnswers(catalog, old, passed);
const { version } = readJson(join(root, ".claude-plugin", "plugin.json"));
const stackIds = answers.stacks ?? [];
attempt(() => checkStacks(catalog, stackIds, answers.stackFolders));
checkFolders(answers.stackFolders);
const notes = [];
// Local mode (the `local` module): git sees no change, so only .claude/ files git does not track are written. Null without it.
const local = startLocal({ catalog, answers, old, stackIds, notes });
// package.json is needed only on a `js` stack.
const isJs = (stackId) => catalog.stacks[stackId].language === "js";
// A stack in a folder is a second place: it gets its own modules, files, scripts and checks (see lib/places.mjs); the root place
// holds the other stacks.
const [folderStack, folder] = Object.entries(answers.stackFolders)[0] ?? [];
const rootIds = stackIds.filter((id) => id !== folderStack);
const hasJs = rootIds.some(isJs);
// Checked before anything is written, so a failed run leaves the folder as it was.
if (stackIds.some((id) => catalog.stacks[id].language === "python") && !existsSync("pyproject.toml"))
  fail("pyproject.toml is missing; run this in the project folder");
// An add-on stack's workspace is an npm workspace.
const addons = stackIds.filter((id) => catalog.stacks[id].addon);
if (addons.length && packageManager(readJson("package.json", {})) === "pnpm") fail(`the ${addons[0]} stack needs npm in v1 (pnpm is not supported yet)`);
// The node stack may start without one (loose scripts next to Python): it gets a minimal one.
if (stackIds.includes("node") && !existsSync("package.json")) {
  writeJson("package.json", { name: basename(process.cwd()), private: true });
  console.log("harness: created package.json for the node stack");
}
if (hasJs && !existsSync("package.json")) fail("no package.json here; run this in the project folder");
const pkg = readJson("package.json", {});
const srcDirs = sourceDirs(catalog, stackIds, old, passed, answers.stackFolders);
attempt(() => checkPaths("srcDirs", Object.values(srcDirs).flat()));
const { port, devPort: scriptPort } = devPort(pkg, hasJs);
const skip = new Set(answers.skipChecks);
const noInstall = Boolean(process.env.HARNESS_NO_INSTALL);
const pm = packageManager(pkg);

// A module with `detect.imports` (SQLite) applies to a stack only when its code imports the tool; the root stacks' code leaves the folder app out.
const usage = makeUsage({ srcDirs, languageOf: (id) => catalog.stacks[id].language, exclude: folder ? [folder] : [] });
const rootPlace = chooseModules({ catalog, answers, stackIds: rootIds, srcDirs, pkg, extraDirs: folder ? srcDirs[folderStack] : [], imports: usage });
const { stacksOf, perStack, wanted } = rootPlace;
const place = folder && choosePlace({ catalog, answers, stackId: folderStack, folder, srcDirs, imports: usage });
const folderModules = place ? place.modules : [];
const modules = unionModules(catalog, rootPlace.modules, folderModules);
const entries = [...rootPlace.modules, ...folderModules];
if (place && rootPlace.modules.some(([id]) => id === "playwright") && folderModules.some(([id]) => id === "playwright"))
  fail(`playwright in both the root and ${folder} is not supported`);
const folderPort = place ? devPort(place.pkg, true, basename(folder)) : {};
// A chosen module that applies to no stack only because the code does not use its tool yet writes nothing and is kept in `waiting`.
const waiting = [...new Set([...rootPlace.wanted, ...(place?.wanted ?? [])])].filter(
  (id) =>
    !modules.some(([m]) => m === id) &&
    Object.values(catalog.modules[id].by ?? {}).some((layer) => layer.detect?.imports) &&
    stackIds.some((stackId) => applies(catalog.modules[id], stackId, catalog, existsSync, pkg, () => [stackId])),
);
const onLanguage = (language) => perStack.filter(([stackId]) => catalog.stacks[stackId].language === language).map(([, result]) => result);
const collectIn = (list, key) => list.flatMap(([, m]) => m[key] ?? []);
const collect = (key) => collectIn(rootPlace.modules, key);
const collectAll = (key) => collectIn(entries, key);

const files = moduleFiles(root, catalog, rootPlace.modules, stacksOf);
if (place) addPlaceFiles(files, root, catalog, place);
// Two files have no source file: the libraries rule comes from the `libraries` answers, and the Dependabot config from the
// stacks (one file can name only package managers the project has, which per-language files cannot do for JS + Python).
const applied = (id) => rootPlace.modules.some(([m]) => m === id);
if (applied("libraries")) {
  files[".claude/rules/harness/libraries.md"] = null;
  fillLibraryAnswers(root, catalog, rootIds, wanted, answers, notes);
}
if (place?.wanted.has("libraries")) {
  files[`.claude/rules/harness/${folderStack}/libraries.md`] = null;
  fillLibraryAnswers(root, catalog, [folderStack], place.wanted, answers, notes);
}
if (applied("dependency-updates")) files[".github/dependabot.yml"] = null;
local?.keepFiles(files);
// An install or skill with `when` comes only when one of its `files` exists or the named `libraries` answer names its value
// (an answer may be a library the user typed, such as "shadcn/ui").
// In the folder place the files are the folder's.
const named = (section, name) => String(answers.libraries[section] ?? "").toLowerCase().includes(name);
// `when` also takes `dependencies` (a package.json of the project lists one) and `pythonDependencies` (pyproject.toml or a
// requirements file does); one of its conditions is enough. An entry's `unless: { libraries: [section, ...] }` drops it when
// one of those sections already names a library (the libraries rule covers it), and an `optional` one comes only when answered in `optionalSkills`.
// A skill in `removedSkills` (the user removed it as unused) never comes back until the answer drops it.
const packageNames = packageDependencies();
const matchesIn = (has) => (when) =>
  (when.files ?? []).some((path) => has(path)) ||
  Object.entries(when.libraries ?? {}).some(([section, name]) => named(section, name)) ||
  (when.dependencies ?? []).some((name) => packageNames.has(name)) ||
  pythonDepends(when.pythonDependencies ?? []);
const matches = matchesIn((path) => existsSync(path));
const folderMatches = place ? matchesIn(place.has) : () => false;
const chosenLibrary = (section) => !["", "none"].includes(String(answers.libraries[section] ?? "none"));
const keep = (list, ok) =>
  list.filter((e) => (!e.when || ok(e.when)) && !(e.unless?.libraries ?? []).some(chosenLibrary) && (!e.optional || answers.optionalSkills.includes(e.skill)) && !answers.removedSkills.includes(e.skill));
// Other authors' skills go into the project (`project` scope) or once per machine into ~/.claude/skills (`user`).
const scope = answers.skillsScope;
const home = homedir();
// A skill not installed yet installs only when no skills.sh audit fails it.
const chosen = chosenSkills([...keep(collect("skills"), matches), ...keep(collectIn(folderModules, "skills"), folderMatches)], () => true, answers.skipSkills);
const skills = noInstall ? chosen : await auditedSkills(chosen, { installed: (e) => existsSync(skillDir(e.skill, scope, home)), notes });
for (const id of waiting) notes.push(`${id}: no code uses its tool yet, so it writes nothing; run the update again once the code does`);
// A project from before a skill became optional keeps it only when the update passes it in `optionalSkills`.
if (!old.optionalSkills && !passed.optionalSkills)
  for (const e of collect("skills").filter((e) => e.optional && (old.skills ?? []).includes(e.skill))) notes.push(`${e.skill}: now an optional skill, so it is not kept; pass it in optionalSkills to keep it`);
// Plugins: installed once for the user, enabled in the project.
const userPlugins = readJson(join(home, ".claude/plugins/installed_plugins.json"), { plugins: {} }).plugins;
const installedPlugins = new Set(Object.keys(userPlugins).filter((id) => userPlugins[id].some((p) => p.scope === "user")));
const plugins = pluginPlan([...new Set(collectAll("plugins"))], answers.pluginIds, installedPlugins);
const installs = [
  ...collect("install").filter(({ when }) => !when || matches(when)),
  ...plugins.commands.map((command) => ({ command })),
  ...skills.map((e) => ({ command: skillCommand(e, scope), creates: [skillDir(e.skill, scope, home)] })),
];
// The folder place's installs run in the folder: what they create is listed with the folder in front.
const folderInstalls = keep(collectIn(folderModules, "install"), folderMatches);
const paths = [
  ...new Set([
    ...Object.keys(files),
    ...installs.flatMap((i) => i.creates ?? []).filter((path) => !isAbsolute(path)),
    ...folderInstalls.flatMap((i) => i.creates ?? []).map((path) => join(folder, path)),
  ]),
];
// In `user` scope a project copy of a chosen skill stays until setup asks: the personal copy wins over it.
const projectCopies = scope === "user" ? skills.map((e) => `.claude/skills/${e.skill}`).filter((path) => existsSync(path)) : [];

// What the previous run wrote, so what no module needs any more goes too.
// A harness.json from before `merged` lists the scripts, plugins and permissions it set instead.
const previous = {
  paths: [],
  mcp: [],
  merged: local ? {} : {
    "package.json": { scripts: Object.fromEntries((old.scripts ?? []).map((name) => [name, pkg.scripts?.[name]])) },
    ".claude/settings.json": { enabledPlugins: Object.fromEntries((old.plugins ?? []).map((p) => [p, true])), permissions: old.permissions ?? {} },
  },
  ...old,
};

// What the harness wrote last, by path: the base for the next merge, kept in .claude/harness.json.
// Before 0.28 it was a folder of copies, .claude/harness-base/; its files move in here.
const legacyBase = ".claude/harness-base";
const base = { ...old.base };
if (existsSync(legacyBase)) {
  for (const d of readdirSync(legacyBase, { recursive: true, withFileTypes: true })) {
    if (!d.isFile() || d.name.endsWith(".new")) continue;
    base[relative(legacyBase, join(d.parentPath, d.name))] ??= readFileSync(join(d.parentPath, d.name), "utf8");
  }
}

// Earlier versions wrote the rules to .claude/rules/<name>.md; now they go to .claude/rules/harness/. Each one moves with the
// project's edits (its base moves too, so the next merge runs at the new path). When both exist the new one wins and the old stays.
for (const path of paths) {
  const old = path.replace(/^\.claude\/rules\/harness\//, ".claude/rules/");
  if (old === path || !previous.paths.includes(old)) continue;
  // The new path counts as the harness's from now on, as the old one did.
  previous.paths = previous.paths.filter((p) => p !== old);
  if (!existsSync(old)) continue;
  if (existsSync(path)) {
    notes.push(`${old}: the harness rule is now ${path}, which exists too; the old file stays, merge it into the new one and delete it`);
    delete base[old];
    continue;
  }
  mkdirSync(dirname(path), { recursive: true });
  renameSync(old, path);
  previous.paths.push(path);
  if (old in base) base[path] = base[old];
  delete base[old];
  notes.push(`${old}: moved to ${path}`);
}
// The old generated summary .claude/rules/harness.md is rewritten as .claude/rules/harness/harness.md.
if (!local && existsSync(".claude/rules/harness.md") && readFileSync(".claude/rules/harness.md", "utf8").includes("codebase-harness plugin")) rmSync(".claude/rules/harness.md");

const stays = removeStale(previous.paths, [...paths, ...projectCopies], base, notes);
// A hook script the harness no longer brings (it runs from the plugin) but the project edited stays, and so does its entry in
// .claude/settings.json: the entry is left out of what is taken back. The plugin's hook skips itself while the project registers its own.
const settingsHooks = previous.merged[".claude/settings.json"]?.hooks;
for (const [event, entries] of Object.entries(settingsHooks ?? {})) {
  const mine = (entry) => stays.some((path) => entry.hooks?.some((h) => h.command?.includes(path)));
  settingsHooks[event] = entries.filter((entry) => !mine(entry));
  for (const path of stays) if (entries.some((e) => e.hooks?.some((h) => h.command?.includes(path)))) notes.push(`.claude/settings.json: its entry for ${path} stays, and that hook runs from the project, not from the plugin`);
}
for (const path of projectCopies) notes.push(`${path}: the copy in ~/.claude/skills wins; setup asks whether to delete this one`);
if (scope === "user") userScope({ skills: skills.map((e) => e.skill), known: old.skillsScope === "user" ? (old.skills ?? []) : [], home, notes });
else if (old.skillsScope === "user" && ownedSkills(home).length)
  notes.push(`machine skills the harness owns: ${ownedSkills(home).join(", ")}; setup offers to remove them`);
const renderFile = (path) =>
  path === ".github/dependabot.yml" ? dependabotConfig(catalog, rootIds, folder ? [folder] : [])
  : place && path === `.claude/rules/harness/${folderStack}/libraries.md` ? librariesRule(root, catalog, [folderStack], place.wanted, answers, notes, folder)
  : librariesRule(root, catalog, rootIds, wanted, answers, notes);
// A rule's `paths` narrow to the folders that use its tool (`scopedRules`), and a skills rule lists only the skills installed
// (a skill the user took from a plugin instead counts as installed).
const scopes = ruleScopes(catalog, rootPlace, usage);
const knownSkills = new Set(Object.values(catalog.modules).flatMap((m) => [m, ...Object.values(m.by ?? {})].flatMap((part) => (part.skills ?? []).map((e) => e.skill))));
const installedSkills = new Set([...skills.map((e) => e.skill), ...answers.skipSkills]);
const placed = placeTransform(folder, folderStack);
const transform = (path, text) => {
  let out = path in scopes ? scopeRule(placed(path, text), scopes[path]) : placed(path, text);
  // The weekly run of the whole end-to-end suite; its e2e step skips the suite on a push.
  if (path === ".github/workflows/ci.yml" && applied("playwright") && answers.e2eOn === "ci-weekly")
    out = out.replace("  pull_request:\n", '  pull_request:\n  schedule:\n    - cron: "0 4 * * 1" # every Monday: the whole end-to-end suite\n  workflow_dispatch:\n');
  // Xcode and the simulators are only on a macOS runner.
  if (path === ".github/workflows/ci.yml" && stackIds.includes("swift")) return out.replace("runs-on: ubuntu-latest", "runs-on: macos-latest");
  return path.startsWith(".claude/rules/") ? onlyInstalledSkills(out, knownSkills, installedSkills) : out;
};
writeFiles(files, base, previous.paths, renderFile, notes, transform);

// Scripts: one a module brings on a `js` stack goes into its package's package.json (the root's, or an add-on stack's
// workspace's) and runs through the package manager; the rest (on `python` only) run their `command` as written, its
// first word from `npx -y <npx>` when the script names one. `scripts`: the root's and the `python` ones, in module order.
const byPackage = scriptsByPackage(catalog, perStack);
const workspaces = addons.map((id) => catalog.stacks[id].package);
const scripts = Object.assign({}, ...perStack.map(([stackId, r]) => Object.fromEntries(Object.entries(r.scripts ?? {}).filter(([, s]) => packageOf(catalog, stackId, s) === "."))));
const inPackage = new Set(Object.keys(byPackage["."]));
const direct = (name) => (scripts[name].npx ? scripts[name].command.replace(/^\S+/, `npx -y ${scripts[name].npx}`) : scripts[name].command);
const commandsOf = (pkgScripts = {}) => Object.fromEntries(Object.entries(pkgScripts).map(([name, s]) => [name, s.command]));
for (const dir of workspaces) if (ensureWorkspacePackage(dir, pkg)) notes.push(`created ${dir}/package.json`);
// package.json scripts (and the workspaces), .claude/settings.json, .mcp.json servers and the editor settings: the modules'
// keys are set, the project's own are kept. A project with no package.json and no `js` stack gets none.
const editor = rootPlace.modules.find(([id]) => id === "editor")?.[1];
const folderScripts = place ? scriptsByPackage(catalog, place.perStack)["."] : {};
const settings = merge(
  entries.reduce((all, [, m]) => merge(all, m.settings ?? {}), {}),
  { ...(Object.keys(plugins.enabled).length && { enabledPlugins: plugins.enabled }), ...(skills.length && { skillOverrides: Object.fromEntries(skills.map((e) => [e.skill, "on"])) }) },
);
const merged = local ? { ".claude/settings.local.json": settings } : {
  ...((hasJs || existsSync("package.json")) && {
    "package.json": { scripts: commandsOf(byPackage["."]), ...(workspaces.length && { workspaces }) },
  }),
  ...Object.fromEntries(workspaces.map((dir) => [`${dir}/package.json`, { scripts: commandsOf(byPackage[dir]) }])),
  ...(place && { [`${folder}/package.json`]: { scripts: commandsOf(folderScripts) } }),
  ".claude/settings.json": settings,
  ".mcp.json": { mcpServers: Object.assign({}, ...entries.map(([, m]) => m.mcpServers ?? {})) },
  ...(editor && { ".vscode/settings.json": editorSettings(editor.editor, answers.editor) }),
};
// A server the project runs its own way (its command or args are not what the harness wrote) is the project's from now on:
// merged by key, it would get the harness args next to its own.
const ownServers = local ? [] : takeOwnServers(merged[".mcp.json"].mcpServers, previous, notes);
// A file the previous run merged into and this one does not (an add-on stack's workspace that went, the editor module) is
// only taken back, and goes when nothing is left in it. A file that is not plain JSON (comments) is left as it is.
for (const path of new Set([...Object.keys(merged), ...Object.keys(previous.merged)])) {
  if (!(path in merged) && !existsSync(path)) continue;
  const add = merged[path] ?? {};
  let json;
  try {
    json = readJson(path, {});
  } catch {
    notes.push(`${path} is not plain JSON (comments?), so the harness left it as it is; add by hand: ${JSON.stringify(add)}`);
    if (previous.merged[path]) merged[path] = previous.merged[path];
    else delete merged[path];
    continue;
  }
  unmerge(json, previous.merged[path] ?? {}, add);
  const kept = [];
  const out = merge(json, add, kept);
  if (!(path in merged) && !Object.keys(out).length) rmSync(path);
  else write(path, JSON.stringify(out, null, 2) + "\n");
  for (const k of kept) notes.push(`${path}: the project's ${k.key} stays ${JSON.stringify(k.project)}; the harness one is ${JSON.stringify(k.harness)}`);
}

// The `dev` script serves on the port when it names none.
if (port && !scriptPort) {
  const json = readJson("package.json");
  json.scripts.dev += ` --port ${port}`;
  writeJson("package.json", json);
  notes.push(`package.json: the dev script now serves on port ${port}: ${json.scripts.dev}`);
}

if (folderPort.port && !folderPort.devPort) addDevPort(folder, folderPort.port, notes);

// .mcp.json: a server an install added goes with its module too; with no servers left, the file goes.
const mcpNames = local ? [] : [...collectAll("mcp"), ...Object.keys(merged[".mcp.json"].mcpServers)].filter((name) => !ownServers.includes(name));
if (!local) {
  const mcp = { mcpServers: {}, ...readJson(".mcp.json", {}) };
  for (const name of previous.mcp) if (!mcpNames.includes(name) && !ownServers.includes(name)) delete mcp.mcpServers[name];
  if (Object.keys(mcp.mcpServers).length) writeJson(".mcp.json", mcp);
  else rmSync(".mcp.json", { force: true });
}

const ignoresAdded = updateGitignore([...new Set([...collect("gitignore"), ...collectIn(folderModules, "gitignore").map((line) => folderIgnore(line, folder))])], previous.gitignore, local?.excludeFile);

// .claude/harness.json: what the hooks read, and what this run wrote.
// The hooks run `command` as written: a package.json script through the project's package manager, else the script's own command
// (a file check gets the file as its last argument).
const checks = [...checksWithCommands(catalog, perStack, "checks", pm, direct, skip), ...(place ? placeChecks(place, "checks", skip) : [])];
const folderFileChecks = place ? placeChecks(place, "fileChecks", skip) : [];
const fileChecks = [...skipFolder(checksWithCommands(catalog, perStack, "fileChecks", pm, direct, skip), folderFileChecks, folder), ...folderFileChecks];
// Reports are commands for audits; the hooks do not run them. The key is there only when a module brings one.
const reports = collect("reports");
writeHarnessJson({
  version,
  stacks: stackIds,
  srcDirs,
  modules: modules.map(([id]) => id),
  skills: skills.map((e) => e.skill),
  skillsScope: scope,
  skipSkills: answers.skipSkills,
  // The optional skills the user ticked; the key's presence tells the update skill it asked already.
  optionalSkills: answers.optionalSkills,
  ...(answers.removedSkills.length && { removedSkills: answers.removedSkills }),
  ...(waiting.length && { waiting }),
  pluginIds: answers.pluginIds,
  skipChecks: [...skip],
  docsLanguage: answers.docsLanguage,
  libraries: answers.libraries,
  // When the releases module releases: on a push of the default branch ("push") or by hand ("manual").
  ...(modules.some(([id]) => id === "releases") && { releaseOn: answers.releaseOn }),
  // Where the playwright module runs the whole end-to-end suite: before a push ("push") or on CI ("ci"), with only the
  // changed test files before a push.
  ...(modules.some(([id]) => id === "playwright") && { e2eOn: answers.e2eOn }),
  // The files whose change needs new screenshots (hooks/ui-check.sh), only when the user named them: without the answer the hook
  // finds them by the stacks' `ui`.
  ...(modules.some(([id]) => id === "ui-check") && answers.uiPaths && { uiPaths: answers.uiPaths }),
  // Which parts of the editor settings the editor module writes: "nest" (config files grouped) and "hide" (caches hidden).
  ...(editor && { editor: answers.editor }),
  port,
  ...(place && { stackFolders: answers.stackFolders, ...(folderPort.port && { stackPorts: { [folderStack]: folderPort.port } }) }),
  checks,
  fileChecks,
  ...(reports.length && { reports }),
  paths,
  merged,
  mcp: mcpNames,
  gitignore: ignoresAdded,
  base,
});
rmSync(legacyBase, { recursive: true, force: true });

// Before 0.29 the always-loaded summary was .claude/harness.md.
if (!local) rmSync(".claude/harness.md", { force: true });
write(
  ".claude/rules/harness/harness.md",
  harnessMd({
    modules,
    docsLanguage: answers.docsLanguage,
    paths,
    port,
    pm,
    ...(place && { stackFolders: answers.stackFolders, stackPorts: { [folderStack]: folderPort.port } }),
    commands: [
      ...Object.entries(scripts).map(([name, s]) => (inPackage.has(name) ? `${pm} run ${name}`.padEnd(24) : `${direct(name)}  `) + `# ${s.description}`),
      ...workspaces.flatMap((dir) => Object.entries(byPackage[dir] ?? {}).map(([name, s]) => `${pm} run -w ${dir} ${name}  `.padEnd(24) + `# ${s.description}`)),
      ...Object.entries(folderScripts).map(([name, s]) => `npm --prefix ${folder} run ${name}  `.padEnd(24) + `# ${s.description}`),
      "bash .claude/hooks/check-all.sh --force  # every check, in full",
    ],
  }),
);

// The harness hooks must be executable (the project's own files next to them keep their mode), and git must use
// .githooks/ (when a module brings git hooks) even before the next install; without them, git goes back to the
// project's own hooks. A project whose git hooks live elsewhere (husky) keeps them there, and so does one in local mode.
for (const path of Object.keys(files)) {
  if (/(^|\/)(\.claude\/hooks|\.githooks)\//.test(path) && existsSync(path)) chmodSync(path, 0o755);
}
if (!local) try {
  const hooksPath = execSync("git config core.hooksPath || true", { encoding: "utf8" }).trim();
  if (!existsSync(".githooks")) {
    if (hooksPath === ".githooks") execSync("git config --unset core.hooksPath");
  } else if (!hooksPath || hooksPath === ".githooks") execSync("git config core.hooksPath .githooks", { stdio: "ignore" });
  else notes.push(`git runs its hooks from ${hooksPath}, so the harness git hooks in .githooks/ do not run; call them from there`);
} catch {
  // Not a git repo yet; the install runs `prepare` later.
}

// A tool reads its own file before pyproject.toml, so the settings the project has there stop counting.
if (stackIds.some((id) => catalog.stacks[id].language === "python")) {
  const pyproject = readFileSync("pyproject.toml", "utf8");
  const tables = [["ruff", "ruff.toml"], ["pytest.ini_options", "pytest.ini"], ["pyright", "pyrightconfig.json"], ["basedpyright", "pyrightconfig.json"], ["coverage", ".coveragerc"]];
  for (const [table, file] of tables)
    if (paths.includes(file) && new RegExp(`^\\[tool\\.${table.replace(".", "\\.")}[\\].]`, "m").test(pyproject))
      notes.push(`pyproject.toml has [tool.${table}]; ${file} now wins, so move its settings there`);
  // Like `.npmrc` on a `js` stack: a new package version installs only a day after its release. The project's own value stays.
  const withAge = withReleaseAge(pyproject);
  if (withAge !== pyproject) {
    write("pyproject.toml", withAge);
    notes.push('pyproject.toml: [tool.uv] exclude-newer = "1 day" (needs uv 0.9.17+); run `uv lock` so the lockfile records it');
  }
}

console.log(`harness ${version}: ${modules.map(([id]) => id).join(", ")} on ${stackIds.join(", ")}`);
if (place && modules.some(([id]) => id === "ci")) notes.push(`CI does not run the checks of ${folder} yet`);
for (const note of notes) console.log(`harness: ${note}`);

// Packages last, so every file above is written even when the install fails.
// Each package's dev dependencies: the root's from the `js` stacks that are not add-ons, a workspace's from its stack.
// Prettier runs from the root, also on a folder app's files, so the folder's Prettier plugins go to the root too.
const devDependenciesOf = (has) => perStack.filter(([stackId]) => has(stackId)).flatMap(([, result]) => result.devDependencies ?? []);
const folderPrettierPlugins = (place?.perStack ?? []).flatMap(([, result]) => result.devDependencies ?? []).filter((name) => name.startsWith("prettier-plugin-"));
installPackages({ pm, pkg, devDependencies: [...new Set([...devDependenciesOf((id) => isJs(id) && !catalog.stacks[id].addon), ...folderPrettierPlugins])], noInstall });
if (place) {
  const devDependencies = place.perStack.flatMap(([, result]) => result.devDependencies ?? []);
  installPackages({ pm: "npm", pkg: readJson(`${folder}/package.json`), devDependencies, noInstall, prefix: folder });
}
for (const id of addons) {
  const dir = catalog.stacks[id].package;
  installPackages({ pm, pkg: readJson(`${dir}/package.json`), devDependencies: devDependenciesOf((stackId) => stackId === id), noInstall, workspace: dir });
}
installPython({ stackIds, catalog, pyDevDependencies: onLanguage("python").flatMap((m) => m.devDependencies ?? []), noInstall });
runInstalls(installs, noInstall);
runInstalls(folderInstalls, noInstall, folder);
