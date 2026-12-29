// `measure.mjs --sources`: what each source of context costs. A block (tool result, attachment, skill text, message)
// costs tokens × (cache write + steps it stays in context × cache read); it stays until a compaction or the end.
// Tokens are chars / 4. Re-reads the transcripts block by block (parse.mjs keeps only per-request records).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { INLINE_SCRIPT, bashHead, priceOf } from "./parse.mjs";

const READS = new Set(["cat", "sed", "head", "tail", "grep", "rg", "ls", "wc", "find", "for"]);
const tokens = (s) => Math.round((s ?? "").length / 4);
const blockText = (c) =>
  typeof c === "string" ? c
  : Array.isArray(c) ? c.map((x) => x.text ?? (typeof x.content === "string" ? x.content : Array.isArray(x.content) ? x.content.map((y) => y.text ?? "").join("") : "")).join("")
  : "";
const lead = (s, n = 45) => s.replace(/\s+/g, " ").trim().slice(0, n);

// [kind, detail] of a Bash call: what it really runs, grouped into file reads/search, scripts, git and inline scripts.
function bashSource(command = "") {
  const [a = "?", b, c] = bashHead(command);
  const word = (w) => (w && !/[=/"'$]/.test(w) ? w : "");
  if (INLINE_SCRIPT.test(command)) return ["Bash: inline python/node", a];
  if (READS.has(a)) return ["Bash: file reads/search", a];
  if (a === "git" || a === "gh") return ["Bash: git", `${a} ${word(b)}`.trim()];
  if (a === "node") return ["Bash: scripts", `node ${(b ?? "").split("/").slice(-2).join("/")}`];
  if (["uv", "npm", "npx", "pnpm", "make", "bunx"].includes(a)) return ["Bash: scripts", [a, word(b), word(c)].filter(Boolean).join(" ")];
  return ["Bash: scripts", a];
}

// A Read path, repo-relative; the scratchpad folded to its extension; "[part]" when read by offset or limit.
function readDetail(path = "", input, cwd) {
  let p = path;
  if (cwd && p.startsWith(`${cwd}/`)) p = p.slice(cwd.length + 1);
  p = p.replace(/^\.claude\/worktrees\/[^/]+\//, "");
  if (/^\/(private\/)?tmp\//.test(p) || /^\/var\/folders\//.test(p)) p = `scratchpad/*${p.match(/\.\w+$/)?.[0] ?? ""}`;
  else if (p.startsWith(homedir())) p = `~${p.slice(homedir().length)}`;
  return p + (input?.limit || input?.offset ? " [part]" : "");
}

// The skill's folder name; a plugin that is itself the skill (".../humanizer/4.0.0") is named by the folder above the version.
function skillName(line) {
  const parts = line.replace("Base directory for this skill:", "").trim().split("/").filter(Boolean);
  const last = parts.at(-1) ?? "?";
  return /^\d+(\.\d+)+$/.test(last) && parts.length > 1 ? parts.at(-2) : last;
}

// [kind, detail] of a text block outside a tool result.
function textSource(t, firstPrompt, agentType) {
  if (firstPrompt) return ["subagent prompt", agentType];
  if (t.startsWith("Base directory for this skill:")) return ["skill text", skillName(t.split("\n")[0])];
  if (t.startsWith("<task-notification>")) return ["subagent hand-back", "task-notification"];
  if (t.startsWith("<command-") || t.includes("<command-name>")) return ["author message", "slash command"];
  if (t.startsWith("<ide_")) return ["other", "IDE opened file or selection"];
  if (t.startsWith("<system-reminder>")) return ["other", `system-reminder: ${lead(t.slice(17), 40)}`];
  return null;
}

function attachmentSource(a) {
  const body = a.content ?? a.stdout ?? a.prompt ?? "";
  const text = typeof body === "string" ? body : JSON.stringify(body);
  if (a.type === "hook_additional_context") return [["hook context", `${a.hookEvent}: ${lead(blockText(Array.isArray(a.content) ? a.content.map((x) => ({ text: x })) : a.content))}`], text];
  if (a.type === "nested_memory" || a.type === "file") return [[`attachment: ${a.type}`, a.displayPath ?? a.path ?? a.filename ?? "?"], text];
  if (/hook_success|hook_non_blocking|hook_blocking|deferred_tools|mcp_instructions/.test(a.type)) return [null, text];
  return [[`attachment: ${a.type}`, a.type === "queued_command" ? a.commandMode ?? "" : ""], text];
}

/** Block costs of one transcript file: calls add(kind, detail, tokens, stepsInContext, price). */
function walk(file, { agentType, cwd, since, until }, add) {
  let step = 0, model = "", alive = [], firstUser = true;
  const seen = new Set(), calls = new Map();
  const flush = () => { const p = priceOf(model); for (const b of alive) add(b.kind, b.detail, b.tok, step - b.born, p); alive = []; };
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    const ts = d.timestamp ? new Date(d.timestamp) : null;
    const push = (kind, detail, tok) => { if (tok > 0 && (!ts || (ts >= since && ts <= until))) alive.push({ kind, detail, tok, born: step }); };
    if (d.type === "system" && d.subtype === "compact_boundary") { flush(); continue; }
    if (d.type === "assistant") {
      const id = d.message?.id;
      if (id && !seen.has(id)) { seen.add(id); step++; model = d.message?.model ?? model; }
      for (const c of d.message?.content ?? []) if (c.type === "tool_use") calls.set(c.id, c);
      continue;
    }
    if (d.type === "attachment") {
      const [src, text] = attachmentSource(d.attachment ?? {});
      if (src) push(src[0], src[1], tokens(text));
      continue;
    }
    if (d.type !== "user") continue;
    const content = d.message?.content;
    if (d.isCompactSummary) { push("compaction summary", "", tokens(blockText(content))); firstUser = false; continue; }
    if (Array.isArray(content) && content.some((c) => c.type === "tool_result")) {
      for (const c of content) {
        if (c.type !== "tool_result") { if (c.type === "text") push("other", "text beside a tool result", tokens(c.text)); continue; }
        const call = calls.get(c.tool_use_id), tool = call?.name ?? "?", tok = tokens(blockText([c]));
        if (tool === "Bash") push(...bashSource(call.input?.command), tok);
        else if (tool === "Read") push("Read", readDetail(call.input?.file_path, call.input, cwd), tok);
        else if (tool === "Agent") push("subagent hand-back", call.input?.subagent_type ?? "general-purpose", tok);
        else push(`tool result: ${tool}`, "", tok);
      }
      continue;
    }
    const blocks = typeof content === "string" ? [content] : Array.isArray(content) ? content.map((c) => c.text ?? "") : [];
    for (const raw of blocks) {
      const t = raw.trim();
      const [kind, detail] = textSource(t, firstUser && agentType, agentType) ?? (d.isMeta ? ["other", `meta: ${lead(t, 40)}`] : ["author message", ""]);
      push(kind, detail, tokens(t));
    }
    firstUser = false;
  }
  flush();
}

const FILE_KIND = (kind, detail) => (detail ? `${kind}: ${detail}` : kind);

/** The three tables and the agent type × kind table, as text lines. */
export function sourcesLines(sessions, { since, until, top = 15 }) {
  const maps = { kind: new Map(), main: new Map(), agents: new Map(), type: new Map(), rules: new Map() };
  const bump = (map, key, tok, steps, cost) => {
    const a = map.get(key) ?? map.set(key, { tok: 0, cost: 0, n: 0, steps: 0 }).get(key);
    a.tok += tok; a.n++; a.steps += steps; a.cost += cost;
  };
  for (const s of sessions) {
    for (const part of [s.main, ...s.agents]) {
      const agentType = part === s.main ? null : part.type;
      const scope = agentType ? "agents" : "main";
      walk(part.file, { agentType, cwd: part.cwd, since, until }, (kind, detail, tok, steps, p) => {
        const cost = (tok / 1e6) * (p[2] + steps * p[4]);
        bump(maps.kind, kind, tok, steps, cost);
        bump(maps[scope], FILE_KIND(kind, detail), tok, steps, cost);
        bump(maps.type, `${agentType ?? "main"} | ${kind}`, tok, steps, cost);
        if (kind === "attachment: nested_memory") bump(maps.rules, detail, tok, steps, cost);
      });
    }
  }
  const total = [...maps.kind.values()].reduce((x, v) => x + v.cost, 0);
  const rows = (map, n) => [...map.entries()].sort((a, b) => b[1].cost - a[1].cost).slice(0, n)
    .map(([key, v]) => `${key} | $${v.cost.toFixed(1)} | ${(v.tok / 1e6).toFixed(2)}M | ${v.n} | ${Math.round(v.steps / v.n)}`);
  const head = (first) => `${first} | $ | tokens | blocks | avg steps in context`;
  return [
    `Cost of context by source: $${total.toFixed(0)} (each block: tokens × (cache write + steps in context × cache read); tokens are chars/4)`,
    "Not here: CLAUDE.md and rules without `paths:` are part of the system prompt, which transcripts do not hold (see A6 and the start context).",
    "", "By source kind:", head("kind"), ...rows(maps.kind, 40),
    "", `Main sessions, top ${top}:`, head("source"), ...rows(maps.main, top),
    "", `Subagents, top ${top}:`, head("source"), ...rows(maps.agents, top),
    "", `By agent type × kind, top ${top}:`, head("type | kind"), ...rows(maps.type, top),
    "", "Rules and CLAUDE.md files read during sessions, all of them:", head("file"), ...rows(maps.rules, Infinity),
  ];
}
