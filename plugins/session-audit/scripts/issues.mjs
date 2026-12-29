// --issues: for each session of the period, what the author said (every message), which tool calls they
// rejected (with their reason) and which tool errors repeat; before each message the agent's last tool call, after a
// message that repeats an earlier one the session and time of that one. The output goes to a file: stdout gets the
// total, who reads it (main session, one subagent or one per batch) and the batches (line ranges of about 30k tokens).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const short = (s, n) => String(s).replace(/\s+/g, " ").trim().slice(0, n);
const MESSAGE_CHARS = 500;
const BATCH_TOKENS = 30_000;
const SHORT_MESSAGE = 200;
const USER_SAID = /the user said:\s*([\s\S]*)$/i;
const tokens = (chars) => Math.round(chars / 4);
const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);

const inputHead = (c) => short(c.input.command ?? c.input.file_path ?? c.input.url ?? c.input.pattern ?? JSON.stringify(c.input), 100);

// The user's own words in a rejection ("To tell you how to proceed, the user said: ..."), else what kind of refusal it was.
function rejectionReason(c) {
  const said = USER_SAID.exec(c.errorText ?? "")?.[1];
  if (said?.trim()) return `reason: ${short(said, 300)}`;
  if (/doesn't want to proceed/.test(c.errorText ?? "")) return "no reason given";
  // A hook's text starts with "PreToolUse:<tool> hook error: [<command>]: ", which says nothing about why.
  const why = short((c.errorText ?? "").replace(/^\S+ hook error: (\[[^\]]*\]: )?/, ""), 200);
  return why ? `refused by a rule or hook: ${why}` : "refused by a rule or hook";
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

// The agent's last tool call before an author message, so a reader sees what the message answers without the transcript.
function lastAction(calls, ts, prevTs) {
  const c = calls.findLast((x) => x.ts < ts && (!prevTs || x.ts > prevTs));
  return c ? `  after: ${c.name} ${inputHead(c)}${c.error ? " (error)" : ""}` : "  after: text reply only";
}

// Words of any language, so the check does not depend on the language the author writes in.
const wordsOf = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []));
const SIMILAR = 0.6;
const SIMILAR_MIN_WORDS = 5;

// For each message, the earlier message (in any session of the period) it repeats: Jaccard similarity of their words.
export function similarMessages(messages) {
  const seen = [], found = new Map();
  for (const m of [...messages].sort((a, b) => a.ts.localeCompare(b.ts))) {
    const w = wordsOf(m.text);
    if (w.size < SIMILAR_MIN_WORDS) continue;
    const hit = seen.find((o) => {
      let common = 0;
      for (const x of w) if (o.w.has(x)) common++;
      return common / (w.size + o.w.size - common) >= SIMILAR;
    });
    if (hit) found.set(m, hit.m);
    seen.push({ m, w });
  }
  return found;
}

// The author's picks in dialogs. The first option is the recommended one by convention, whatever the language.
function dialogAnswers(calls) {
  return calls.flatMap((c) => Object.entries(c.answers ?? {}).map(([question, answer]) => {
    const first = c.input.questions?.find((q) => q.question === question)?.options?.[0]?.label;
    return { ts: c.ts, line: `[${c.ts.slice(5, 16)}] ASKED: ${short(question, 200)} -> ${short(answer, 120)}${answer === first ? " (first option)" : ""}` };
  }));
}

// One block of lines per session with an author message beyond the first, a dialog answer, or a message another
// session repeats. `message` marks the author-message lines.
export function issueBlocks(sessions) {
  const all = sessions.flatMap((s) => s.main.prompts.filter((p) => !p.byAgent).map((p) => Object.assign(p, { session: s.id.slice(0, 8) })));
  const similar = similarMessages(all);
  const repeated = new Set([...similar].flatMap(([m, earlier]) => (m.session === earlier.session ? [] : [m.session, earlier.session])));
  const blocks = [];
  for (const s of sessions) {
    const m = s.main;
    const answers = dialogAnswers(m.calls);
    const denied = m.calls.filter((c) => c.denied);
    const errors = repeatedErrors(m.calls);
    // A session with only the message that started it is a run nobody answered, unless something in it went wrong.
    const authored = m.prompts.filter((p) => !p.byAgent);
    const unanswered = !authored.length || (authored.length === 1 && authored[0] === m.prompts[0]);
    if (!m.prompts.length || (unanswered && !answers.length && !denied.length && !errors.length && !repeated.has(s.id.slice(0, 8)))) continue;
    const events = [
      ...m.prompts.flatMap((p, i) => {
        const like = similar.get(p);
        const repeat = like ? ` (similar to ${like.session} [${like.ts.slice(5, 16)}])` : "";
        const who = p.byAgent ? "not the author: " : "";
        const msg = { ts: p.ts, line: `[${p.ts.slice(5, 16)}] ${who}${short(p.text, MESSAGE_CHARS)}${repeat}`, message: !p.byAgent };
        if (!i) return [msg];
        const said = p.said && p.text.length <= SHORT_MESSAGE ? [{ ts: p.ts, line: `  said: ${short(p.said, 300)}` }] : [];
        return [{ ts: p.ts, line: lastAction(m.calls, p.ts, m.prompts[i - 1].ts) }, ...said, msg];
      }),
      ...answers,
      ...denied.map((c) => ({ ts: c.ts, line: `[${c.ts.slice(5, 16)}] REJECTED ${c.name}: ${inputHead(c)} (${rejectionReason(c)})` })),
    ].sort((a, b) => a.ts.localeCompare(b.ts));
    const rows = [
      { line: `${s.id.slice(0, 8)} ${(m.cwd ?? s.project).split("/").at(-1)}: ${short(m.prompts[0].text, 60)}` },
      ...events,
      ...errors.map(([line, n]) => ({ line: `error ${n}×: ${line}` })),
    ];
    blocks.push({ id: s.id.slice(0, 8), lines: rows.map((r) => r.line), message: rows.map((r) => !!r.message), messages: authored.length, rejections: denied.length, errors: errors.length });
  }
  return blocks;
}

// Whole sessions go into a batch until it holds about BATCH_TOKENS. A session bigger than that is cut into parts of
// about BATCH_TOKENS, in order, so one reader never gets more than one batch's worth. `messages`: author messages in the batch.
export function batchesOf(blocks) {
  const batches = [];
  let line = 1, cur = null;
  const lineChars = (l) => l.length + 1;
  for (const b of blocks) {
    const chars = b.lines.reduce((n, l) => n + lineChars(l), 0);
    if (tokens(chars) > BATCH_TOKENS) {
      let part = null, parts = [];
      b.lines.forEach((l, i) => {
        if (!part || (part.chars > 0 && tokens(part.chars + lineChars(l)) > BATCH_TOKENS)) parts.push(part = { first: b.id, last: b.id, from: line + i, chars: 0, messages: 0 });
        part.chars += lineChars(l); part.to = line + i; part.messages += b.message?.[i] ? 1 : 0;
      });
      parts.forEach((p, i) => batches.push({ ...p, part: `${i + 1}/${parts.length}` }));
      cur = null;
    } else {
      if (!cur || (cur.chars > 0 && tokens(cur.chars + chars) > BATCH_TOKENS)) batches.push(cur = { first: b.id, from: line, chars: 0, messages: 0 });
      cur.last = b.id; cur.chars += chars; cur.to = line + b.lines.length - 1; cur.messages += b.message?.filter(Boolean).length ?? b.messages;
    }
    line += b.lines.length;
  }
  return batches;
}

// Who reads the file: a small one costs less read in the main session than the base context of a subagent.
const MAIN_TOKENS = 15_000;
const ONE_AGENT_TOKENS = 40_000;
export const readerOf = (total, batches) => (total <= MAIN_TOKENS ? "main session (no subagent)" : total <= ONE_AGENT_TOKENS ? "1 subagent (the whole file)" : `${batches} subagents (one per batch)`);

export function printIssues(sessions, out) {
  const blocks = issueBlocks(sessions);
  const file = typeof out === "string" ? out : join(mkdtempSync(join(tmpdir(), "session-audit-")), "issues.txt");
  const lines = blocks.flatMap((b) => b.lines);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, lines.length ? `${lines.join("\n")}\n` : "");
  const sum = (f) => blocks.reduce((n, b) => n + f(b), 0);
  const total = tokens(lines.reduce((n, l) => n + l.length + 1, 0));
  console.log(`Total: ${blocks.length} sessions, ${sum((b) => b.messages)} author messages, ${sum((b) => b.rejections)} rejections, ${sum((b) => b.errors)} repeated errors, ~${k(total)} tokens`);
  console.log(`File: ${file} (${lines.length} lines)`);
  const batches = batchesOf(blocks);
  console.log(`Read: ${readerOf(total, batches.length)}`);
  batches.forEach((b, i) => console.log(`batch ${i + 1}: ${b.first}..${b.last}${b.part ? ` part ${b.part}` : ""}, lines ${b.from}-${b.to}, ${b.messages} author messages (~${k(tokens(b.chars))} tokens)`));
}
