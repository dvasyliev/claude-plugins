// The state of a project's instructions: references that lead nowhere, skill files nothing mentions, an agent whose
// model differs from the one a text names, and the instruction files in batches for the readers who look for what a
// script cannot (contradictions, the same rule twice, a step with no way out).
//   node doctor.mjs [--root <dir>]        (default: the current folder)
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const BATCH_TOKENS = 120_000;
const MAX_TEXT = 1_000_000;
// Folders whose files are samples or output, not this project's instructions.
const DATA_DIR = /(^|\/)(generated|examples|fixtures|__fixtures__|testdata|dist|build|output)\//;
const CODE = /\.(py|mjs|cjs|js|ts|tsx|sh|mk|toml|ya?ml)$|(^|\/)(Makefile|package\.json)$/;
const tokens = (chars) => Math.round(chars / 4);
const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const INSTRUCTION = /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS)\.md$|(^|\/)\.claude\/(rules|skills|agents|commands|shared|output-styles)\/.+\.md$/;
const EXT = "md|mjs|cjs|js|ts|tsx|py|sh|json|yaml|yml|toml|mk";
const PATH_REF = new RegExp(`^[\\w.@-]+(/[\\w.@-]+)*\\.(${EXT})$`);
const FAMILY = "haiku|sonnet|opus|fable";
const BUILTIN_AGENTS = ["general-purpose", "explore", "plan", "claude", "fork", "statusline-setup", "claude-code-guide", "web-fetch"];
// A `@path.md` in a CLAUDE.md or a rule loads that file with it.
const IMPORTS = /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS)\.md$|(^|\/)\.claude\/rules\//;
// A command said to run in a sibling folder uses that project's scripts and targets.
const SIBLING = /\b(in|cd|from|inside)\s+(\[[^\]]*\]\()?`?\.\.\//i;

function walk(dir, root, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "worktrees"].includes(e.name)) continue;
    const path = join(dir, e.name);
    if (e.isDirectory()) walk(path, root, out);
    else out.push(relative(root, path));
  }
  return out;
}

function git(root, args, input) {
  try { return execFileSync("git", args, { cwd: root, encoding: "utf8", input, maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "ignore"] }); } catch (e) { return e.stdout ?? ""; }
}

// Every file of the project: what Git tracks or would add, or a plain walk outside a repository. Claude Code also
// loads CLAUDE.local.md and .claude/ when Git ignores them.
function fileIndex(root) {
  const listed = git(root, ["ls-files", "-co", "--exclude-standard", "-z"]).split("\0").filter((f) => f && existsSync(join(root, f)));
  if (!listed.length) return walk(root, root);
  const loaded = [...walk(join(root, ".claude"), root), "CLAUDE.local.md"].filter((f) => INSTRUCTION.test(f) && existsSync(join(root, f)));
  return [...new Set([...listed, ...loaded])];
}

const read = (path) => { try { return statSync(path).size > MAX_TEXT ? "" : readFileSync(path, "utf8"); } catch { return ""; } };

// Skills someone else wrote: listed in skills-lock.json, or a folder linked from elsewhere.
function vendoredSkills(root) {
  let locked = [];
  try { locked = Object.keys(JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8")).skills ?? {}); } catch { /* no lock file */ }
  const dir = join(root, ".claude", "skills");
  const linked = existsSync(dir) ? readdirSync(dir).filter((n) => lstatSync(join(dir, n)).isSymbolicLink()) : [];
  return new Set([...locked, ...linked]);
}

const skillOf = (path) => /^\.claude\/skills\/([^/]+)\//.exec(path)?.[1];
const frontmatter = (text) => /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
const field = (text, name) => new RegExp(`^${name}:\\s*["']?([^"'\\n]+)`, "m").exec(frontmatter(text))?.[1].trim();

// Names of the agents and skills a text may point to: the project's, the user's and the installed plugins'.
function knownNames(root, home, index) {
  const agents = new Set(BUILTIN_AGENTS), skills = new Set();
  // Subfolders hold agents only under .claude/agents/ and a plugin's agents/; elsewhere an `agents` folder is anything.
  const nestedIn = (path) => /(^|\/)\.claude\/agents\//.test(path) || /(^|\/)agents\//.test(path) && plugins.some((p) => path.startsWith(`${p}agents/`));
  let plugins = [];
  const pluginDirs = (paths) => paths.flatMap((p) => /^(.*?)\.claude-plugin\/plugin\.json$/.exec(p)?.[1] ?? []);
  const add = (path, file) => {
    const agent = (nestedIn(path) ? /([^/]+)\.md$/ : /(?:^|\/)agents\/([^/]+)\.md$/).exec(path), skill = /(^|\/)skills\/([^/]+)\/SKILL\.md$/.exec(path), command = /(^|\/)commands\/([^/]+)\.md$/.exec(path);
    if (agent) for (const n of [agent[1],field(read(file), "name")]) n && agents.add(n.toLowerCase());
    if (skill) for (const n of [skill[2], field(read(file), "name")]) n && skills.add(n.toLowerCase());
    if (command) skills.add(command[2].toLowerCase());
  };
  plugins = pluginDirs(index);
  for (const path of index) add(path, join(root, path));
  // A linked skill folder is one entry for Git, so the project's skills are also listed from the folder itself.
  const own = join(root, ".claude", "skills");
  if (existsSync(own)) for (const n of readdirSync(own)) skills.add(n.toLowerCase());
  for (const dir of [join(home, ".claude", "agents"), join(home, ".claude", "skills"), join(home, ".claude", "plugins"), join(home, ".claude", "commands")]) {
    const found = walk(dir, join(home, ".claude")).map((p) => `.claude/${p}`);
    plugins = pluginDirs(found);
    for (const path of found) add(path, join(home, path));
    if (dir.endsWith("skills") && existsSync(dir)) for (const n of readdirSync(dir)) skills.add(n.toLowerCase());
  }
  return { agents, skills };
}

const unlink = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const slug = (heading) => unlink(heading).trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const plain = (s) => s.toLowerCase().replace(/[`*_]/g, "").replace(/\s+/g, " ").trim();
const headings = (text) => [...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => m[1]);
// The anchors of a file's headings; a repeated heading gets -1, -2.
function anchors(text) {
  const seen = new Map();
  return headings(text).map((h) => {
    const s = slug(h), n = seen.get(s) ?? 0;
    seen.set(s, n + 1);
    return n ? `${s}-${n}` : s;
  });
}
// A "section" may be a heading, a bold phrase, or the "Name:" that leads a line or list item.
const hasSection = (text, name) => [...headings(text), ...[...text.matchAll(/\*\*([^*\n]+)\*\*|^\s*(?:(?:[-*]|\d+\.)\s+)?([^:\n]{2,80}):/gm)].map((m) => m[1] ?? m[2])].some((h) => plain(h).includes(plain(name)));
// A `%` that is not an escape stays as written.
const decode = (s) => { try { return decodeURI(s); } catch { return s; } };

function makeTargets(root, index) {
  const names = new Set();
  for (const f of index.filter((p) => /(^|\/)(Makefile|[^/]+\.mk)$/.test(p))) {
    for (const m of read(join(root, f)).matchAll(/^([^\s#:=][^:=\n]*?):(?!=)/gm)) for (const t of m[1].split(/\s+/)) names.add(t);
  }
  return names;
}

function npmScripts(root, index) {
  const names = new Set();
  for (const f of index.filter((p) => /(^|\/)package\.json$/.test(p))) {
    try { for (const n of Object.keys(JSON.parse(read(join(root, f))).scripts ?? {})) names.add(n); } catch { /* not JSON */ }
  }
  return names;
}

// The lines of a text outside fenced code blocks, with their numbers: a command in an example is not a reference.
// A fence closes only on one of its kind at least as long.
function proseLines(text) {
  let open = null;
  return text.split("\n").map((line, i) => {
    const fence = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (open) {
      if (fence && fence[1].startsWith(open) && !fence[2].trim()) open = null;
      return null;
    }
    if (fence) { open = fence[1]; return null; }
    return { line, n: i + 1 };
  }).filter(Boolean);
}

const importsOf = (line) => [...line.replace(/`[^`]*`/g, "").matchAll(/(?:^|\s)@([\w./-]+\.md)\b/g)].map((m) => m[1]);

export function diagnose(root, { home = homedir() } = {}) {
  root = realpathSync(root);
  const index = fileIndex(root);
  const vendored = vendoredSkills(root);
  const files = index.filter((p) => INSTRUCTION.test(p) && (p.startsWith(".claude/") || !DATA_DIR.test(p)) && !vendored.has(skillOf(p)) && !lstatSync(join(root, p)).isSymbolicLink())
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .sort((a, b) => Number(a.startsWith(".claude/")) - Number(b.startsWith(".claude/")))
    .map((path) => ({ path, text: read(join(root, path)) }));
  const { agents, skills } = knownNames(root, home, index);
  const targets = makeTargets(root, index), scripts = npmScripts(root, index);

  // The project file a reference points to: next to the file that names it, from the root or .claude, else by its tail.
  const resolveRef = (ref, from) => {
    const direct = [join(dirname(from), ref), ref, join(".claude", ref)].find((p) => !p.startsWith("..") && existsSync(join(root, p)));
    return direct ?? index.find((p) => p === ref || p.endsWith(`/${ref}`)) ?? null;
  };
  const broken = [];
  const missing = [];
  // Examples are read by the readers, but the names in them are made up.
  for (const { path, text } of files.filter((f) => !/(^|\/)(examples|fixtures)\//.test(f.path))) {
    for (const { line, n } of proseLines(text)) {
      const report = (kind, ref) => broken.push({ file: path, line: n, kind, ref, bare: kind === "file" && !ref.includes("/") });
      // A link and an import are followed from their own file only; a name in backticks may sit anywhere.
      // A path that leaves the project is another repository's: not checked.
      const checkFile = (ref, exact = false) => {
        const near = join(dirname(path), ref);
        const found = exact ? (existsSync(join(root, near)) ? near : null) : resolveRef(ref, path);
        if (!found && !near.startsWith("..")) missing.push({ ref, near, at: broken.length }), report("file", ref);
        return found;
      };
      const links = [...line.matchAll(/\]\(<?([^)>\s]+)>?\)/g)].map((m) => m[1]).filter((t) => !/^([a-z]+:|#|\/|~)/i.test(t) && !/[<>*{}$]/.test(t));
      for (const link of links) {
        const [file, anchor] = link.split("#");
        const found = new RegExp(`\\.(${EXT})$`).test(file) && checkFile(decode(file), true);
        if (found && anchor && !/^L\d/.test(anchor) && !anchors(read(join(root, found))).includes(decode(anchor).toLowerCase())) report("section", link);
      }
      if (IMPORTS.test(path)) for (const ref of importsOf(line)) checkFile(ref, true);
      for (const [, span] of line.matchAll(/`([^`]+)`/g)) {
        // make's flags and variables come before the target; a target cut by `*` or a placeholder names a family.
        // With -C or -f the targets are another Makefile's.
        const make = !/\s-[Cf]\b/.test(span) && /^(?:rtk )?make(?:\s+-[a-zA-Z]+|\s+\w+=\S+)*\s+([\w:.-]+)(?![\w:.*<{$-])/.exec(span)?.[1];
        if (make && !/^-|-$/.test(make) && targets.size && !targets.has(make) && !SIBLING.test(line)) report("make", make);
        const npm = /^(?:rtk )?npm run ([\w:.-]+)(?![\w:.*<{$-])/.exec(span)?.[1];
        if (npm && !/^-|-$/.test(npm) && scripts.size && !scripts.has(npm) && !SIBLING.test(line)) report("npm", npm);
        // "Next.js" and the like are names, not files; env files are private and often absent on purpose.
        if (PATH_REF.test(span) && !/^\.env|^[A-Z][a-z]+\.js$/.test(span)) checkFile(span);
      }
      for (const [, file, name] of line.matchAll(/(?<![\w./-])([\w./-]+\.md)[`>)]*\s+"([^"<>…]{2,80})"/g)) {
        const found = resolveRef(file, path);
        if (!found) continue;
        const near = [join(dirname(path), file), file, join(".claude", file)].includes(found);
        const candidates = near ? [found] : index.filter((p) => p === file || p.endsWith(`/${file}`));
        if (!candidates.some((c) => hasSection(read(join(root, c)), name))) report("section", `${file} "${name}"`);
      }
      for (const m of line.matchAll(/`([\w-]+)`\s+(?:sub)?agent\b|subagent_type\W{1,6}?["']([\w-]+)["']/g)) {
        const name = m[1] ?? m[2];
        if (!agents.has(name.toLowerCase())) report("agent", name);
      }
      for (const [, name] of line.matchAll(/`([\w-]+)`\s+skill\b/g)) if (!skills.has(name.toLowerCase())) report("skill", name);
    }
  }
  // A file Git ignores (a generated output, a local config) is absent on purpose, not a broken reference.
  // Git stops at the first path outside the repository, so those are left out.
  const paths = [...new Set(missing.flatMap((m) => [m.ref, m.near]).filter((p) => !join(p).startsWith("..")))];
  const ignored = new Set(paths.length ? git(root, ["check-ignore", "--stdin", "-z"], paths.join("\0")).split("\0") : []);
  // A name the project's code uses is a file that code reads or writes: a path in full, a bare name as a whole word.
  const named = mentioned(root, index.filter((p) => CODE.test(p)), missing.map((m) => [m.ref, m.ref.includes("/") ? m.ref : new RegExp(`(?<![\\w.-])${escapeRegExp(m.ref)}(?![\\w-])`)]));
  const drop = new Set(missing.filter((m) => ignored.has(m.ref) || ignored.has(m.near) || named.has(m.ref)).map((m) => m.at));

  return { root, files, vendored: [...vendored], broken: broken.filter((_, i) => !drop.has(i)), orphans: orphans(root, index, vendored), models: models(root, index, files), always: alwaysLoaded(root, files) };
}

// Which of the [key, text to look for or RegExp...] entries some file of `corpus` contains, never in the key's own file.
function mentioned(root, corpus, entries) {
  const waiting = new Map(entries.map(([key, ...needles]) => [key, needles]));
  const found = new Set();
  for (const path of corpus) {
    if (!waiting.size) break;
    const text = read(join(root, path));
    for (const [key, needles] of waiting) {
      if (path !== key && needles.some((n) => n && (typeof n === "string" ? text.includes(n) : n.test(text)))) found.add(key), waiting.delete(key);
    }
  }
  return found;
}

// Files of a skill that no other file of the project names (a Python or JS module may also be imported by its name, and
// a whole folder may be named instead of its files).
function orphans(root, index, vendored) {
  const own = index.filter((p) => skillOf(p) && !vendored.has(skillOf(p)) && !/(^|\/)(SKILL\.md|CLAUDE\.md|README\.md|__init__\.py|conftest\.py|\.[^/]*)$|(^|\/)(tests?|__pycache__)\/|(^|\/)test_|\.test\./.test(p));
  if (!own.length) return [];
  // Only instructions, settings and code name a skill's files; a project's data can be gigabytes.
  const corpus = index.filter((p) => INSTRUCTION.test(p) || p.startsWith(".claude/") || CODE.test(p));
  const found = mentioned(root, corpus, own.map((file) => {
    const name = basename(file), stem = name.replace(/\.[^.]+$/, "");
    const folder = dirname(file).split("/").slice(3).join("/");
    return [file, name,
      name.endsWith(".py") && new RegExp(`(import|from)\\s+[\\w. ,]*\\b${escapeRegExp(stem)}\\b`),
      /\.(mjs|cjs|js|ts|tsx)$/.test(name) && new RegExp(`(from|import|require)\\s*\\(?\\s*["'][^"'\\n]*/${escapeRegExp(stem)}["']`),
      folder && new RegExp(`(?<![\\w-])${escapeRegExp(folder)}/(?![\\w.-])`)];
  }));
  return own.filter((file) => !found.has(file));
}

function models(root, index, files) {
  const declared = new Map();
  for (const path of index.filter((p) => /^\.claude\/agents\/.+\.md$/.test(p))) {
    const text = read(join(root, path));
    const model = new RegExp(FAMILY, "i").exec(field(text, "model") ?? "")?.[0].toLowerCase();
    if (model) for (const name of [basename(path, ".md"), field(text, "name")]) name && declared.set(name, model);
  }
  const named = new RegExp(`\`(?:\\.claude/agents/(?:[\\w-]+/)*)?([\\w-]+)(?:\\.md)?\`(?:\\s+(?:sub)?agent)?(?:\\s*\\([^()]*?|,\\s*)\\b(${FAMILY})\\b`, "gi");
  const negated = new RegExp(`\\b(never|not|was|instead of)\\s+(${FAMILY})$`, "i");
  return files.flatMap(({ path, text }) => proseLines(text).flatMap(({ line, n }) => [...line.matchAll(named)]
    .filter((m) => !negated.test(m[0]) && declared.has(m[1]) && declared.get(m[1]) !== m[2].toLowerCase())
    .map((m) => ({ file: path, line: n, agent: m[1], text: m[2].toLowerCase(), frontmatter: declared.get(m[1]) }))));
}

/** Instruction files in batches of about BATCH_TOKENS, one per reader; files of one folder stay together. */
export function readerBatches(files) {
  const batches = [];
  let cur = null;
  for (const f of files) {
    const size = tokens(f.text.length);
    if (!cur || (cur.tokens && cur.tokens + size > BATCH_TOKENS)) batches.push(cur = { files: [], tokens: 0 });
    cur.files.push(f);
    cur.tokens += size;
  }
  return batches;
}

// Loaded in every session: CLAUDE.md files at the top (or the file one links to), rules without `paths:`, and what
// they import.
function alwaysLoaded(root, files) {
  const top = /^(\.claude\/)?(CLAUDE|CLAUDE\.local)\.md$/;
  const linked = ["CLAUDE.md", ".claude/CLAUDE.md"].flatMap((p) => {
    try { return lstatSync(join(root, p)).isSymbolicLink() ? [relative(root, realpathSync(join(root, p)))] : []; } catch { return []; }
  });
  const loaded = new Map(files.filter((f) => top.test(f.path) || linked.includes(f.path) || (f.path.startsWith(".claude/rules/") && !/^paths:/m.test(frontmatter(f.text)))).map((f) => [f.path, f]));
  // A Map visits what is added while it is walked, so imports of imports are followed.
  for (const f of loaded.values()) {
    for (const { line } of proseLines(f.text)) {
      for (const ref of importsOf(line)) {
        const path = join(dirname(f.path), ref);
        if (!loaded.has(path) && existsSync(join(root, path))) loaded.set(path, { path, text: read(join(root, path)) });
      }
    }
  }
  return [...loaded.values()];
}

function rootArg(argv) {
  const i = argv.findIndex((a) => a === "--root" || a.startsWith("--root="));
  if (i < 0) return process.cwd();
  const dir = argv[i] === "--root" ? argv[i + 1] : argv[i].slice("--root=".length);
  if (!dir || !existsSync(dir)) {
    console.error("usage: node doctor.mjs [--root <existing dir>]");
    process.exit(2);
  }
  return dir;
}

function main() {
  const d = diagnose(rootArg(process.argv));
  const total = d.files.reduce((n, f) => n + tokens(f.text.length), 0);
  const L = [`Instructions: ${d.files.length} files, ~${k(total)} tokens (vendored skills skipped: ${d.vendored.join(", ") || "none"})`];
  const list = (bare) => d.broken.filter((b) => !!b.bare === bare).map((b) => `${b.file}:${b.line} ${b.kind} ${b.ref}`);
  const full = list(false), names = list(true);
  L.push("", `Broken references: ${full.length}`, ...full);
  L.push("", `File names without a folder that no file has (often outputs or made-up examples; check each): ${names.length}`, ...names);
  L.push("", `Skill files nothing mentions: ${d.orphans.length}`, ...d.orphans);
  L.push("", `Agent model differs from the text: ${d.models.length}`, ...d.models.map((m) => `${m.file}:${m.line} ${m.agent}: the text says ${m.text}, frontmatter says ${m.frontmatter}`));
  L.push("", `Always loaded (~${k(d.always.reduce((n, f) => n + tokens(f.text.length), 0))} tokens): ${d.always.map((f) => f.path).join(", ")}`);
  L.push("", "Reader batches:", ...readerBatches(d.files).map((b, n) => `batch ${n + 1} (~${k(b.tokens)} tokens): ${b.files.map((f) => f.path).join(", ")}`));
  console.log(L.join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
