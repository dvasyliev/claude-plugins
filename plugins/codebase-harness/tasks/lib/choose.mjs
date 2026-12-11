import { existsSync } from "node:fs";
import { attempt, fail } from "./io.mjs";
import { applies, combine, effective } from "./stacks.mjs";

// Selected modules plus the required ones, and the `auto` ones whose `detect` matches (package.json or files),
// in catalog order, with exactly one linter per chosen stack that some linter module applies to.
// Also returns `wanted`, the ids chosen before the stacks narrow them (a module with no stack to apply to is still wanted).
// In a stack's `folder`, detection reads `has` and the folder's `pkg`, and a `root: true` module brings only its `by.<stack>` fields.
// At the root, a `root: true` module also lists the folder's `extraDirs` in its `{srcDirs}`.
// `imports(stackId, names)` says which folders of the stack's code import a name, for a module with `detect.imports`.
export function chooseModules({ catalog, answers, stackIds, srcDirs, pkg, has = existsSync, folder = "", extraDirs = [], imports }) {
  const detected = (m) =>
    Object.entries(m.detect ?? {}).some(([field, names]) => names.some((name) => (field === "files" ? has(name) : name in (pkg[field] ?? {}))));
  const wanted = new Set(answers.modules);
  for (const [id, m] of Object.entries(catalog.modules)) {
    if (m.required || (m.auto && detected(m))) wanted.add(id);
    else if (m.auto) wanted.delete(id);
  }
  for (const id of wanted) {
    const m = catalog.modules[id];
    if (!m) fail(`unknown module "${id}"`);
  }
  // Each module on the chosen stacks it applies to: its own fields with `by.<language>` and `by.<stack>` merged over them,
  // for each of those stacks. A module that applies to none of them is not installed.
  // What a module brings on a `js` stack and on a `python` one is kept apart too: scripts and dev dependencies.
  const appliesTo = (m, stackId) => applies(m, stackId, catalog, has, pkg, imports);
  const stacksOf = {};
  const modules = [];
  const perStack = [];
  for (const [id, m] of Object.entries(catalog.modules)) {
    if (!wanted.has(id)) continue;
    stacksOf[id] = stackIds.filter((stackId) => appliesTo(m, stackId));
    // `{srcDirs}` in the module's own fields: the folders of the stacks it applies to.
    const dirs = Object.fromEntries(stacksOf[id].map((stackId) => [stackId, srcDirs[stackId]]));
    const results = stacksOf[id].map((stackId) => effective(m, stackId, catalog, dirs, m.root ? (folder ? { onlyStack: true } : { extraDirs }) : {}));
    results.forEach((result, i) => perStack.push([stacksOf[id][i], result]));
    if (stacksOf[id].length) modules.push([id, attempt(() => combine(results))]);
  }
  for (const stackId of stackIds) {
    const linters = Object.entries(catalog.modules).filter(([, m]) => m.linter && appliesTo(m, stackId)).map(([id]) => id);
    if (linters.length && modules.filter(([id, m]) => m.linter && stacksOf[id].includes(stackId)).length !== 1)
      fail(`choose one linter for ${stackId} of ${linters.join(", ")} (default: ${catalog.stacks[stackId].linter})`);
  }
  return { modules, stacksOf, perStack, wanted };
}
