// Reads Claude Code session transcripts (~/.claude/projects/<project>/<session>.jsonl and
// <session>/subagents/agent-*.jsonl) into plain per-request and per-call records.
// No dependencies; one pass per file. Used by measure.mjs.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

// $ per million tokens: input, output, cache write 5 min, cache write 1 h, cache read.
// API-equivalent list prices, not a bill. Edit here when prices change: the first key a model's id contains
// wins, so a newer version goes above the plain one. Checked 2026-12-23: platform.claude.com/docs/en/about-claude/pricing.
export const PRICES = {
  "opus-5-6": [4, 20, 5, 8, 0.2],
  "opus-5-5": [4, 20, 5, 8, 0.2],
  "opus-5": [5, 25, 6.25, 10, 0.5],
  "sonnet-5-6": [2, 10, 2.5, 4, 0.1],
  "sonnet-5-5": [2, 10, 2.5, 4, 0.1],
  "sonnet-5": [2, 10, 2.5, 4, 0.2],
  "haiku-5-5": [0.1, 0.5, 0.125, 0.2, 0.01], // prompts up to 100k tokens; longer ones cost five times as much
  haiku: [1, 5, 1.25, 2, 0.1],
  "fable-5-2": [8, 40, 10, 16, 0.2],
  "fable-5-1": [10, 50, 12.5, 20, 0.25],
  fable: [10, 50, 12.5, 20, 1],
};
// A model not in PRICES is priced as Opus 5 and named in the report's "unpriced models" warning.
const FALLBACK = PRICES["opus-5"];
const keyOf = (model = "") => Object.keys(PRICES).find((k) => model.includes(k));
export const isPriced = (model) => Boolean(keyOf(model));
export const priceOf = (model) => PRICES[keyOf(model)] ?? FALLBACK;

export const PROJECTS_DIR = join(homedir(), ".claude", "projects");

// Claude Code names a project folder after its path with every non-alphanumeric character as "-".
const dirName = (path) => path.replace(/[^A-Za-z0-9]/g, "-");
export const projectDirOf = (path) => join(PROJECTS_DIR, dirName(path));

// The first cwd recorded in a folder's newest transcript (read from its first 64 KB only).
function cwdOf(dir) {
  const file = readdirSync(dir).filter((n) => n.endsWith(".jsonl")).map((n) => join(dir, n)).sort((a, b) => statSync(b).mtime - statSync(a).mtime)[0];
  if (!file) return null;
  const fd = openSync(file, "r"), buf = Buffer.alloc(65_536);
  const n = readSync(fd, buf, 0, buf.length, 0);
  closeSync(fd);
  return buf.toString("utf8", 0, n).match(/"cwd":"((?:[^"\\]|\\.)*)"/)?.[1] ?? null;
}

/** The project's own transcript folder plus those of its worktrees and subfolders (a sibling "proj-old" is not one). */
export function relatedDirs(root, path) {
  const base = dirName(path);
  if (!existsSync(root)) return [join(root, base)];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (d.name === base || d.name.startsWith(`${base}-`)))
    .map((d) => join(root, d.name))
    .filter((dir) => basename(dir) === base || (cwdOf(dir) ?? "").startsWith(`${path}/`));
}

const SYSTEM_PROMPT_PREFIXES = [
  "<", "Base directory for this skill", "This session is being continued", "Another Claude session sent",
  "Stop hook feedback", "[Request interrupted", "Caveat:",
];

const resultText = (content) =>
  typeof content === "string" ? content
  : Array.isArray(content) ? content.map((c) => (c.type === "text" ? c.text : c.type === "image" ? "[image]" : "")).join("\n")
  : "";

// What the author typed: the text blocks that are not wrappers. VS Code sends the opened file as its own block
// ("<ide_opened_file>…") before the message, so each block is checked on its own.
export function authorText(d) {
  if (d.type !== "user" || d.isMeta || d.isCompactSummary || d.isVisibleInTranscriptOnly) return "";
  const content = d.message?.content;
  if (Array.isArray(content) && content.some((c) => c.type === "tool_result")) return "";
  const blocks = typeof content === "string" ? [content] : Array.isArray(content) ? content.map((c) => (c.type === "text" ? c.text ?? "" : "")) : [];
  return blocks.map((t) => t.trim()).filter((t) => t && !SYSTEM_PROMPT_PREFIXES.some((p) => t.startsWith(p))).join("\n");
}

export const isAuthorPrompt = (d) => authorText(d).length > 0;

// A prompt an agent or a script wrote: a task given through the SDK (no human origin), or a message from another
// session pasted into the terminal (a stray character before it gets it past the wrapper check). Older versions record
// neither field, so their messages stay the author's.
const byAgent = (d, text) => (d.turnOrigin === "sdk" && !d.origin) || /^[^<]{0,3}<hc[ >]/.test(text);

// The first three words of what a Bash command really runs, past "rtk", "cd x &&" and env assignments
// (quoted values with spaces stay one word).
export function bashHead(command = "") {
  const words = command.trim().match(/(?:[^\s"';&]+|"[^"]*"|'[^']*')+|&&|;/g) ?? [];
  let i = 0;
  for (;;) {
    const w = words[i] ?? "";
    if (w === "&&" || w === ";" || w === "rtk" || /^[A-Za-z_]\w*=/.test(w)) i++;
    else if (w === "cd" && ["&&", ";"].includes(words[i + 2])) i += 3;
    else break;
  }
  return words.slice(i, i + 3);
}

// What the agent said last before an author message: its end holds the question or the offer the message answers.
const SAID_CHARS = 300;

const INLINE_SCRIPT =/\b(python3?|node|bun|uv run python|deno)\b[^\n|;]*?(\s-c\s|\s-e\s|\s-\s*<<|<<-?\s*['"]?[A-Z]+)/;

/**
 * Parse one transcript file. Returns {requests, calls, prompts, compactions, hooks, shape, listing, deferred, meta}.
 * requests: one per API response (deduplicated by message id), with tokens, cost and the prompt it served.
 * calls: one per tool_use, with its result size and error flags.
 */
export function parseFile(file) {
  const out = {
    file, requests: [], calls: [], prompts: [], compactions: [], hooks: { stop: [], blocks: [], fires: [] }, unpriced: new Set(), claudeCost: null,
    shape: null, listing: null, deferred: { needsAuth: new Set(), failed: new Set() }, mcpServers: new Set(),
    entrypoint: null, cwd: null, version: null, firstPrompt: "", report: "",
  };
  const seen = new Map();
  const callById = new Map();
  const hookRuns = new Map();
  // Hook fires still waiting for the assistant step that follows them, and that step (shared by those fires).
  let openFires = [], step = null;
  let prompt = "";
  let afterCompact = false;
  // `said` is what the agent wrote since the last author message; `lastText` is its last text, for the report.
  let handback = "", lastText = "", said = "";
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    out.entrypoint ??= d.entrypoint ?? null;
    out.cwd ??= d.cwd ?? null;
    out.version ??= d.version ?? null;
    if (d.type === "api-request-shape" && !out.shape) out.shape = d.shape;
    if (d.type === "attachment") {
      const a = d.attachment ?? {};
      if (a.type === "skill_listing" && (a.isInitial || !out.listing)) out.listing = { names: a.names ?? [], chars: (a.content ?? "").length };
      if (a.type === "deferred_tools_delta") {
        for (const s of a.needsAuthMcpServers ?? []) out.deferred.needsAuth.add(s);
        for (const s of a.failedMcpServers ?? []) out.deferred.failed.add(s);
      }
      if (a.type === "mcp_instructions_delta") for (const s of a.addedNames ?? []) out.mcpServers.add(s);
      if (a.type === "hook_blocking_error") out.hooks.blocks.push({ ts: d.timestamp });
      // A hook's stdout is recorded in hook_success (with its command); the text it injected into the context
      // follows as hook_additional_context. Both carry the same toolUseID for tool hooks.
      if (a.type === "hook_success" && a.stdout) {
        let ctx = a.stdout;
        try { ctx = JSON.parse(a.stdout)?.hookSpecificOutput?.additionalContext ?? ctx; } catch { /* plain text output */ }
        (hookRuns.get(a.toolUseID) ?? hookRuns.set(a.toolUseID, []).get(a.toolUseID)).push({ command: a.command ?? "", ctx: String(ctx) });
      }
      if (a.type === "hook_additional_context") {
        const text = (Array.isArray(a.content) ? a.content : [a.content ?? ""]).join("\n");
        const lead = text.slice(0, 40);
        const run = (hookRuns.get(a.toolUseID) ?? []).find((r) => r.ctx.includes(lead));
        const fire = { ts: d.timestamp, event: a.hookEvent ?? "", name: a.hookName ?? "", command: run?.command ?? "", chars: text.length, text: text.slice(0, 1500), next: null, skip: callById.get(a.toolUseID)?.req.key ?? null };
        out.hooks.fires.push(fire);
        openFires.push(fire);
      }
      continue;
    }
    if (d.type === "system" && d.subtype === "compact_boundary") {
      const m = d.compactMetadata ?? {};
      out.compactions.push({ ts: d.timestamp, trigger: m.trigger, pre: m.preTokens ?? 0, post: m.postTokens ?? 0, ms: m.durationMs ?? 0 });
      afterCompact = true;
      continue;
    }
    if (d.type === "system" && d.subtype === "stop_hook_summary") {
      out.hooks.stop.push({ ts: d.timestamp, ms: (d.hookInfos ?? []).reduce((s, h) => s + (h.durationMs ?? 0), 0) });
      continue;
    }
    // Claude Code's own running total for the whole session (subagents and side calls included).
    if (d.type === "cost-state") { out.claudeCost = d.totalCostUSD ?? null; continue; }
    if (d.type === "user") {
      if (!out.firstPrompt) {
        const content = d.message?.content;
        if (typeof content === "string") out.firstPrompt = content;
        else if (Array.isArray(content) && !content.some((c) => c.type === "tool_result")) out.firstPrompt = resultText(content);
      }
      const typed = authorText(d);
      if (typed) {
        prompt = typed;
        out.prompts.push({ ts: d.timestamp, text: prompt, said: said.slice(-SAID_CHARS), byAgent: byAgent(d, typed) });
        said = "";
      }
      for (const c of Array.isArray(d.message?.content) ? d.message.content : []) {
        if (c.type !== "tool_result") continue;
        const call = callById.get(c.tool_use_id);
        if (!call) continue;
        const text = resultText(c.content);
        call.resultChars = text.length;
        if (call.name === "AskUserQuestion") call.answers = d.toolUseResult?.answers;
        call.error = Boolean(c.is_error);
        if (call.error) call.errorText = text.slice(0, 600);
        call.denied = d.permissionDecision?.decision === "reject" || (call.error && text.startsWith("The user doesn't want to proceed"));
      }
      continue;
    }
    if (d.type !== "assistant") continue;
    const msg = d.message ?? {};
    if (!msg.model || msg.model === "<synthetic>") continue;
    const key = `${msg.id}|${d.requestId ?? ""}`;
    let req = seen.get(key);
    // The step after a hook fire: the next response that is not the one holding the tool call the hook ran before.
    const fires = openFires.filter((f) => f.skip !== key);
    if (fires.length) {
      step = { key, text: "", tools: [] };
      for (const f of fires) f.next = step;
      openFires = openFires.filter((f) => f.skip === key);
    }
    if (step?.key === key) {
      for (const c of Array.isArray(msg.content) ? msg.content : []) {
        if (c.type === "text" && !step.text) step.text = (c.text ?? "").slice(0, 400);
        if (c.type === "tool_use") step.tools.push({ name: c.name, input: JSON.stringify(c.input ?? {}).slice(0, 400) });
      }
    }
    if (!req) {
      const u = msg.usage ?? {};
      const cw = u.cache_creation_input_tokens ?? 0;
      const cw1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
      const cw5m = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : cw;
      const [pin, pout, p5, p1, pread] = priceOf(msg.model);
      if (!isPriced(msg.model)) out.unpriced.add(msg.model);
      const input = u.input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0, output = u.output_tokens ?? 0;
      req = {
        ts: d.timestamp, model: msg.model, input, read, write: cw, write1h: cw1h, output,
        thinking: u.output_tokens_details?.thinking_tokens ?? 0,
        ctx: input + read + cw,
        cost: (input * pin + output * pout + cw5m * p5 + cw1h * p1 + read * pread) / 1e6,
        writeCost: (cw5m * p5 + cw1h * p1) / 1e6,
        skill: d.attributionSkill ?? null, mcp: d.attributionMcpServer ?? null,
        prompt, afterCompact, textChars: 0, key,
      };
      afterCompact = false;
      seen.set(key, req);
      out.requests.push(req);
    }
    const texts = (Array.isArray(msg.content) ? msg.content : []).filter((c) => c.type === "text").map((c) => c.text ?? "");
    if (texts.length) lastText = said = texts.join("\n");
    for (const c of Array.isArray(msg.content) ? msg.content : []) {
      if (c.type === "text") req.textChars += (c.text ?? "").length;
      if (c.type !== "tool_use") continue;
      if (c.name === "SubagentHandback") handback = c.input?.message ?? "";
      const call = { ts: d.timestamp, name: c.name, input: c.input ?? {}, inputChars: JSON.stringify(c.input ?? {}).length, resultChars: 0, error: false, denied: false, ctx: req.ctx, req };
      callById.set(c.id, call);
      out.calls.push(call);
    }
  }
  out.report = handback || lastText;
  return out;
}

const readMeta = (file) => {
  const meta = file.replace(/\.jsonl$/, ".meta.json");
  try { return JSON.parse(readFileSync(meta, "utf8")); } catch { return {}; }
};

/** All main sessions of a project folder touched since `since` (Date), each with its subagents; `only`: an id prefix. */
export function loadSessions(projectDir, since, only) {
  if (!existsSync(projectDir)) return [];
  const sessions = [];
  for (const name of readdirSync(projectDir)) {
    if (!name.endsWith(".jsonl") || (only && !name.startsWith(only))) continue;
    const file = join(projectDir, name);
    if (statSync(file).mtime < since) continue;
    const id = basename(name, ".jsonl");
    const session = { id, project: basename(projectDir), main: parseFile(file), agents: [] };
    const subDir = join(projectDir, id, "subagents");
    if (existsSync(subDir)) {
      for (const sub of readdirSync(subDir)) {
        if (!sub.endsWith(".jsonl")) continue;
        const subFile = join(subDir, sub);
        if (statSync(subFile).mtime < since) continue;
        const meta = readMeta(subFile);
        session.agents.push({ type: meta.agentType ?? "unknown", requested: meta.model ?? null, description: meta.description ?? "", ...parseFile(subFile) });
      }
    }
    sessions.push(session);
  }
  return sessions;
}

export { INLINE_SCRIPT };
