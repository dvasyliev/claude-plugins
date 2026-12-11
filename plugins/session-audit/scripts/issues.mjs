// --issues: for each session of the period, what the author said (every message), which tool calls they
// rejected (with their reason) and which tool errors repeat. The output is large, so it goes to a file: stdout
// gets one total line and the batches (line ranges of about 30k tokens) that subagents read, never the main session.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const short = (s, n) => String(s).replace(/\s+/g, " ").trim().slice(0, n);
const MESSAGE_CHARS = 500;
const BATCH_TOKENS = 30_000;
const USER_SAID = /the user said:\s*([\s\S]*)$/i;
const tokens = (chars) => Math.round(chars / 4);
const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);

const inputHead = (c) => short(c.input.command ?? c.input.file_path ?? c.input.url ?? c.input.pattern ?? JSON.stringify(c.input), 100);

// The user's own words in a rejection ("To tell you how to proceed, the user said: ..."), else what kind of refusal it was.
function rejectionReason(c) {
  const said = USER_SAID.exec(c.errorText ?? "")?.[1];
  if (said?.trim()) return `reason: ${short(said, 300)}`;
  return /doesn't want to proceed/.test(c.errorText ?? "") ? "no reason given" : "refused by a rule or hook";
}

// Tool errors whose first line repeats 2+ times in the session: [first line, count].
export function repeatedErrors(calls) {
  const counts = new Map();
  for (const c of calls) {
    if (!c.error || c.denied) continue;
    const line = short((c.errorText ?? "").split("\n").find((l) => l.trim()) ?? "", 140);
    if (line) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
}

// One block of lines per session that has an author message beyond the first.
export function issueBlocks(sessions) {
  const blocks = [];
  for (const s of sessions) {
    const m = s.main;
    if (m.prompts.length < 2) continue;
    const denied = m.calls.filter((c) => c.denied);
    const errors = repeatedErrors(m.calls);
    const events = [
      ...m.prompts.map((p) => ({ ts: p.ts, line: `[${p.ts.slice(5, 16)}] ${short(p.text, MESSAGE_CHARS)}` })),
      ...denied.map((c) => ({ ts: c.ts, line: `[${c.ts.slice(5, 16)}] REJECTED ${c.name}: ${inputHead(c)} (${rejectionReason(c)})` })),
    ].sort((a, b) => a.ts.localeCompare(b.ts));
    const lines = [
      `${s.id.slice(0, 8)} ${(m.cwd ?? s.project).split("/").at(-1)}: ${short(m.prompts[0].text, 60)}`,
      ...events.map((e) => e.line),
      ...errors.map(([line, n]) => `error ${n}×: ${line}`),
    ];
    blocks.push({ id: s.id.slice(0, 8), lines, messages: m.prompts.length, rejections: denied.length, errors: errors.length });
  }
  return blocks;
}

// Whole sessions go into a batch until it holds about BATCH_TOKENS; a session bigger than that is a batch alone.
export function batchesOf(blocks) {
  const batches = [];
  let line = 1, cur = null;
  for (const b of blocks) {
    const chars = b.lines.reduce((n, l) => n + l.length + 1, 0);
    if (!cur || (cur.chars > 0 && tokens(cur.chars + chars) > BATCH_TOKENS)) batches.push(cur = { first: b.id, from: line, chars: 0 });
    cur.last = b.id; cur.chars += chars; cur.to = line + b.lines.length - 1;
    line += b.lines.length;
  }
  return batches;
}

export function printIssues(sessions, out) {
  const blocks = issueBlocks(sessions);
  const file = typeof out === "string" ? out : join(mkdtempSync(join(tmpdir(), "session-audit-")), "issues.txt");
  const lines = blocks.flatMap((b) => b.lines);
  writeFileSync(file, lines.length ? `${lines.join("\n")}\n` : "");
  const sum = (f) => blocks.reduce((n, b) => n + f(b), 0);
  const total = tokens(lines.reduce((n, l) => n + l.length + 1, 0));
  console.log(`Total: ${blocks.length} sessions, ${sum((b) => b.messages)} author messages, ${sum((b) => b.rejections)} rejections, ${sum((b) => b.errors)} repeated errors, ~${k(total)} tokens`);
  console.log(`File: ${file} (${lines.length} lines; subagents read their line range, the main session never reads it)`);
  batchesOf(blocks).forEach((b, i) => console.log(`batch ${i + 1}: ${b.first}..${b.last}, lines ${b.from}-${b.to} (~${k(tokens(b.chars))} tokens)`));
}
