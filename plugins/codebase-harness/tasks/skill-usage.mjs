#!/usr/bin/env node
// Finds the harness skills a project installed more than N days ago that no Claude Code session on this machine invoked
// in the last N days. Counts only; no model reads a transcript.
// Usage: node skill-usage.mjs <project folder> [--days 14] [--json]
// Prints one line (`unused 14 days: name (installed YYYY-MM-DD), ...` or `all skills used`), nothing when the project has
// no transcripts or no skill is old enough to judge. With --json: { transcripts, days, unused: [{ skill, installed }], used: [...] }.
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DAY = 864e5;
// Claude Code names a project's transcript folder after its path with every non-alphanumeric character as "-".
const dirName = (path) => path.replace(/[^A-Za-z0-9]/g, "-");

// The project's own transcript folder and those of its worktrees (<project>/.claude/worktrees/<name>).
export function transcriptDirs(project, home = homedir()) {
  const root = join(home, ".claude", "projects");
  const base = dirName(realpathSync(project));
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (d.name === base || d.name.startsWith(`${base}--claude-worktrees-`)))
    .map((d) => join(root, d.name));
}

// Every .jsonl below a folder: the sessions and their <session>/subagents/*.jsonl, changed since `cutoff`.
function transcriptFiles(dir, cutoff) {
  return readdirSync(dir, { recursive: true })
    .filter((name) => String(name).endsWith(".jsonl"))
    .map((name) => join(dir, String(name)))
    .filter((file) => statSync(file).mtimeMs >= cutoff);
}

// The lines of a file that can hold a skill call. The file is read as bytes in 4 MB chunks and searched natively; only a line
// with a mark is turned into text (reading gigabytes of transcripts as text line by line is several times slower).
const MARKS = ['"Skill"', "<command-name>"].map((m) => Buffer.from(m));
function* marked(body) {
  let cursor = 0;
  // The next place of each mark, searched again only when the cursor has passed it (-1: none left).
  const next = MARKS.map((m) => body.indexOf(m));
  while (cursor < body.length) {
    MARKS.forEach((m, i) => {
      if (next[i] >= 0 && next[i] < cursor) next[i] = body.indexOf(m, cursor);
    });
    const hits = next.filter((i) => i >= 0);
    if (!hits.length) return;
    const at = Math.min(...hits);
    const end = body.indexOf(10, at);
    yield body.toString("utf8", body.lastIndexOf(10, at) + 1, end < 0 ? body.length : end);
    if (end < 0) return;
    cursor = end + 1;
  }
}
async function* linesOf(file) {
  let carry = Buffer.alloc(0);
  for await (const chunk of createReadStream(file, { highWaterMark: 4 << 20 })) {
    const data = Buffer.concat([carry, chunk]);
    const last = data.lastIndexOf(10);
    if (last < 0) {
      carry = data;
      continue;
    }
    carry = data.subarray(last + 1);
    yield* marked(data.subarray(0, last));
  }
  yield* marked(carry);
}

const COMMAND =/<command-name>\/?([^<\s]+)<\/command-name>/g;

// The skill names one transcript line invokes: a `Skill` tool call, or a slash command the user typed.
export function skillsInLine(line) {
  if (!line.includes('"Skill"') && !line.includes("<command-name>")) return [];
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return [];
  }
  const content = entry?.message?.content;
  const names = [];
  if (Array.isArray(content)) {
    for (const block of content) {
      if (block?.type === "tool_use" && block.name === "Skill" && typeof block.input?.skill === "string") names.push(block.input.skill);
      else if (block?.type === "text" && typeof block.text === "string") names.push(...[...block.text.matchAll(COMMAND)].map((m) => m[1]));
    }
  } else if (entry?.type === "user" && typeof content === "string") names.push(...[...content.matchAll(COMMAND)].map((m) => m[1]));
  return names.map((name) => ({ name, at: Date.parse(entry.timestamp) }));
}

// How often each name was invoked since `cutoff` (a plugin-prefixed `plugin:skill` counts for both forms).
export async function countSkills(dirs, cutoff) {
  const counts = new Map();
  const add = (name) => counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const dir of dirs) {
    for (const file of transcriptFiles(dir, cutoff)) {
      for await (const line of linesOf(file)) {
        for (const { name, at } of skillsInLine(line)) {
          if (at < cutoff) continue;
          add(name);
          if (name.includes(":")) add(name.slice(name.lastIndexOf(":") + 1));
        }
      }
    }
  }
  return counts;
}

// When a skill was installed: `installedAt` in the project's skills-lock.json, else the first commit that put its name into
// .claude/harness.json. null when neither is known.
export function installedAt(project, skill) {
  try {
    const lock = JSON.parse(readFileSync(join(project, "skills-lock.json"), "utf8"));
    const date = Date.parse(lock.skills?.[skill]?.installedAt);
    if (!Number.isNaN(date)) return date;
  } catch {}
  const r = spawnSync("git", ["log", "--reverse", "--format=%aI", `-S"${skill}"`, "--", ".claude/harness.json"], { cwd: project, encoding: "utf8" });
  const first = r.status === 0 ? r.stdout.split("\n")[0].trim() : "";
  return first ? Date.parse(first) : null;
}

export async function skillUsage(project, { days = 14, home = homedir(), now = Date.now() } = {}) {
  const dirs = transcriptDirs(project, home);
  if (!dirs.length) return { transcripts: false, days, unused: [], used: [] };
  let skills = [];
  try {
    skills = JSON.parse(readFileSync(join(project, ".claude", "harness.json"), "utf8")).skills ?? [];
  } catch {}
  const cutoff = now - days * DAY;
  const old = skills.map((skill) => ({ skill, at: installedAt(project, skill) })).filter(({ at }) => at !== null && at <= cutoff);
  if (!old.length) return { transcripts: true, days, unused: [], used: [] };
  const counts = await countSkills(dirs, cutoff);
  const day = (at) => new Date(at).toISOString().slice(0, 10);
  const unused = old.filter(({ skill }) => !counts.has(skill)).map(({ skill, at }) => ({ skill, installed: day(at) }));
  return { transcripts: true, days, unused, used: old.filter(({ skill }) => counts.has(skill)).map(({ skill }) => skill) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const flag = (name) => args.indexOf(name);
  const days = flag("--days") >= 0 ? Number(args[flag("--days") + 1]) : 14;
  const project = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--days") ?? ".");
  const result = await skillUsage(project, { days });
  if (flag("--json") >= 0) console.log(JSON.stringify(result));
  else if (result.unused.length) console.log(`unused ${days} days: ${result.unused.map((u) => `${u.skill} (installed ${u.installed})`).join(", ")}`);
  else if (result.used.length) console.log("all skills used");
}
