import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fail, readJson, write, writeJson } from "./io.mjs";
import { merge3 } from "./json-merge.mjs";

// Files: modules/<group>/<module>/all/, <language>/ and <stack>/ for each stack the module applies to, each written at
// the same path in the project (an add-on stack reads only its own <stack>/); a later folder replaces the same path. Two stacks, or two modules, give one path only with the same text.
// For the stack placed in a folder (place.stackId, place.folder), <stack>-folder/ comes last: files only the folder app needs, or its own version of a root file.
export function moduleFiles(root, catalog, modules, stacksOf, place = { folder: "", stackId: null }) {
  const files = {};
  const owner = {};
  for (const [id, m] of modules) {
    const from = {};
    for (const stackId of stacksOf[id]) {
      const mine = {};
      // A whole-repo module (`root: true`) in the folder brings only the rules of its <stack>/ files (a root file such as
      // prettier's .prettierignore is not the folder's) and every file of its <stack>-folder/ layer (core's .npmrc: npm
      // reads the one next to the app's package.json); an add-on stack brings its <stack>/ files.
      const wholeRepo = place.folder && catalog.modules?.[id]?.root;
      const layers = wholeRepo || catalog.stacks[stackId].addon ? [stackId] : ["all", catalog.stacks[stackId].language, stackId];
      if (place.folder && place.stackId === stackId) layers.push(`${stackId}-folder`);
      for (const dir of layers) {
        const base = join(root, "modules", m.group, id, dir);
        if (!existsSync(base)) continue;
        for (const d of readdirSync(base, { recursive: true, withFileTypes: true })) {
          const path = relative(base, join(d.parentPath, d.name));
          if (d.isFile() && d.name !== ".DS_Store" && (!wholeRepo || dir.endsWith("-folder") || path.startsWith(".claude/rules/"))) mine[path] = join(d.parentPath, d.name);
        }
      }
      for (const [path, source] of Object.entries(mine)) {
        if (path in from && readFileSync(files[path], "utf8") !== readFileSync(source, "utf8")) fail(`${path} comes from both ${from[path]} and ${stackId}`);
        if (path in owner && owner[path] !== id && readFileSync(files[path], "utf8") !== readFileSync(source, "utf8")) fail(`${path} comes from both ${owner[path]} and ${id}`);
        from[path] ??= stackId;
        owner[path] ??= id;
        files[path] = source;
      }
    }
  }
  return files;
}

// The harness version of a file the skill merges by hand; the skill deletes the folder once merged.
const mergePath = (path) => join(".claude/harness-merge", path);

// Where a file is now: Claude Code reads agents from the subfolders of .claude/agents/ too, so the project may have moved one there.
const placeOf = (path) => {
  const dir = dirname(path);
  if (dir !== ".claude/agents" || existsSync(path) || !existsSync(dir)) return path;
  const moved = readdirSync(dir, { recursive: true }).find((f) => basename(f) === basename(path));
  return moved ? join(dir, moved) : path;
};

// Paths no module needs any more are removed, except a file the project has edited. Returns the edited ones that stay.
export function removeStale(previousPaths, paths, base, notes) {
  const stays = [];
  const edited = (path, at) => path in base && existsSync(at) && readFileSync(at, "utf8") !== base[path];
  // A folder a removed file leaves empty goes too.
  const prune = (dir) => {
    for (; dir !== "." && existsSync(dir) && !readdirSync(dir).length; dir = dirname(dir)) rmSync(dir, { recursive: true });
  };
  const lock = readJson("skills-lock.json", null);
  let unlocked = false;
  for (const path of previousPaths) {
    if (paths.includes(path)) continue;
    // A skill folder an install made (or the user) is not the harness's to delete.
    if (/^\.claude\/skills\/[^/]+$/.test(path) && !(path in base) && existsSync(path)) {
      notes.push(`${path}: no module needs it here any more; setup asks whether to delete it`);
      continue;
    }
    const at = placeOf(path);
    if (edited(path, at)) {
      notes.push(`${at}: no module needs it any more, but the project edited it, so it stays`);
      stays.push(path);
    } else rmSync(at, { recursive: true, force: true });
    delete base[path];
    prune(dirname(at));
    const skill = path.startsWith(".claude/skills/") && path.slice(".claude/skills/".length);
    if (skill && lock?.skills && skill in lock.skills) {
      delete lock.skills[skill];
      unlocked = true;
    }
  }
  if (unlocked) writeJson("skills-lock.json", lock);
  return stays;
}

// The texts as JSON, or nothing when one is not plain JSON (a config with comments).
const parseAll = (texts) => {
  try {
    return texts.map((t) => JSON.parse(t));
  } catch {
    return null;
  }
};

// Each file keeps the project's edits: `base` holds what the harness wrote last,
// and the harness changes since then are merged into the project's version, as git merges branches.
// `render(path)` gives the text of a file with no source file.
// `transform(path, text)` changes a module file's text before it is merged and kept as the base (the folder place's generated lines).
export function writeFiles(files, base, previousPaths, render, notes, transform = (_path, text) => text) {
  const tmp = mkdtempSync(join(tmpdir(), "harness-"));
  // The same config under another extension (eslint.config.js for eslint.config.mjs, .prettierrc for .prettierrc.json):
  // its tool reads only one. A script under another extension (a project's check-all.py next to check-all.sh) is another file.
  const stem = (name) => (name.lastIndexOf(".") > 0 ? name.slice(0, name.lastIndexOf(".")) : name);
  const configFormat = (name) => stem(name) === name || /\.(js|mjs|cjs|ts|mts|cts|json|jsonc|json5|yaml|yml|toml|ini)$/.test(name);
  const sibling = (path) =>
    stem(basename(path)) !== basename(path) && configFormat(basename(path)) && existsSync(dirname(path))
      ? readdirSync(dirname(path)).find((f) => f !== basename(path) && stem(f) === stem(basename(path)) && configFormat(f))
      : undefined;
  for (const [path, source] of Object.entries(files)) {
    const next = source ? transform(path, readFileSync(source, "utf8")) : render(path);
    const other = sibling(path) && join(dirname(path), sibling(path));
    if (other && !existsSync(path)) {
      // The project has this file under another name: leave it for the skill to merge and rename.
      notes.push(`${path}: the project has it as ${other}; merge the harness version into it and rename it to ${path} (saved as ${mergePath(path)})`);
      write(mergePath(path), next);
      base[path] = next;
      continue;
    }
    if (other) notes.push(`${path}: ${other} is there too, and its tool reads only one; merge ${other} into ${path} and delete it`);
    if (existsSync(mergePath(path))) {
      // Still waiting for the skill to merge it by hand: refresh the harness version, keep the project's file.
      notes.push(`${path}: not merged yet; merge the harness version by hand (saved as ${mergePath(path)})`);
      write(mergePath(path), next);
      base[path] = next;
      continue;
    }
    const at = placeOf(path);
    const current = existsSync(at) ? readFileSync(at, "utf8") : next;
    if (current !== next && path in base) {
      if (current !== base[path]) {
        const json = path.endsWith(".json") && parseAll([base[path], current, next]);
        if (json) {
          // By key, so a project that reformatted the file or added its own entries gets no conflict.
          const conflicts = [];
          const merged = merge3(...json, conflicts);
          // Rewritten only when its content changes, so the project's formatting stays.
          if (!isDeepStrictEqual(merged, json[1])) writeJson(path, merged);
          for (const key of conflicts) notes.push(`${path}: the project and the harness both changed ${key}; the project's value stays`);
        } else {
          write(join(tmp, "base"), base[path]);
          write(join(tmp, "next"), next);
          // An ignore file is a list of lines: lines both sides added at one spot all stay.
          const union = basename(path).endsWith("ignore") ? "--union " : "";
          try {
            execSync(`git merge-file ${union}-L project -L last-install -L harness "${at}" "${join(tmp, "base")}" "${join(tmp, "next")}"`, { stdio: "ignore" });
          } catch {
            notes.push(`${at}: merge conflicts; resolve the <<<<<<< markers`);
          }
        }
        base[path] = next;
        continue;
      }
    } else if (current !== next && !previousPaths.includes(path)) {
      // The project had this file before the harness: leave it for the skill to merge.
      notes.push(`${path}: the project already had it; merge the harness version by hand (saved as ${mergePath(path)})`);
      write(mergePath(path), next);
      base[path] = next;
      continue;
    }
    write(at, next);
    base[path] = next;
  }
  rmSync(tmp, { recursive: true });
}
