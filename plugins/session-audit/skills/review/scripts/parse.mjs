// Reads Claude Code session transcripts (~/.claude/projects/<project>/<session>.jsonl and
// <session>/subagents/agent-*.jsonl) into plain per-request and per-call records.
// No dependencies; one pass per file. Used by measure.mjs.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

// $ per million tokens: input, output, cache write 5 min, cache write 1 h, cache read.
// API-equivalent list prices, not a bill. Edit here when prices change.
export const PRICES = {
  "opus-5-5": [4, 20, 5, 8, 0.2],
  "opus-5": [5, 25, 6.25, 10, 0.5],
  "sonnet-5-5": [2, 10, 2.5, 4, 0.2],
  "sonnet-5": [3, 15, 3.75, 6, 0.3],
  haiku: [1, 5, 1.25, 2, 0.1],
  fable: [10, 50, 12.5, 20, 0.25],
};
const FALLBACK = PRICES["opus-5"];

export const priceOf = (model = "") => {
  const key = Object.keys(PRICES).find((k) => model.includes(k));
  return key ? PRICES[key] : FALLBACK;
};

export const PROJECTS_DIR = join(homedir(), ".claude", "projects");

// Claude Code names a project folder after its path with every non-alphanumeric character as "-".
export const projectDirOf = (path) => join(PROJECTS_DIR, path.replace(/[^A-Za-z0-9]/g, "-"));

const SYSTEM_PROMPT_PREFIXES = [
  "<", "Base directory for this skill", "This session is being continued", "Another Claude session sent",
  "Stop hook feedback", "[Request interrupted", "Caveat:",
];

const textOf = (content) =>
  typeof content === "string" ? content
  : Array.isArray(content) ? content.map((c) => (c.type === "text" ? c.text : "")).join("\n")
  : "";

const resultText = (content) =>
  typeof content === "string" ? content
  : Array.isArray(content) ? content.map((c) => (c.type === "text" ? c.text : c.type === "image" ? "[image]" : "")).join("\n")
  : "";

export function isAuthorPrompt(d) {
  if (d.type !== "user" || d.isMeta || d.isCompactSummary || d.isVisibleInTranscriptOnly) return false;
  const content = d.message?.content;
  if (Array.isArray(content) && content.some((c) => c.type === "tool_result")) return false;
  const text = textOf(content).trim();
  return text.length > 0 && !SYSTEM_PROMPT_PREFIXES.some((p) => text.startsWith(p));
}

// Strip the wrappers that hide what a Bash command really runs: "rtk ", "cd x && ", env assignments.
export function bashHead(command = "") {
  let c = command.trim().replace(/^(cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*)+/, "");
  c = c.replace(/^([A-Z_][A-Z0-9_]*=\S*\s+)+/, "").replace(/^rtk\s+/, "");
  return c.split(/\s+/).slice(0, 3);
}

const INLINE_SCRIPT = /\b(python3?|node|bun|uv run python|deno)\b[^\n|;]*?(\s-c\s|\s-e\s|\s-\s*<<|<<-?\s*['"]?[A-Z]+)/;

/**
 * Parse one transcript file. Returns {requests, calls, prompts, compactions, hooks, shape, listing, deferred, meta}.
 * requests: one per API response (deduplicated by message id), with tokens, cost and the prompt it served.
 * calls: one per tool_use, with its result size and error flags.
 */
export function parseFile(file) {
  const out = {
    file, requests: [], calls: [], prompts: [], compactions: [], hooks: { stopMs: 0, stopRuns: 0, blocks: 0 },
    shape: null, listing: null, deferred: { needsAuth: new Set(), failed: new Set() }, mcpServers: new Set(),
    entrypoint: null, cwd: null, version: null,
  };
  const seen = new Map();
  const callById = new Map();
  let prompt = "";
  let afterCompact = false;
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
      if (a.type === "hook_blocking_error") out.hooks.blocks++;
      continue;
    }
    if (d.type === "system" && d.subtype === "compact_boundary") {
      const m = d.compactMetadata ?? {};
      out.compactions.push({ ts: d.timestamp, trigger: m.trigger, pre: m.preTokens ?? 0, post: m.postTokens ?? 0, ms: m.durationMs ?? 0 });
      afterCompact = true;
      continue;
    }
    if (d.type === "system" && d.subtype === "stop_hook_summary") {
      out.hooks.stopRuns++;
      out.hooks.stopMs += (d.hookInfos ?? []).reduce((s, h) => s + (h.durationMs ?? 0), 0);
      continue;
    }
    if (d.type === "user") {
      if (isAuthorPrompt(d)) {
        prompt = textOf(d.message.content).trim();
        out.prompts.push({ ts: d.timestamp, text: prompt });
      }
      for (const c of Array.isArray(d.message?.content) ? d.message.content : []) {
        if (c.type !== "tool_result") continue;
        const call = callById.get(c.tool_use_id);
        if (!call) continue;
        const text = resultText(c.content);
        call.resultChars = text.length;
        call.error = Boolean(c.is_error);
        call.denied = Boolean(d.toolDenialKind) || (call.error && /denied|doesn't want to proceed|rejected/i.test(text.slice(0, 400)));
      }
      continue;
    }
    if (d.type !== "assistant") continue;
    const msg = d.message ?? {};
    if (!msg.model || msg.model === "<synthetic>") continue;
    const key = `${msg.id}|${d.requestId ?? ""}`;
    let req = seen.get(key);
    if (!req) {
      const u = msg.usage ?? {};
      const cw = u.cache_creation_input_tokens ?? 0;
      const cw1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
      const cw5m = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : cw;
      const [pin, pout, p5, p1, pread] = priceOf(msg.model);
      const input = u.input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0, output = u.output_tokens ?? 0;
      req = {
        ts: d.timestamp, model: msg.model, input, read, write: cw, write1h: cw1h, output,
        thinking: u.output_tokens_details?.thinking_tokens ?? 0,
        ctx: input + read + cw,
        cost: (input * pin + output * pout + cw5m * p5 + cw1h * p1 + read * pread) / 1e6,
        writeCost: (cw5m * p5 + cw1h * p1) / 1e6,
        skill: d.attributionSkill ?? null, mcp: d.attributionMcpServer ?? null,
        prompt, afterCompact, textChars: 0,
      };
      afterCompact = false;
      seen.set(key, req);
      out.requests.push(req);
    }
    for (const c of Array.isArray(msg.content) ? msg.content : []) {
      if (c.type === "text") req.textChars += (c.text ?? "").length;
      if (c.type !== "tool_use") continue;
      const call = { ts: d.timestamp, name: c.name, input: c.input ?? {}, inputChars: JSON.stringify(c.input ?? {}).length, resultChars: 0, error: false, denied: false, ctx: req.ctx, req };
      callById.set(c.id, call);
      out.calls.push(call);
    }
  }
  return out;
}

const readMeta = (file) => {
  const meta = file.replace(/\.jsonl$/, ".meta.json");
  try { return JSON.parse(readFileSync(meta, "utf8")); } catch { return {}; }
};

/** All main sessions of a project folder touched since `since` (Date), each with its subagents. */
export function loadSessions(projectDir, since) {
  if (!existsSync(projectDir)) return [];
  const sessions = [];
  for (const name of readdirSync(projectDir)) {
    if (!name.endsWith(".jsonl")) continue;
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
