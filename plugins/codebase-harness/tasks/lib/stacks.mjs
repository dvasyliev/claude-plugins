// Resolves a module for each chosen stack: which stacks it applies to and its per-language / per-stack overrides.
import { isDeepStrictEqual } from "node:util";

const NAMED = ["checks", "fileChecks", "reports"];
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// What a module brings to a stack; an add-on stack gets these only from the module's `by.<stack>`.
export const BROUGHT = ["scripts", "checks", "fileChecks", "reports", "settings", "mcpServers", "gitignore", "editor", "devDependencies", "install", "skills", "plugins", "mcp", "audit"];

// Folder names go into shell commands (`{srcDirs}`, `npm --prefix`): none may hold a character the shell reads.
export function checkPaths(what, paths) {
  for (const path of paths)
    if (!/^[\p{L}\p{M}\p{N}._@+\/-]+$/u.test(path)) throw new Error(`${what}: "${path}" may hold only letters, digits and . _ @ + - /`);
}

// `stackFolders` puts a stack (only nextjs) in a folder; two stacks exclude each other only in the same place.
export function checkStacks(catalog, stackIds, stackFolders = {}) {
  if (!stackIds.length) throw new Error("no stack chosen");
  for (const id of stackIds) if (!catalog.stacks?.[id]) throw new Error(`unknown stack "${id}"`);
  for (const [id, folder] of Object.entries(stackFolders)) {
    if (id !== "nextjs") throw new Error(`stackFolders: only nextjs may have a folder, not "${id}"`);
    if (!stackIds.includes(id)) throw new Error(`stackFolders: "${id}" is not a chosen stack`);
    if (typeof folder !== "string" || !folder || folder.startsWith("./") || folder.startsWith("/") || folder.endsWith("/") || folder.split("/").some((part) => !part || part === "." || part === ".."))
      throw new Error(`stackFolders: "${folder}" must be a path inside the repo, without "./" or a trailing "/"`);
    checkPaths("stackFolders", [folder]);
    if (stackIds.includes("electron")) throw new Error("electron cannot be used with a folder app");
    // The root tools (format, hooks, the package audit) cover the folder only with a root package.json to run them.
    if (!stackIds.some((other) => !(other in stackFolders) && catalog.stacks[other].language === "js")) throw new Error("a folder app needs node at the root");
  }
  for (const a of stackIds)
    for (const b of stackIds)
      if (catalog.stacks[a].excludes?.includes(b) && (stackFolders[a] ?? "") === (stackFolders[b] ?? ""))
        throw new Error(`stack "${a}" excludes "${b}"`);
  for (const id of stackIds) {
    const { addon, language } = catalog.stacks[id];
    if (addon && !stackIds.some((other) => !catalog.stacks[other].addon && catalog.stacks[other].language === language))
      throw new Error(`stack "${id}" needs a ${language} stack beside it`);
  }
}

// `imports`: the names the stack's code imports (`imports(stackId, names)` lists the folders that do); without it, none do.
const detectMatches = (detect, has, pkg, stackId, imports) =>
  Object.entries(detect).some(([field, names]) =>
    field === "imports" ? imports(stackId, names).length > 0 : names.some((name) => (field === "files" ? has(name) : name in (pkg[field] ?? {}))),
  );

// A module's stacks: its own `stacks`, else its group's (`null`: every stack).
export function applies(module, stackId, catalog, has, pkg, imports = () => []) {
  const language = catalog.stacks[stackId].language;
  const stacks = module.stacks ?? catalog.groups?.[module.group]?.stacks;
  if (stacks && !stacks.includes(stackId) && !stacks.includes(language)) return false;
  const layers = catalog.stacks[stackId].addon ? [stackId] : [language, stackId];
  return layers.map((layer) => module.by?.[layer]?.detect).every(
    (detect) => !detect || detectMatches(detect, has, pkg, stackId, imports),
  );
}

// Old module names (`renamed`: a name or a list of names) to their new ones, followed through every rename,
// each name once. A name already being followed is kept as it is, so a loop ends.
export function renameModules(ids, renamed = {}) {
  const expand = (id, seen) => {
    if (!(id in renamed) || seen.has(id)) return [id];
    return [renamed[id]].flat().flatMap((next) => expand(next, new Set([...seen, id])));
  };
  return [...new Set(ids.flatMap((id) => expand(id, new Set())))];
}

export function mergeBy(a, b) {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) {
    const prev = out[key];
    if (NAMED.includes(key) && Array.isArray(prev) && Array.isArray(value)) {
      const merged = [...prev];
      for (const entry of value) {
        const i = merged.findIndex((e) => e.name === entry.name);
        if (i >= 0) merged[i] = entry;
        else merged.push(entry);
      }
      out[key] = merged;
    } else if (Array.isArray(prev) && Array.isArray(value)) {
      out[key] = [...prev];
      for (const item of value) if (!out[key].some((e) => isDeepStrictEqual(e, item))) out[key].push(item);
    } else if (isObject(prev) && isObject(value)) out[key] = mergeBy(prev, value);
    else out[key] = value;
  }
  return out;
}

const substitute = (node, dirs) => {
  if (typeof node === "string") return node.replaceAll("{srcDirs}", dirs);
  if (Array.isArray(node)) return node.map((n) => substitute(n, dirs));
  if (isObject(node)) return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, substitute(v, dirs)]));
  return node;
};

const joinDirs = (list) => [...new Set(list)].join(" ") || ".";

// `onlyStack` treats the stack as an add-on: only its `by.<stack>` fields, none of the module's own (a whole-repo module in a folder).
// `extraDirs` join the `{srcDirs}` list of the module's own fields (a whole-repo module at the root covers a folder's dirs).
export function effective(module, stackId, catalog, srcDirs, { onlyStack = false, extraDirs = [] } = {}) {
  const { by, stacks, detect, root, ...own } = module;
  const { language } = catalog.stacks[stackId];
  const addon = catalog.stacks[stackId].addon || onlyStack;
  if (addon) for (const key of BROUGHT) delete own[key];
  // A stack with no folders covers the whole root, the folder included, so extra folders add nothing then.
  const listed = Object.values(srcDirs).flat();
  const all = joinDirs([...listed, ...(listed.length ? extraDirs : [])]);
  const mine = joinDirs(srcDirs[stackId] ?? []);
  let out = substitute(own, all);
  for (const layer of addon ? [by?.[stackId]] : [by?.[language], by?.[stackId]]) {
    if (!layer) continue;
    const { detect: _detect, ...rest } = layer;
    out = mergeBy(out, substitute(rest, mine));
  }
  return out;
}

export function combine(perStack) {
  let out = {};
  const commands = {};
  const checks = {};
  for (const result of perStack) {
    for (const [name, script] of Object.entries(result.scripts ?? {})) {
      if (name in commands && commands[name] !== script.command) throw new Error(`script "${name}" differs between stacks`);
      commands[name] = script.command;
    }
    for (const key of NAMED) {
      for (const entry of result[key] ?? []) {
        const id = `${key}:${entry.name}`;
        if (id in checks && !isDeepStrictEqual(checks[id], entry)) throw new Error(`check "${entry.name}" differs between stacks`);
        checks[id] = entry;
      }
    }
    out = mergeBy(out, result);
  }
  return out;
}
