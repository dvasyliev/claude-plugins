import { existsSync } from "node:fs";
import { basename } from "node:path";
import { renameModules } from "./stacks.mjs";

// Answers from before stacks name one `framework`; it becomes `stacks: [framework]`.
const withStacks = ({ framework, ...a }) => (framework && !a.stacks ? { ...a, stacks: [framework] } : a);

export function loadAnswers(catalog, old, passed) {
  // srcDirs are settled per stack in sourceDirs: an update that passes one stack's folders keeps the others'.
  // libraries are kept per section: an update that passes the new sections' answers keeps the others'.
  const answers = { modules: [], skipChecks: [], docsLanguage: "English", libraries: {}, releaseOn: "push", e2eOn: "push", editor: ["nest", "hide"], skillsScope: "project", skipSkills: [], pluginIds: {}, ...withStacks(old), ...withStacks(passed) };
  answers.libraries = { ...old.libraries, ...passed.libraries };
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
const defaultDirs = (stack) => stack.srcLayouts?.find((l) => existsSync(l.when))?.srcDirs ?? stack.srcDirs;
export function sourceDirs(catalog, stackIds, old, passed) {
  return Object.fromEntries(
    stackIds.map((id) => {
      const stack = catalog.stacks[id];
      const stored = old.srcDirs?.[id];
      const given = passed.srcDirs?.[id] ?? (stored && !defaults(stack).some((d) => sameDirs(d, stored)) ? stored : undefined);
      return [id, given ?? defaultDirs(stack)];
    }),
  );
}

// The dev server port the hooks and the end-to-end tests use: the one the `dev` script sets, else one from the
// folder name, so projects on one machine rarely share it (the `dev` script then gets it in apply.mjs). No `dev` script, or no
// `js` stack, no port.
const portIn = (script) => Number(script?.match(/(?:^|\s)(?:--port|-p)[\s=]*(\d+)/)?.[1]) || undefined;
const folderPort = () => 3000 + [...basename(process.cwd())].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000, 0);
export function devPort(pkg, hasJs) {
  const devPort = portIn(pkg.scripts?.dev);
  const port = hasJs && pkg.scripts?.dev ? (devPort ?? folderPort()) : undefined;
  return { port, devPort };
}

// The project's package manager: pnpm when it has a pnpm lockfile or says so in `packageManager`, else npm.
export const packageManager = (pkg) => (existsSync("pnpm-lock.yaml") || String(pkg.packageManager ?? "").startsWith("pnpm") ? "pnpm" : "npm");
