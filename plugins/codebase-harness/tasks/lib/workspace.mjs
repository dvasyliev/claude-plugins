import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { writeJson } from "./io.mjs";

// The package a script goes into: "." (the root package.json) on a stack that is not an add-on, or for a script with
// `root: true`; else the add-on stack's npm workspace (its `package` folder).
export const packageOf = (catalog, stackId, script) => (catalog.stacks[stackId].addon && !script?.root ? catalog.stacks[stackId].package : ".");

// The scripts of the `js` stacks by package, in module order. A name can be in two packages: they are two package.json files.
export function scriptsByPackage(catalog, perStack) {
  const out = { ".": {} };
  for (const [stackId, result] of perStack) {
    if (catalog.stacks[stackId].language !== "js") continue;
    for (const [name, script] of Object.entries(result.scripts ?? {})) (out[packageOf(catalog, stackId, script)] ??= {})[name] = script;
  }
  return out;
}

// The checks (`key` "checks") or file checks ("fileChecks") the hooks run, by name in module order, each with its command:
// a root package.json script through the package manager, a workspace one with `-w <package>`, else `direct(script)`.
// A check with a `turnScript` also gets its `turnCommand`, which the Stop hook runs in its place (only the affected tests).
// A file check gets the file as its last argument, and on a workspace runs only on the workspace's files (`paths`),
// elsewhere on the `paths` its module names, if any.
export function checksWithCommands(catalog, perStack, key, pm, direct, skip) {
  const byPackage = scriptsByPackage(catalog, perStack);
  const entries = new Map();
  for (const [stackId, result] of perStack) {
    for (const { name, script, turnScript, ...rest } of result[key] ?? []) {
      if (skip.has(name) || entries.has(name)) continue;
      const pkg = packageOf(catalog, stackId, result.scripts?.[script]);
      const runOf = (s) => (pkg !== "." && s in (byPackage[pkg] ?? {}) ? `${pm} run -s -w ${pkg} ${s}` : s in byPackage["."] ? `${pm} run -s ${s}` : undefined);
      const run = runOf(script);
      if (key === "checks") entries.set(name, { name, command: run ?? direct(script), ...(turnScript && { turnCommand: runOf(turnScript) ?? direct(turnScript) }) });
      else entries.set(name, { name, command: run ? `${run} --` : direct(script), extensions: rest.extensions, blocking: rest.blocking, ...(run && pkg !== "." ? { paths: [`${pkg}/`] } : rest.paths && { paths: rest.paths }) });
    }
  }
  return [...entries.values()];
}

// An add-on stack's workspace needs its own package.json; a project that has one keeps it. Returns whether it was created.
export function ensureWorkspacePackage(dir, rootPkg) {
  const path = join(dir, "package.json");
  if (existsSync(path)) return false;
  const name = rootPkg.name ?? basename(process.cwd());
  mkdirSync(dir, { recursive: true });
  writeJson(path, {
    name: `${name}-desktop`,
    productName: name,
    version: "0.0.1",
    description: rootPkg.description ?? `${name} desktop app`,
    private: true,
    main: "out/main/index.js",
  });
  return true;
}
