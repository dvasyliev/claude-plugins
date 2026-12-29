#!/usr/bin/env node
// Measures Claude Code sessions of a period and prints the numbers and the signals of the session-audit skills'
// catalogue (references/catalogue.md). Prints only aggregates and flagged rows, never whole transcripts.
// Usage: node measure.mjs [--sessions all|this] [--days 1 | --since YYYY-MM-DD] [--until YYYY-MM-DD]
//                         [--session <id-prefix>|current] [--total]
//        --session current                 the session the script runs in (CLAUDE_CODE_SESSION_ID)
//        --help                            this text; an unknown option is refused
//        Always the current project (the working directory with its worktrees and subfolders).
//        --sessions this                   only this session (CLAUDE_CODE_SESSION_ID), whole, from its first message: the period is ignored
//        --total                           one line: the cost of the selected sessions (the audit's own cost)
//        node measure.mjs --prompts <id-prefix>   author messages of one session (each cut to 300 chars)
//        node measure.mjs --scripts <id-prefix>   inline scripts written in one session (first lines)
//        node measure.mjs --steps <id-prefix> --around <text>   the agent's tool calls (tool, start of its input, errors) and the
//                                          author's messages, 15 calls before and 15 after the first author message containing <text>
//        node measure.mjs --steps <id-prefix>#<n>   the prompt and every tool call of the coverage table's row "run <id>#<n>"
//                                          (the same period as the table)
//        node measure.mjs --hook <text>           up to 5 fires of one text-injecting hook (name, command or text start):
//                                          the injected text and the assistant step right after it
//        node measure.mjs --sources               what each source of context costs (tool results by command and path, attachments,
//                                          hooks, skill texts, subagent prompts and hand-backs, messages), by kind, session and agent type
//        node measure.mjs --agents [--task-key <regex>] [--compare YYYY-MM-DD..YYYY-MM-DD] [--json]
//                                          per subagent type: cost, time, rework, first-pass verdicts (agents.mjs); --rework is the same
//        node measure.mjs --fails <type> [--out <file>]   the reports in which this reviewer type failed something, each cut to 4000 chars
//        node measure.mjs --coverage <file> [--part cost|issues]   writes the empty coverage table of the report (coverage.mjs checks it)
//        node measure.mjs --issues [--out <file>] every author message, rejected tool call and repeated tool error per session,
//                                          written to a file (default: a temp dir); stdout: the total line and the batches (issues.mjs)
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { agentMetrics, failLines } from "./agents.mjs";
import { costlyRuns, coverageRows, skeleton } from "./coverage.mjs";
import { printIssues } from "./issues.mjs";
import { INLINE_SCRIPT, PROJECTS_DIR, bashHead, loadSessions, relatedDirs } from "./parse.mjs";
import { sourcesLines } from "./sources.mjs";

// Thresholds of the catalogue signals.
export const T = {
  startCtx: 80_000, compactions: 3, highCtx: 150_000, highCtxShare: 0.3, coldWrite: 30_000,
  pause5m: 5 * 60_000, pause1h: 60 * 60_000, bigResult: 20_000, rereads: 3, bigOutput: 4_000,
  smallReads: 150, longActiveH: 8, steps: 400, heavyAgents: 10, tinyAgent: 3, sameTypeAgents: 6,
  outlier: 3, inlineScripts: 10, shapeUses: 15, snapshots: 30, errors: 20, denials: 3, stopHookMin: 5,
  claudeMdTokens: 4_000, sleeps: 5, agentShare: 0.4, agentShareMin: 5, hookFires: 50,
};
const SMALL_READS = new Set(["grep", "rg", "sed", "cat", "ls", "head", "tail", "find", "wc", "awk"]);
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const NOT_A_TOOL = new Set(["git", "echo", "python", "python3", "node", "for", "while", "if", "sleep", "cd", "rtk", "printf", "true"]);
const OWN_GENERIC = new Set(["general-purpose", "claude", "unknown"]);

// --project is for the tests' fixtures.
const VALUE_OPTIONS = ["sessions", "days", "since", "until", "session", "prompts", "scripts", "steps", "around", "hook", "task-key", "compare", "fails", "out", "coverage", "part", "project"];
const FLAGS = ["total", "sources", "agents", "rework", "json", "issues", "help"];

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args[i + 1] ?? true) : undefined; };
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)}`);
const usd = (n) => `$${n >= 10 ? Math.round(n) : n.toFixed(2)}`;
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "0%");
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const short = (s, n = 70) => s.replace(/\s+/g, " ").trim().slice(0, n);

// --sessions this: the session this script runs in, whole. Without the id (run outside Claude Code), the newest session.
const THIS = opt("sessions") === "this";
const thisSession = () => process.env.CLAUDE_CODE_SESSION_ID ?? process.env.CLAUDE_SESSION_ID ?? "current";

function window() {
  if (THIS) return { since: new Date(0), until: new Date() };
  const until = opt("until") ? new Date(`${opt("until")}T23:59:59`) : new Date();
  const since = opt("since") ? new Date(`${opt("since")}T00:00:00`) : new Date(until - Number(opt("days") ?? 1) * 864e5);
  return { since, until };
}

// --project is for the tests' fixtures; the skills always audit the current project.
function projectDirs() {
  return relatedDirs(PROJECTS_DIR, typeof opt("project") === "string" ? resolve(opt("project")) : process.cwd());
}

// Keep only what happened inside the window, so a resumed old session counts only its new work.
export function clip(part, since, until) {
  const inside = (x) => { const t = new Date(x.ts); return t >= since && t <= until; };
  part.requests = part.requests.filter(inside);
  part.calls = part.calls.filter(inside);
  part.prompts = part.prompts.filter(inside);
  part.compactions = part.compactions.filter(inside);
  part.hooks.stop = part.hooks.stop.filter(inside);
  part.hooks.blocks = part.hooks.blocks.filter(inside);
  part.hooks.fires = part.hooks.fires.filter(inside);
  return part;
}

// Hooks that put text into the context (additionalContext), grouped by event, name and command: fires, ~tokens
// (chars / 4), sessions. Blocks and denials are not here (F2, F3).
const GENERIC_COMMAND = /^command hook \d+$/;
function hookGroups(sessions) {
  const groups = new Map();
  for (const s of sessions) for (const p of [s.main, ...s.agents]) for (const f of p.hooks.fires) {
    const command = GENERIC_COMMAND.test(f.command) ? "" : f.command;
    const key = `${f.name}\u0000${f.command}`;
    const g = groups.get(key) ?? groups.set(key, { name: f.name, command, generic: f.command, lead: "", leads: {}, fires: [], sessions: new Set(), chars: 0 }).get(key);
    g.fires.push({ ...f, session: s.id.slice(0, 8) });
    g.sessions.add(s.id);
    g.chars += f.chars;
    const lead = short(f.text, 40);
    g.leads[lead] = (g.leads[lead] ?? 0) + 1;
  }
  for (const g of groups.values()) {
    g.lead = Object.entries(g.leads).sort((a, b) => b[1] - a[1])[0][0];
    g.label = `${g.name}${g.command ? ` ${short(g.command, 40)}` : g.generic ? ` [${g.generic}]` : ""} "${g.lead}"`;
    g.tokens = g.chars / 4;
  }
  return [...groups.values()];
}

function load() {
  const { since, until } = window();
  const dirs = projectDirs();
  const asked = (THIS ? thisSession() : undefined) ?? opt("session") ?? opt("prompts") ?? opt("scripts") ?? opt("steps")?.split?.("#")[0];
  const wanted = asked === "current" ? thisSession() : asked;
  const only = typeof wanted === "string" && wanted !== "current" ? wanted : undefined;
  let sessions = dirs.flatMap((dir) => loadSessions(dir, since, only));
  if (wanted === "current") sessions = sessions.sort((a, b) => statSync(b.main.file).mtime - statSync(a.main.file).mtime).slice(0, 1);
  else if (typeof wanted === "string") sessions = sessions.filter((s) => s.id.startsWith(wanted));
  for (const s of sessions) {
    // Claude Code's cost-state covers the whole session, so the script's whole-session cost is kept to compare.
    s.fullCost = sum([s.main, ...s.agents], (p) => sum(p.requests, (r) => r.cost));
    // Taken before clipping: a session resumed in the window started with its first request, not the first one here.
    s.startCtx = s.main.requests.find((r) => !r.afterCompact)?.ctx;
    clip(s.main, since, until); s.agents.forEach((a) => clip(a, since, until));
  }
  sessions = sessions.filter((s) => s.main.requests.length || s.agents.some((a) => a.requests.length));
  return { since, until, sessions, dirs: dirs.length };
}

function sessionStats(s) {
  const m = s.main, reqs = m.requests;
  const times = reqs.map((r) => +new Date(r.ts)).sort((a, b) => a - b);
  let active = 0, cold = [], switches = 0;
  if (reqs[0]?.write >= T.coldWrite) reqs[0].cause = "first step in the window";
  for (let i = 1; i < reqs.length; i++) {
    const gap = new Date(reqs[i].ts) - new Date(reqs[i - 1].ts);
    active += Math.min(gap, 10 * 60_000);
    const r = reqs[i], switched = r.model !== reqs[i - 1].model;
    if (switched) switches++;
    if (r.write >= T.coldWrite && r.read < r.write && !r.afterCompact) {
      r.cause = switched ? "model switch" : gap > T.pause1h ? "pause > 1h" : gap > T.pause5m ? "pause 5-60 min" : "other";
      cold.push({ cause: r.cause, cost: r.writeCost, write: r.write });
    } else if (r.afterCompact) {
      r.cause = "after compaction";
      if (r.write >= T.coldWrite) cold.push({ cause: r.cause, cost: r.writeCost, write: r.write });
    }
  }
  const bash = m.calls.filter((c) => c.name === "Bash");
  const small = [...bash.filter((c) => SMALL_READS.has(bashHead(c.input.command)[0])), ...m.calls.filter((c) => ["Read", "Grep", "Glob"].includes(c.name))];
  const smallReads = small.length, smallReadCost = sum([...new Set(small.map((c) => c.req))], (r) => r.cost);
  const readPaths = {};
  // The same part of a file: reading a big file range by range is not a repeat.
  for (const c of m.calls) if (c.name === "Read" && c.input.file_path) { const key = `${c.input.file_path}:${c.input.offset ?? 0}`; readPaths[key] = (readPaths[key] ?? 0) + 1; }
  const reread = Object.values(readPaths).filter((n) => n >= T.rereads).reduce((a, n) => a + n - 1, 0);
  const queries = {};
  for (const c of m.calls) if (c.name === "ToolSearch") queries[c.input.query] = (queries[c.input.query] ?? 0) + 1;
  const agentCost = sum(s.agents, (a) => sum(a.requests, (r) => r.cost));
  return {
    id: s.id.slice(0, 8), project: (m.cwd ?? s.project).split("/").at(-1), entry: m.entrypoint ?? "?",
    first: (m.prompts.find((p) => p.text.length >= 15) ?? m.prompts[0])?.text ?? reqs[0]?.prompt ?? "", day: reqs[0]?.ts?.slice(5, 10) ?? "",
    steps: reqs.length, cost: sum(reqs, (r) => r.cost), agentCost, agents: s.agents.length,
    startCtx: s.startCtx ?? reqs.find((r) => !r.afterCompact)?.ctx ?? 0, avgCtx: reqs.length ? sum(reqs, (r) => r.ctx) / reqs.length : 0,
    highCtxCost: sum(reqs.filter((r) => r.ctx > T.highCtx), (r) => r.cost),
    compactions: m.compactions.length, compactMs: sum(m.compactions, (c) => c.ms),
    activeH: active / 36e5, spanH: times.length ? (times.at(-1) - times[0]) / 36e5 : 0,
    cold, switches, smallReads, smallReadCost, bash: bash.length, reread,
    images: m.calls.filter((c) => (c.name === "Read" && IMAGE.test(c.input.file_path ?? "")) || /take_screenshot/.test(c.name)).length,
    toolSearchDup: Object.values(queries).reduce((a, n) => a + n - 1, 0),
    bigResults: m.calls.filter((c) => c.resultChars > T.bigResult),
    bigOutputs: reqs.filter((r) => r.output > T.bigOutput),
    errors: m.calls.filter((c) => c.error).length, denials: m.calls.filter((c) => c.denied).length,
    stopHookMin: sum(m.hooks.stop, (h) => h.ms) / 6e4, hookBlocks: m.hooks.blocks.length,
    inline: m.calls.filter((c) => (c.name === "Bash" && INLINE_SCRIPT.test(c.input.command ?? "")) || (/evaluate_script/.test(c.name) && c.inputChars > 800)).length,
    snapshots: m.calls.filter((c) => /take_snapshot/.test(c.name)).length,
    sleeps: bash.filter((c) => /\bsleep\s+\d|while .*; do/.test(c.input.command ?? "")).length,
    prompts: authored(m).length, opus:reqs.filter((r) => r.model.includes("opus")).length,
  };
}

// Messages the author wrote; a task from an agent or a script is shown with a label and not counted.
const authored = (m) => m.prompts.filter((p) => !p.byAgent);
const from = (p) => (p.byAgent ? "not the author: " : "");

function agentRows(sessions) {
  const rows = [];
  for (const s of sessions) for (const a of s.agents) {
    if (!a.requests.length) continue;
    rows.push({
      session: s.id.slice(0, 8), type: a.type, description: a.description, requested: a.requested,
      model: a.requests.at(-1).model, steps: a.requests.length, cost: sum(a.requests, (r) => r.cost),
      startCtx: a.requests[0].ctx, compactions: a.compactions.length,
    });
  }
  return rows;
}

// The start context of the latest session of each entrypoint (VS Code, Desktop, CLI load very different tools).
function startContexts(sessions) {
  const latest = {};
  for (const s of [...sessions].sort((a, b) => statSync(a.main.file).mtime - statSync(b.main.file).mtime)) {
    if (s.main.shape) latest[s.main.entrypoint ?? "?"] = s;
  }
  return Object.values(latest).map((s) => startContext(s, sessions));
}

function startContext(latest, sessions) {
  const tools = (latest.main.shape.tools ?? []).map((t) => ({ name: t.name, chars: JSON.stringify(t).length }));
  const used = new Set(sessions.flatMap((s) => [s.main, ...s.agents].flatMap((p) => p.calls.map((c) => c.name))));
  const usedServers = new Set([...used].filter((n) => n.startsWith("mcp__")).map((n) => n.split("__")[1]));
  // A skill counts as used when the model called it or it was active on a request (a `/name` command sets that too).
  const invoked = new Set(sessions.flatMap((s) => [s.main, ...s.agents].flatMap((p) => [...p.calls.filter((c) => c.name === "Skill").map((c) => c.input.skill), ...p.requests.map((r) => r.skill)])));
  const listing = latest.main.listing ?? { names: [], chars: 0 };
  return {
    session: latest.id.slice(0, 8), entry: latest.main.entrypoint, cwd: latest.main.cwd,
    systemChars: sum(latest.main.shape.system ?? [], (x) => (x.text ?? "").length),
    toolsChars: sum(tools, (t) => t.chars), tools: tools.length,
    unusedFull: tools.filter((t) => !used.has(t.name) && t.chars > 1500).sort((a, b) => b.chars - a.chars),
    mcpServers: [...latest.main.mcpServers], unusedServers: [...latest.main.mcpServers].filter((s) => !usedServers.has(s) && !/^[0-9a-f-]{36}$/.test(s)),
    needsAuth: [...latest.main.deferred.needsAuth], failed: [...latest.main.deferred.failed],
    skillsListed: listing.names.length, skillsChars: listing.chars,
    skillsUnused: listing.names.filter((n) => !invoked.has(n)),
  };
}

function memoryFiles(cwd) {
  if (!cwd) return [];
  const files = [join(homedir(), ".claude", "CLAUDE.md"), join(cwd, "CLAUDE.md"), join(cwd, ".claude", "CLAUDE.md")];
  const walk = (dir) => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".md") ? [join(dir, e.name)] : []) : [];
  files.push(...walk(join(cwd, ".claude", "rules")));
  return files.filter(existsSync).map((f) => {
    const text = readFileSync(f, "utf8");
    return { file: f.replace(homedir(), "~"), tokens: Math.round(text.length / 3.6), always: !/^---[\s\S]*?\npaths:/m.test(text.slice(0, 500)) };
  });
}

function measure({ since, until, sessions, dirs = 1 }) {
  const stats = sessions.map(sessionStats);
  const agents = agentRows(sessions);
  const all = sessions.flatMap((s) => [s.main, ...s.agents]).flatMap((p) => p.requests);
  const total = sum(all, (r) => r.cost), mainCost = sum(stats, (s) => s.cost);
  const byModel = {};
  for (const r of all) { const m = r.model.replace(/^claude-/, ""); byModel[m] = (byModel[m] ?? 0) + r.cost; }
  const bySkill = {};
  for (const r of all) if (r.skill) { const b = (bySkill[r.skill] ??= { cost: 0, turns: 0, out: 0 }); b.cost += r.cost; b.turns++; b.out += r.output; }
  const hours = Array(24).fill(0);
  for (const r of all) hours[new Date(r.ts).getHours()] += r.cost;
  const peak = hours.map((_, h) => [h, hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24] + hours[(h + 3) % 24]]).sort((a, b) => b[1] - a[1])[0];
  const results = {};
  for (const c of sessions.flatMap((s) => [s.main, ...s.agents]).flatMap((p) => p.calls)) results[c.name] = (results[c.name] ?? 0) + c.resultChars / 4;
  const cold = stats.flatMap((s) => s.cold);
  const coldBy = (cause) => cold.filter((c) => c.cause === cause);
  const outTotal = sum(all, (r) => r.output);
  const top = sessions.flatMap((s) => s.main.requests.map((r) => ({ ...r, id: s.id.slice(0, 8) }))).sort((a, b) => b.cost - a.cost).slice(0, 10);

  // Agent outliers: steps far above the median of the same type.
  const medians = {};
  for (const a of agents) (medians[a.type] ??= []).push(a.steps);
  for (const t in medians) medians[t] = median(medians[t]);
  const sameType = {};
  for (const a of agents) sameType[`${a.session} ${a.type}`] = (sameType[`${a.session} ${a.type}`] ?? 0) + 1;

  const shapes = {};
  for (const s of sessions) for (const c of s.main.calls) {
    if (c.name !== "Bash") continue;
    const [a, b, d] = bashHead(c.input.command);
    if (!a || SMALL_READS.has(a) || NOT_A_TOOL.has(a)) continue;
    // Arguments with paths, values or quotes would split one command into many shapes.
    const key = [a, ...(["uv", "npm", "npx", "pnpm", "make", "bunx"].includes(a) ? [b, d] : [b]).filter((w) => w && !/[=/"'$]/.test(w))].join(" ");
    (shapes[key] ??= { uses: 0, sessions: new Set() }).uses++;
    shapes[key].sessions.add(s.id.slice(0, 8));
  }

  const withState = sessions.filter((x) => x.main.claudeCost != null);
  const scs = startContexts(sessions);
  const mem = memoryFiles(scs.at(-1)?.cwd);
  const worst = (xs, f, n = Infinity) => [...xs].sort((a, b) => f(b) - f(a)).slice(0, n);
  const signals = [];
  const flag = (id, title, rows, fmt) => { if (rows.length) signals.push({ id, title, count: rows.length, examples: rows.slice(0, 4).map(fmt) }); };

  flag("A1", `start context over ${k(T.startCtx)}`, worst(stats.filter((s) => s.startCtx > T.startCtx), (s) => s.startCtx), (s) => `${s.id} ${s.entry} ${k(s.startCtx)}`);
  flag("A2", "sessions in Claude Desktop", stats.filter((s) => s.entry === "claude-desktop"), (s) => `${s.id} start ${k(s.startCtx)}, ${s.compactions} compactions, ${usd(s.cost)}`);
  for (const sc of scs) {
    const at = `(${sc.entry}, ${sc.session})`;
    flag("A3", `MCP servers loaded but unused or not working ${at}`, [...new Set([...sc.unusedServers.map((x) => `${x}: 0 calls`), ...sc.needsAuth.map((x) => `${x}: needs auth`), ...sc.failed.map((x) => `${x}: failed`)])], (x) => x);
    flag("A4", `tool schemas loaded in full and never called ${at}`, sc.unusedFull, (t) => `${t.name} ~${k(t.chars / 4)}`);
    if (sc.skillsUnused.length > 10) flag("A5", `skills listed but not invoked ${at}: ${sc.skillsUnused.length} of ${sc.skillsListed}, list ~${k(sc.skillsChars / 4)}`, sc.skillsUnused, (x) => x);
  }
  const memAlways = sum(mem.filter((m) => m.always), (m) => m.tokens);
  if (memAlways > T.claudeMdTokens) flag("A6", `CLAUDE.md and rules loaded every session: ~${k(memAlways)}`, worst(mem.filter((m) => m.always), (m) => m.tokens), (m) => `${m.file} ~${k(m.tokens)}`);
  flag("A7", "skills by cost while active", worst(Object.entries(bySkill), ([, b]) => b.cost, 5), ([n, b]) => `${n} ${usd(b.cost)}, ${b.turns} turns, ${k(b.out / b.cost)} out/$`);
  const compactCost = (s) => sum(s.cold.filter((c) => c.cause === "after compaction"), (c) => c.cost);
  flag("B1", `${T.compactions}+ compactions in a session`, worst(stats.filter((s) => s.compactions >= T.compactions), (s) => s.compactions), (s) => `${s.id} ${s.compactions} (${Math.round(s.compactMs / 6e4)} min, cache rewritten ${usd(compactCost(s))}) ${short(s.first, 40)}`);
  flag("B2", `over ${pct(T.highCtxShare, 1)} of cost at context over ${k(T.highCtx)}`, worst(stats.filter((s) => s.highCtxCost > T.highCtxShare * s.cost && s.cost > 1), (s) => s.highCtxCost), (s) => `${s.id} ${pct(s.highCtxCost, s.cost)} of ${usd(s.cost)}, avg ${k(s.avgCtx)}`);
  flag("B3", "cache rewritten after a pause", worst(stats.filter((s) => s.cold.some((c) => c.cause.startsWith("pause"))), (s) => sum(s.cold, (c) => c.cost)), (s) => `${s.id} ${s.cold.filter((c) => c.cause.startsWith("pause")).length}× ${usd(sum(s.cold.filter((c) => c.cause.startsWith("pause")), (c) => c.cost))}`);
  flag("B4", "model switches in the main session", worst(stats.filter((s) => s.switches), (s) => s.switches), (s) => `${s.id} ${s.switches}×`);
  flag("B5", `tool results over ${k(T.bigResult)} chars`, worst(stats.filter((s) => s.bigResults.length), (s) => s.bigResults.length), (s) => `${s.id} ${s.bigResults.length}× (${[...new Set(s.bigResults.map((c) => c.name))].slice(0, 3).join(", ")})`);
  flag("B6", `same file read ${T.rereads}+ times`, worst(stats.filter((s) => s.reread > 5), (s) => s.reread), (s) => `${s.id} ${s.reread} repeat reads`);
  flag("B7", "images or screenshots read in the main session", worst(stats.filter((s) => s.images), (s) => s.images), (s) => `${s.id} ${s.images}`);
  flag("B8", "the same ToolSearch query run again", worst(stats.filter((s) => s.toolSearchDup), (s) => s.toolSearchDup), (s) => `${s.id} ${s.toolSearchDup}`);
  flag("B9", `responses over ${k(T.bigOutput)} output tokens`, worst(stats.filter((s) => s.bigOutputs.length), (s) => s.bigOutputs.length), (s) => `${s.id} ${s.bigOutputs.length}×`);
  flag("C1", `${T.smallReads}+ small reads (grep/sed/cat/Read) in the main session`, worst(stats.filter((s) => s.smallReads >= T.smallReads), (s) => s.smallReads), (s) => `${s.id} ${s.smallReads} of ${s.steps} steps, ${usd(s.smallReadCost)}, ${pct(s.opus, s.steps)} on Opus`);
  flag("C2", `long sessions (${T.steps}+ steps or ${T.longActiveH}+ active hours)`, worst(stats.filter((s) => s.steps >= T.steps || s.activeH >= T.longActiveH), (s) => s.cost + s.agentCost), (s) => `${s.id} ${s.steps} steps, ${s.activeH.toFixed(1)} h, ${s.prompts} prompts, ${usd(s.cost + s.agentCost)}`);
  flag("D1", "general-purpose agents", agents.filter((a) => a.type === "general-purpose").length ? [agents.filter((a) => a.type === "general-purpose")] : [], (xs) => `${xs.length} runs, ${usd(sum(xs, (a) => a.cost))}, median start ${k(median(xs.map((a) => a.startCtx)))}`);
  const onOpus = Object.entries(Object.groupBy(agents.filter((a) => a.model.includes("opus")), (a) => a.type));
  flag("D2", "agent types that ran on Opus", worst(onOpus, ([, xs]) => sum(xs, (a) => a.cost)), ([type, xs]) => `${type} ${xs.length}× ${usd(sum(xs, (a) => a.cost))} (asked: ${[...new Set(xs.map((a) => a.requested ?? "default"))].join("/")})`);
  flag("D3", `agents with ${T.tinyAgent} steps or fewer`, agents.filter((a) => a.steps <= T.tinyAgent), (a) => `${a.session} ${a.type} "${short(a.description, 40)}" start ${k(a.startCtx)}`);
  flag("D4", `${T.sameTypeAgents}+ agents of one type in one session`, Object.entries(sameType).filter(([, n]) => n >= T.sameTypeAgents), ([key, n]) => `${key} ×${n}`);
  flag("D5", `agents over ${T.outlier}× the median steps of their type, or compacting`, worst(agents.filter((a) => (a.steps > T.outlier * medians[a.type] && a.steps > 50) || a.compactions), (a) => a.cost), (a) => `${a.session} ${a.type} ${a.steps} steps (median ${medians[a.type]}), ${a.compactions} compactions, ${usd(a.cost)}`);
  flag("D7", `subagents over ${pct(T.agentShare, 1)} of a session's cost`, worst(stats.filter((s) => s.cost + s.agentCost >= T.agentShareMin && s.agentCost > T.agentShare * (s.cost + s.agentCost)), (s) => s.agentCost), (s) => `${s.id} ${pct(s.agentCost, s.cost + s.agentCost)} of ${usd(s.cost + s.agentCost)}, ${s.agents} agents`);
  flag("E1", `${T.inlineScripts}+ inline scripts written in a session`, worst(stats.filter((s) => s.inline >= T.inlineScripts), (s) => s.inline), (s) => `${s.id} ${s.inline} (--scripts ${s.id})`);
  flag("E2", `commands run ${T.shapeUses}+ times in 2+ sessions`, worst(Object.entries(shapes).filter(([, v]) => v.uses >= T.shapeUses && v.sessions.size > 1), ([, v]) => v.uses, 8), ([key, v]) => `${key}: ${v.uses}× in ${v.sessions.size} sessions`);
  flag("E4", `${T.snapshots}+ page snapshots in a session`, worst(stats.filter((s) => s.snapshots >= T.snapshots), (s) => s.snapshots), (s) => `${s.id} ${s.snapshots}`);
  flag("F1", `${T.errors}+ tool errors`, worst(stats.filter((s) => s.errors >= T.errors), (s) => s.errors), (s) => `${s.id} ${s.errors} of ${s.bash} Bash`);
  flag("F2", "permission denials", worst(stats.filter((s) => s.denials >= T.denials), (s) => s.denials), (s) => `${s.id} ${s.denials}`);
  flag("F3", `Stop hooks over ${T.stopHookMin} min or blocking`, worst(stats.filter((s) => s.stopHookMin > T.stopHookMin || s.hookBlocks), (s) => s.stopHookMin), (s) => `${s.id} ${s.stopHookMin.toFixed(1)} min, ${s.hookBlocks} blocks`);
  flag("F6", `hooks that inject text ${T.hookFires}+ times (--hook <text> shows samples)`, worst(hookGroups(sessions).filter((g) => g.fires.length >= T.hookFires), (g) => g.tokens), (g) => `${g.label} ${g.fires.length} fires, ${k(g.tokens)} tokens, ${g.sessions.size} sessions`);
  flag("F5", "sleep or wait loops", worst(stats.filter((s) => s.sleeps >= T.sleeps), (s) => s.sleeps), (s) => `${s.id} ${s.sleeps}`);

  return {
    window: `${day(since)}..${day(until)}`,
    projects: [...new Set(stats.map((s) => s.project))], dirs, sessions: stats.length, agents: agents.length, requests: all.length,
    cost: { total, main: mainCost, agents: total - mainCost, byModel },
    check: { sessions: withState.length, claude: sum(withState, (x) => x.main.claudeCost), script: sum(withState, (x) => x.fullCost) },
    unpriced: [...new Set(sessions.flatMap((x) => [x.main, ...x.agents]).flatMap((p) => [...p.unpriced]))],
    shares: {
      highCtx: pct(sum(all.filter((r) => r.ctx > T.highCtx), (r) => r.cost), total),
      longSessions: pct(sum(stats.filter((s) => s.activeH >= T.longActiveH), (s) => s.cost + s.agentCost), total),
      agentHeavy: pct(sum(stats.filter((s) => s.agents >= T.heavyAgents), (s) => s.cost + s.agentCost), total),
      bigOutputs: pct(sum(all.filter((r) => r.output > T.bigOutput), (r) => r.output), outTotal),
      peakHours: peak ? `${String(peak[0]).padStart(2, "0")}:00-${String((peak[0] + 4) % 24).padStart(2, "0")}:00 (${pct(peak[1], total)})` : "",
      cacheChurn: {
        pauses: [coldBy("pause > 1h").length + coldBy("pause 5-60 min").length, sum([...coldBy("pause > 1h"), ...coldBy("pause 5-60 min")], (c) => c.cost)],
        compactions: [coldBy("after compaction").length, sum(coldBy("after compaction"), (c) => c.cost)],
        switches: [coldBy("model switch").length, sum(coldBy("model switch"), (c) => c.cost)],
        other: [coldBy("other").length, sum(coldBy("other"), (c) => c.cost)],
      },
      compactions: sum(stats, (s) => s.compactions),
    },
    content: {
      toolResults: Object.entries(results).sort((a, b) => b[1] - a[1]).slice(0, 10),
      toolCalls: sum(sessions.flatMap((s) => [s.main, ...s.agents]).flatMap((p) => p.calls), (c) => c.inputChars / 4),
      text: sum(all, (r) => r.textChars / 4), thinking: sum(all, (r) => r.thinking),
    },
    top: top.map((r) => ({ id: r.id, cost: r.cost, write: pct(r.writeCost, r.cost), ctx: r.ctx, cause: r.cause ?? (r.ctx > T.highCtx ? "long context" : r.output > T.bigOutput ? "big output" : "-"), prompt: short(r.prompt) })),
    sessionsTop: worst(stats, (s) => s.cost + s.agentCost, 12),
    agentTypes: Object.entries(Object.groupBy(agents, (a) => a.type)).map(([type, xs]) => ({
      type, runs: xs.length, cost: sum(xs, (a) => a.cost), opus: xs.filter((a) => a.model.includes("opus")).length,
      steps: median(xs.map((a) => a.steps)), start: median(xs.map((a) => a.startCtx)), own: !OWN_GENERIC.has(type),
    })).sort((a, b) => b.cost - a.cost),
    startContexts: scs.map((sc) => ({ ...sc, unusedFull: sc.unusedFull.length, skillsUnused: sc.skillsUnused.length })),
    memory: mem, signals,
  };
}

function print(r) {
  const L = [];
  L.push(`Window ${r.window} · ${r.projects.join(", ")}${r.dirs > 1 ? ` (${r.dirs} transcript folders: worktrees and subfolders included)` : ""} · ${r.sessions} sessions, ${r.agents} subagents, ${r.requests} requests`);
  L.push(`Cost ${usd(r.cost.total)} (main ${usd(r.cost.main)}, subagents ${usd(r.cost.agents)}) · ${Object.entries(r.cost.byModel).sort((a, b) => b[1] - a[1]).map(([m, c]) => `${m} ${pct(c, r.cost.total)}`).join(", ")}`);
  if (r.check.sessions) L.push(`Check: Claude Code's own cost-state for ${r.check.sessions} of ${r.sessions} sessions (whole sessions, not clipped to the window) ${usd(r.check.claude)}, this script ${usd(r.check.script)}`);
  if (r.unpriced.length) L.push(`Unpriced models (priced as Opus 5, add them to PRICES in parse.mjs): ${r.unpriced.join(", ")}`);
  const s = r.shares, ch = s.cacheChurn;
  L.push(`Shares: ${s.highCtx} at context >150k · ${s.longSessions} from sessions active 8h+ · ${s.agentHeavy} from sessions with 10+ subagents · ${s.bigOutputs} of output in responses >4k · peak ${s.peakHours} · ${s.compactions} compactions`);
  L.push(`Cache rewrites: pauses ${ch.pauses[0]}× ${usd(ch.pauses[1])}, after compaction ${ch.compactions[0]}× ${usd(ch.compactions[1])}, model switches ${ch.switches[0]}× ${usd(ch.switches[1])}, other ${ch.other[0]}× ${usd(ch.other[1])}`);
  L.push("", "Sessions (main + subagents):", "id | project | entry | day | $ | steps | start | avg ctx | compact | agents | first prompt");
  for (const x of r.sessionsTop) L.push(`${x.id} | ${x.project} | ${x.entry} | ${x.day} | ${usd(x.cost)}+${usd(x.agentCost)} | ${x.steps} | ${k(x.startCtx)} | ${k(x.avgCtx)} | ${x.compactions} | ${x.agents} | ${short(x.first, 50)}`);
  L.push("", "Subagent types: type | runs | $ | on Opus | median steps | median start");
  for (const a of r.agentTypes.slice(0, 10)) L.push(`${a.type} | ${a.runs} | ${usd(a.cost)} | ${a.opus} | ${a.steps} | ${k(a.start)}`);
  L.push("", `Tool results by tool (~tokens): ${r.content.toolResults.map(([n, t]) => `${n} ${k(t)}`).join(", ")} · tool inputs ${k(r.content.toolCalls)} · text ${k(r.content.text)} · thinking ${k(r.content.thinking)}`);
  L.push("", "Costliest responses (main sessions): id | $ | cache write share | ctx | cause | prompt");
  for (const t of r.top) L.push(`${t.id} | ${usd(t.cost)} | ${t.write} | ${k(t.ctx)} | ${t.cause} | ${t.prompt}`);
  for (const c of r.startContexts) {
    L.push("", `Start context (${c.session}, ${c.entry}): system ~${k(c.systemChars / 4)}, ${c.tools} tool schemas ~${k(c.toolsChars / 4)}, ${c.skillsListed} skills listed ~${k(c.skillsChars / 4)}, MCP: ${c.mcpServers.join(", ") || "none"}`);
  }
  L.push("", `Signals (${r.signals.length}):`);
  for (const g of r.signals) L.push(`${g.id} ${g.title}: ${g.count}${g.examples.length ? ` · ${g.examples.join(" · ")}` : ""}`);
  console.log(L.join("\n"));
}

function printPrompts(sessions) {
  for (const s of sessions) {
    console.log(`${s.id.slice(0, 8)} ${(s.main.cwd ?? s.project).split("/").at(-1)}: ${authored(s.main).length} author messages`);
    for (const p of s.main.prompts) console.log(`[${p.ts.slice(5, 16)}] ${from(p)}${short(p.text, 300)}`);
    for (const a of s.agents) console.log(`  agent ${a.type} "${short(a.description, 60)}" ${a.requests.length} steps`);
  }
}

function printScripts(sessions) {
  for (const s of sessions) for (const c of s.main.calls) {
    const body = c.name === "Bash" && INLINE_SCRIPT.test(c.input.command ?? "") ? c.input.command : /evaluate_script/.test(c.name) && c.inputChars > 800 ? c.input.function : null;
    if (body) console.log(`--- ${s.id.slice(0, 8)} ${c.ts.slice(5, 16)} ${c.name} (${body.length} chars)\n${body.split("\n").slice(0, 6).join("\n")}`);
  }
}

// One tool call as a line: the tool, the start of its input, and whether it failed.
function callLine(c) {
  const i = c.input;
  const what = i.command ?? i.file_path ?? i.pattern ?? i.url ?? i.description ?? JSON.stringify(i);
  return `${c.name} ${short(String(what).replace(/^(cd \S+\s*(;|&&)\s*)+/, ""), 120)}${c.denied ? " [denied]" : c.error ? " [error]" : ""}`;
}

// The subagent run behind a coverage row "run <id>#<n>": its prompt and every tool call.
function runLines(sessions, key) {
  const hit = costlyRuns(sessions).find((r) => r.key.endsWith(`#${key.split("#")[1]}`));
  if (!hit) return [`No run ${key} in this window.`];
  const { run } = hit;
  return [
    `run ${hit.key}: ${run.type} "${short(run.description, 60)}", ${run.requests.length} steps, ${usd(hit.cost)}, ${run.calls.length} tool calls`,
    `prompt: ${short(run.firstPrompt, 300)}`,
    ...run.calls.map((c) => `[${c.ts.slice(11, 16)}] ${callLine(c)}`),
  ];
}

// What the agent did around one author message: its tool calls with the start of each input, and the author's messages,
// in order. The script does not judge the steps; the audit reads them to check a finding's cause.
export function stepsLines(session, query, span = 15) {
  const q = String(query ?? "").toLowerCase();
  const hit = session.main.prompts.find((p) => p.text.toLowerCase().includes(q));
  if (!hit) return [`No author message containing "${query}" in ${session.id.slice(0, 8)}.`];
  const calls = session.main.calls;
  const at = calls.findIndex((c) => c.ts >= hit.ts);
  const start = Math.max(0, (at < 0 ? calls.length : at) - span);
  const picked = calls.slice(start, (at < 0 ? calls.length : at) + span);
  const first = picked[0]?.ts ?? hit.ts, last = picked.at(-1)?.ts ?? hit.ts;
  const rows = [
    ...picked.map((c) => ({ ts: c.ts, line: callLine(c) })),
    ...session.main.prompts.filter((p) => p.ts >= first && p.ts <= last || p === hit).map((p) => ({ ts: p.ts, line: `${p === hit ? ">>>" : ">"} ${from(p) || "author: "}${short(p.text, 200)}` })),
  ].sort((a, b) => a.ts.localeCompare(b.ts));
  return [`${session.id.slice(0, 8)}: ${picked.length} tool calls around "${short(hit.text, 60)}"`, ...rows.map((r) => `[${r.ts.slice(11, 16)}] ${r.line}`)];
}

// Up to five fires of one hook, spread over the period: the injected text and the assistant step right after it.
// The script does not judge whether the step followed the text.
function printHook(sessions, query) {
  const q = String(query).toLowerCase();
  const found = hookGroups(sessions).filter((g) => `${g.name} ${g.generic} ${Object.keys(g.leads).join(" ")}`.toLowerCase().includes(q));
  if (!found.length) return console.log(`No hook matching "${query}" injected text in this window.`);
  const g = found.sort((a, b) => b.tokens - a.tokens)[0];
  const fires = g.fires.sort((a, b) => a.ts.localeCompare(b.ts));
  const L = [`${g.label}: ${fires.length} fires, ${k(g.tokens)} tokens, ${g.sessions.size} sessions${found.length > 1 ? ` (${found.length} hooks match, showing the biggest)` : ""}`];
  const n = Math.min(5, fires.length);
  for (let i = 0; i < n; i++) {
    const f = fires[Math.floor((i * fires.length) / n)];
    L.push("", `--- ${f.session} ${f.ts.slice(5, 16)} (${f.chars} chars)`, `injected: ${short(f.text, 300)}`);
    const next = f.next;
    if (!next) { L.push("next: (no assistant step after it)"); continue; }
    L.push(`next text: ${short(next.text, 200) || "(none)"}`);
    for (const t of next.tools.slice(0, 3)) L.push(`next tool: ${t.name} ${short(t.input, 200)}`);
  }
  console.log(L.join("\n"));
}

const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fail = (msg) => { console.error(msg); process.exit(2); };
const FEW = 5, num = (v, f) => (v === null || v === undefined ? "—" : f(v)), share = (v) => `${Math.round(100 * v)}%`;
const CELLS = [
  ["runs", (r) => r.runs, String], ["$/run", (r) => r.perRun, usd], ["min/run", (r) => r.minutes, (v) => v.toFixed(1)],
  ["total $", (r) => r.total, usd], ["rework $", (r) => r.rework, usd], ["rework share", (r) => r.reworkShare, share],
  ["first pass", (r) => r.firstPass, share], ["tasks", (r) => (r.firstPass === null ? null : r.tasks), String],
  ["rounds", (r) => r.rounds, (v) => v.toFixed(1)], ["tool errors", (r) => r.toolErrors, share],
];
const change = (a, b) => (a === null || b === null || a === undefined || b === undefined ? "" : a ? ` (${b >= a ? "+" : ""}${Math.round((100 * (b - a)) / a)}%)` : "");

function printAgents(main, before) {
  const L = [], k = main.metrics.keys;
  L.push(`Agents ${main.window} · ${main.metrics.rows.filter((r) => r.type !== "(main sessions)").reduce((s, r) => s + r.runs, 0)} runs · task keys: regex ${k.regex}, description ${k.description}, prompt ${k.prompt}`);
  L.push(...(before ? [`Compared with ${before.window}: each cell is before → now`] : []), "", ["type", ...CELLS.map((c) => c[0])].join(" | "));
  const types = [...new Set([...main.metrics.rows, ...(before?.metrics.rows ?? [])].map((r) => r.type))];
  for (const type of types) {
    const now = main.metrics.rows.find((r) => r.type === type), was = before?.metrics.rows.find((r) => r.type === type);
    const few = before && ((now?.runs ?? 0) < FEW || (was?.runs ?? 0) < FEW) ? " (few)" : "";
    const cells = CELLS.map(([name, get, f]) => {
      const b = now ? get(now) : null;
      if (!before) return num(b, f);
      const a = was ? get(was) : null;
      const fewTasks = name === "first pass" && ((now?.tasks ?? 0) < FEW || (was?.tasks ?? 0) < FEW) && (a !== null || b !== null) ? " (few)" : "";
      return `${num(a, f)} → ${num(b, f)}${change(a, b)}${fewTasks}`;
    });
    L.push([`${type}${few}`, ...cells].join(" | "));
  }
  if (main.metrics.rework.length) {
    L.push("", "Top rework (now): type | task | runs | $");
    for (const t of main.metrics.rework) L.push(`${t.type} | ${short(t.key, 60)} | ${t.runs} | ${usd(t.cost)}`);
  }
  console.log(L.join("\n"));
}

function agentsMode() {
  const { since, until } = window();
  const cmp = opt("compare") === undefined ? null : String(opt("compare")).split("..");
  if (cmp && (cmp.length !== 2 || cmp.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d)))) fail("--compare wants YYYY-MM-DD..YYYY-MM-DD");
  const before = cmp ? { since: new Date(`${cmp[0]}T00:00:00`), until: new Date(`${cmp[1]}T23:59:59`) } : null;
  const earliest = before && before.since < since ? before.since : since;
  const sessions = projectDirs().flatMap((dir) => loadSessions(dir, earliest));
  let taskKey = null;
  try { taskKey = typeof opt("task-key") === "string" ? new RegExp(opt("task-key")) : null; } catch (e) { fail(`Invalid --task-key: ${e.message}`); }
  const of = (w) => ({ window: `${day(w.since)}..${day(w.until)}`, metrics: agentMetrics(sessions, { ...w, taskKey }) });
  const main = of({ since, until }), prev = before ? of(before) : null;
  if (opt("json")) console.log(JSON.stringify({ window: main.window, ...main.metrics, compare: prev && { window: prev.window, ...prev.metrics } }));
  else printAgents(main, prev);
}

function printFails(sessions, type) {
  const lines = failLines(sessions, type), runs = lines.filter((l) => l.startsWith("--- ")).length;
  if (typeof opt("out") !== "string") return console.log(lines.length ? lines.join("\n") : `No failed reports of "${type}" in this window.`);
  const text = `${lines.join("\n")}\n`;
  writeFileSync(opt("out"), text);
  console.log(`${runs} failed reports of ${type} in ${opt("out")} (~${k(text.length / 4)} tokens)`);
}

function writeCoverage(data) {
  const { since, until, sessions } = data, measured = measure(data);
  const rows = coverageRows({ measured, sessions, part: opt("part"), agentRows: agentMetrics(sessions, { since, until }).rows });
  writeFileSync(opt("coverage"), skeleton(rows));
  console.log(`Coverage: ${rows.length} rows to judge in ${opt("coverage")}`);
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();

function checkArgs() {
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) continue;
    const name = args[i].slice(2);
    if (VALUE_OPTIONS.includes(name)) i++;
    else if (!FLAGS.includes(name)) fail(`Unknown option ${args[i]} (--help lists the options)`);
  }
}

// The usage is this file's opening comment.
function usage() {
  return readFileSync(new URL(import.meta.url), "utf8").split("\nimport ")[0].replace(/^#!.*\n/, "").replace(/^\/\/ ?/gm, "");
}

function main() {
  checkArgs();
  if (opt("help")) return console.log(usage());
  if (opt("agents") || opt("rework")) return agentsMode();
  const data = load();
  if (!data.sessions.length) { console.log("No sessions in this window."); process.exit(0); }
  if (opt("sources")) console.log(sourcesLines(data.sessions, data).join("\n"));
  else if (opt("issues")) printIssues(data.sessions, opt("out"));
  else if (typeof opt("coverage") === "string") writeCoverage(data);
  else if (typeof opt("fails") === "string") printFails(data.sessions, opt("fails"));
  else if (typeof opt("hook") === "string") printHook(data.sessions, opt("hook"));
  else if (String(opt("steps")).includes("#")) console.log(runLines(data.sessions, opt("steps")).join("\n"));
  else if (opt("steps")) for (const s of data.sessions) console.log(stepsLines(s, opt("around")).join("\n"));
  else if (opt("prompts")) printPrompts(data.sessions);
  else if (opt("scripts")) printScripts(data.sessions);
  else if (opt("total")) { const r = measure(data); console.log(`${usd(r.cost.total)} in ${r.requests} requests (${r.sessions} sessions, ${r.agents} subagents)`); }
  else print(measure(data));
}

export { measure };
