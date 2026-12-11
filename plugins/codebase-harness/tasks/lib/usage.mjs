// What a stack's code imports, for a module that applies only where its tool is used (`by.<language or stack>.detect.imports`
// in the catalog, such as `sqlite3` or `node:sqlite`). The code is read in the stack's source folders.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const SKIP = new Set(["node_modules", "venv", "__pycache__", "dist", "build"]);
const EXTENSIONS = { python: [".py"], js: [".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"] };
const MANIFEST = { python: "pyproject.toml", js: "package.json" };
const MAX_BYTES = 1_000_000;
const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// `import x`, `import a, x`, `from x import ...` in Python; the name as a quoted string (import, require) in JavaScript.
function matcher(language, names) {
  const any = names.map(escape).join("|");
  return language === "python"
    ? new RegExp(`^[ \\t]*(?:import[ \\t]+(?:[\\w.]+[ \\t]*,[ \\t]*)*|from[ \\t]+)(?:${any})\\b`, "m")
    : new RegExp(`["'\`](?:${any})["'\`]`);
}

// Code files below `dir` (relative to the project), skipping hidden folders, dependency and build folders, and `exclude`.
function* codeFiles(dir, extensions, exclude) {
  if (exclude.includes(dir) || !existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = dir === "." ? entry.name : join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith(".") && !SKIP.has(entry.name)) yield* codeFiles(path, extensions, exclude);
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) yield path;
  }
}

// The folder a hit is scoped to: the nearest folder with the language's manifest (a package.json) inside the source folder, else
// the source folder (for the whole project, the file's top folder, or `.` for a file at the root).
function scopeOf(file, srcDir, language) {
  for (let dir = dirname(file); dir !== srcDir && dir !== "."; dir = dirname(dir)) if (existsSync(join(dir, MANIFEST[language]))) return dir;
  return srcDir === "." ? (file.includes("/") ? file.split("/")[0] : ".") : srcDir;
}

// `usage(stackId, names)`: the folders whose code imports one of `names`, empty when none does. `srcDirs`: the source folders of
// each stack, relative to the project; `languageOf(stackId)`: its language; `exclude`: folders left out (a folder app has its own place).
export function makeUsage({ srcDirs, languageOf, exclude = [] }) {
  const cache = new Map();
  return (stackId, names) => {
    const key = `${stackId}:${names.join(",")}`;
    if (cache.has(key)) return cache.get(key);
    const language = languageOf(stackId);
    const pattern = matcher(language, names);
    const found = new Set();
    for (const srcDir of srcDirs[stackId]?.length ? srcDirs[stackId] : ["."]) {
      for (const file of codeFiles(srcDir, EXTENSIONS[language], exclude)) {
        if (statSync(file).size > MAX_BYTES || !pattern.test(readFileSync(file, "utf8"))) continue;
        found.add(scopeOf(file, srcDir, language));
      }
    }
    cache.set(key, [...found].sort());
    return cache.get(key);
  };
}

// The names in the `dependencies` and `devDependencies` of every package.json in the project, up to three folders deep (a
// monorepo's apps; hidden folders and node_modules left out).
export function packageDependencies() {
  const names = new Set();
  const visit = (dir, depth) => {
    const manifest = join(dir, "package.json");
    if (existsSync(manifest)) {
      try {
        const json = JSON.parse(readFileSync(manifest, "utf8"));
        for (const name of [...Object.keys(json.dependencies ?? {}), ...Object.keys(json.devDependencies ?? {})]) names.add(name);
      } catch {
        // A package.json that is not valid JSON names no dependencies.
      }
    }
    if (depth < 3) for (const entry of readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory() && !entry.name.startsWith(".") && !SKIP.has(entry.name)) visit(join(dir, entry.name), depth + 1);
  };
  visit(".", 0);
  return names;
}

// Whether pyproject.toml or a requirements*.txt in the project folder lists one of `names` as a dependency.
export function pythonDepends(names) {
  const files = ["pyproject.toml", ...readdirSync(".").filter((f) => /^requirements.*\.txt$/.test(f))].filter((f) => existsSync(f));
  const text = files.map((f) => readFileSync(f, "utf8")).join("\n");
  return names.some((name) => new RegExp(`(?:["']\\s*|^\\s*)${escape(name)}(?![\\w.-])`, "mi").test(text));
}

// The rule files a module scopes (`by.<layer>.scopedRules`) with the folders where its stack's code uses the tool: path -> folders.
export function ruleScopes(catalog, place, usage) {
  const out = {};
  for (const [id, stackIds] of Object.entries(place.stacksOf)) {
    for (const stackId of stackIds) {
      for (const layer of [catalog.stacks[stackId].language, stackId]) {
        const by = catalog.modules[id].by?.[layer];
        const dirs = by?.detect?.imports ? usage(stackId, by.detect.imports) : [];
        for (const path of by?.scopedRules ?? []) if (dirs.length) out[path] = [...new Set([...(out[path] ?? []), ...dirs])];
      }
    }
  }
  return out;
}

// A rule's front-matter `paths` narrowed to `dirs`: each glob once per folder (`.` keeps it as it is).
export function scopeRule(text, dirs) {
  if (dirs.includes(".")) return text;
  return text.replace(/^(---\npaths:\n)((?: {2}- .*\n)+)/, (_, head, items) => {
    const globs = items.trimEnd().split("\n").map((line) => line.replace(/^ {2}- "?|"?$/g, ""));
    return head + dirs.flatMap((dir) => globs.map((glob) => `  - "${dir}/${glob}"\n`)).join("");
  });
}

// Skill names in a rule's bullet list ("- `name`: ...") that are not installed are dropped. `known`: every skill name the catalog
// lists; `installed`: the names that are installed (or whose same-named plugin skill the user picked).
export function onlyInstalledSkills(text, known, installed) {
  return text.replace(/^- `([\w-]+)`: .*\n/gm, (line, name) => (known.has(name) && !installed.has(name) ? "" : line));
}
