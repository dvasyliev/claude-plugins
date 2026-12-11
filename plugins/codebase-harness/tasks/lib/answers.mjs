import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { fail, readJson } from "./io.mjs";
import { renameModules } from "./stacks.mjs";

// Answers from before stacks name one `framework`; it becomes `stacks: [framework]`.
const withStacks = ({ framework, ...a }) => (framework && !a.stacks ? { ...a, stacks: [framework] } : a);

export function loadAnswers(catalog, old, passed) {
  // srcDirs are settled per stack in sourceDirs: an update that passes one stack's folders keeps the others'.
  // libraries are kept per section: an update that passes the new sections' answers keeps the others'.
  const answers = { modules: [], skipChecks: [], docsLanguage: "English", libraries: {}, releaseOn: "push", e2eOn: "push", editor: ["nest", "hide"], skillsScope: "project", skipSkills: [], optionalSkills: [], removedSkills: [], pluginIds: {}, stackFolders: {}, ...withStacks(old), ...withStacks(passed) };
  answers.libraries = { ...old.libraries, ...passed.libraries };
  // A module that waits for the code to use its tool (`waiting` in harness.json) stays chosen until then.
  if (!passed.modules && old.waiting) answers.modules = [...answers.modules, ...old.waiting];
  // Modules renamed since the project's last run (`renamed` in modules.json) go by their new names; a new name that
  // applies to none of the chosen stacks is not installed (in chooseModules), like any such module.
  answers.modules = renameModules(answers.modules, catalog.renamed);
  return answers;
}

// Each chosen stack's source folders: the answer, else the stack's default: the folders of its first `srcLayouts`
// entry whose `when` path exists (Next.js inside src/), else its `srcDirs`. Stored folders equal to a default, now or
// before (`pastSrcDirs`), are not an answer: they follow the default, so a project that moves into src/, or a new
// default folder, needs none.
const sameDirs = (a, b) => a.length === b.length && a.every((dir, i) => dir === b[i]);
const defaults = (stack) => [stack.srcDirs, ...(stack.pastSrcDirs ?? []), ...(stack.srcLayouts ?? []).map((l) => l.srcDirs)];
const defaultDirs = (stack, folder) => stack.srcLayouts?.find((l) => existsSync(join(folder, l.when)))?.srcDirs ?? stack.srcDirs;
// A stack in a folder keeps its folders inside it: they come back with the folder in front (apps/reports/app).
// Stored or passed folders may already have it (harness.json keeps them so), and lose it first: the result is the same on every run.
export function sourceDirs(catalog, stackIds, old, passed, stackFolders = {}) {
  return Object.fromEntries(
    stackIds.map((id) => {
      const stack = catalog.stacks[id];
      const folder = stackFolders[id] ?? "";
      const inside = (dirs) => dirs?.map((dir) => (folder && dir.startsWith(`${folder}/`) ? dir.slice(folder.length + 1) : dir));
      const stored = inside(old.srcDirs?.[id]);
      const given = inside(passed.srcDirs?.[id]) ?? (stored && !defaults(stack).some((d) => sameDirs(d, stored)) ? stored : undefined);
      return [id, (given ?? defaultDirs(stack, folder)).map((dir) => (folder ? join(folder, dir) : dir))];
    }),
  );
}

// The dev server port the hooks and the end-to-end tests use: the one the `dev` script sets, else one from the
// folder name, so projects on one machine rarely share it (the `dev` script then gets it in apply.mjs). No `dev` script, or no
// `js` stack, no port.
const portIn = (script) => Number(script?.match(/(?:^|\s)(?:--port|-p)[\s=]*(\d+)/)?.[1]) || undefined;
const folderPort = (name) => 3000 + [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000, 0);
export function devPort(pkg, hasJs, name = basename(process.cwd())) {
  const devPort = portIn(pkg.scripts?.dev);
  const port = hasJs && pkg.scripts?.dev ? (devPort ?? folderPort(name)) : undefined;
  return { port, devPort };
}

// The project's package manager: pnpm when it has a pnpm lockfile or says so in `packageManager`, else npm.
export const packageManager = (pkg) => (existsSync("pnpm-lock.yaml") || String(pkg.packageManager ?? "").startsWith("pnpm") ? "pnpm" : "npm");

// A folder app needs its package.json, and npm: checked before anything is written.
export function checkFolders(stackFolders) {
  const folders = Object.values(stackFolders);
  if (!folders.length) return;
  for (const folder of folders) if (!existsSync(join(folder, "package.json"))) fail(`${folder}/package.json not found`);
  if (packageManager(readJson("package.json", {})) === "pnpm" || folders.some((folder) => existsSync(join(folder, "pnpm-lock.yaml"))))
    fail("a folder app needs npm; pnpm is not supported");
}
