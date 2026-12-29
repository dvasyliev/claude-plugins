import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { batchesOf, similarMessages } from "../scripts/issues.mjs";
import { clip, measure, stepsLines } from "../scripts/measure.mjs";
import { authorText, bashHead, isAuthorPrompt, loadSessions, parseFile, priceOf, relatedDirs } from "../scripts/parse.mjs";
import { sourcesLines } from "../scripts/sources.mjs";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts");
const at = (min) => new Date(Date.UTC(2026, 11, 1, 10, 0) + min * 60_000).toISOString();
const usage = (read, write, output = 100) => ({ input_tokens: 2, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: output, cache_creation: { ephemeral_1h_input_tokens: write, ephemeral_5m_input_tokens: 0 } });
const assistant = (min, id, u, content = [], model = "claude-opus-5-5") => ({ type: "assistant", timestamp: at(min), requestId: `r${id}`, entrypoint: "claude-vscode", cwd: "/tmp/proj", message: { id: `m${id}`, model, usage: u, content } });
const prompt = (min, text) => ({ type: "user", timestamp: at(min), message: { role: "user", content: text } });
const result = (min, id, text, isError = false, extra = {}) => ({ type: "user", timestamp: at(min), ...extra, message: { content: [{ type: "tool_result", tool_use_id: id, content: text, is_error: isError }] } });
const bash = (id, command) => ({ type: "tool_use", id, name: "Bash", input: { command } });
const write = (file, lines) => writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n"));
const REJECT = { permissionDecision: { decision: "reject", source: "config", reasonType: "rule" } };

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "sessions-"));
  write(join(dir, "aaaaaaaa-1.jsonl"), [
    prompt(0, "<ide_opened_file>x</ide_opened_file>"),
    prompt(0, "Fix the lesson text"),
    assistant(1, 1, usage(0, 70_000), [bash("t1", "rtk grep -n foo src/a.py")]),
    assistant(1, 1, usage(0, 70_000), [{ type: "text", text: "same response, streamed twice" }]),
    result(2, "t1", "x".repeat(25_000)),
    assistant(3, 2, usage(70_000, 500), [bash("t2", "python3 - <<'EOF'\nprint(1)\nEOF")]),
    result(4, "t2", "Permission to use Bash has been denied.", true, REJECT),
    { type: "system", subtype: "stop_hook_summary", timestamp: at(4), hookInfos: [{ durationMs: 6 * 60_000 }] },
    { type: "system", subtype: "compact_boundary", timestamp: at(5), compactMetadata: { trigger: "auto", preTokens: 170_000, postTokens: 30_000, durationMs: 40_000 } },
    // The compaction's summary is the new context: it is written to the cache again.
    assistant(6, 3, usage(0, 40_000)),
    // 90 minutes later: the cache has expired and the whole context is written again.
    assistant(96, 4, usage(0, 45_000)),
    assistant(97, 5, usage(45_000, 200), [], "claude-sonnet-5-5"),
    { type: "cost-state", sessionId: "aaaaaaaa-1", totalCostUSD: 1.5 },
  ]);
  mkdirSync(join(dir, "aaaaaaaa-1", "subagents"), { recursive: true });
  write(join(dir, "aaaaaaaa-1", "subagents", "agent-x.jsonl"), [assistant(2, 9, usage(0, 56_000), [], "claude-sonnet-5-5")]);
  writeFileSync(join(dir, "aaaaaaaa-1", "subagents", "agent-x.meta.json"), JSON.stringify({ agentType: "general-purpose", description: "Check one file", model: "sonnet" }));
  return dir;
}

test("one response streamed in several records is counted once", () => {
  const out = parseFile(join(fixture(), "aaaaaaaa-1.jsonl"));
  assert.equal(out.requests.length, 5);
  assert.equal(out.prompts.length, 1);
  assert.equal(out.compactions.length, 1);
  assert.equal(out.calls[0].resultChars, 25_000);
  assert.equal(out.claudeCost, 1.5, "Claude Code's own total from the last cost-state record");
});

test("a denial is a rejected permission decision or the user's no, not any error saying denied", () => {
  const dir = mkdtempSync(join(tmpdir(), "denials-"));
  write(join(dir, "s.jsonl"), [
    assistant(0, 1, usage(0, 10), [bash("a", "ls /x"), bash("b", "rm x"), bash("c", "cat y")]),
    result(1, "a", "Error: Access denied: path /private/tmp/x", true),
    result(1, "b", "Permission to use Bash has been denied.", true, REJECT),
    result(1, "c", "The user doesn't want to proceed with this tool use. The tool use was rejected.", true),
  ]);
  assert.deepEqual(parseFile(join(dir, "s.jsonl")).calls.map((c) => c.denied), [false, true, true]);
});

test("bashHead looks through rtk, cd, env prefixes and quoted values", () => {
  assert.deepEqual(bashHead("cd /x && rtk grep -n a b"), ["grep", "-n", "a"]);
  assert.deepEqual(bashHead("FOO=1 uv run pytest tests"), ["uv", "run", "pytest"]);
  assert.equal(bashHead(`F="generated/Django Security/S01. L03. x.html"; sed -i '' -e 's/a/b/' "$F"`)[0], "sed");
  assert.deepEqual(bashHead(`cd "/a b/c"; make lesson LESSON_DIR="$PWD/x y"`).slice(0, 2), ["make", "lesson"]);
});

test("isAuthorPrompt skips wrappers and tool results", () => {
  assert.equal(isAuthorPrompt(prompt(0, "<system-reminder>x</system-reminder>")), false);
  assert.equal(isAuthorPrompt(result(0, "t", "x")), false);
  assert.equal(isAuthorPrompt(prompt(0, "go")), true);
});

test("a VS Code message with an opened-file block still counts as the author's", () => {
  const d = { type: "user", timestamp: at(0), message: { content: [{ type: "text", text: "<ide_opened_file>a.py</ide_opened_file>" }, { type: "text", text: "Fix the import" }] } };
  assert.equal(isAuthorPrompt(d), true);
  assert.equal(authorText(d), "Fix the import");
});

test("prices: 5 min and 1 h cache writes apart, unknown models flagged", () => {
  const dir = mkdtempSync(join(tmpdir(), "prices-"));
  const u = { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 2e6, cache_creation: { ephemeral_5m_input_tokens: 1e6, ephemeral_1h_input_tokens: 1e6 } };
  write(join(dir, "s.jsonl"), [assistant(0, 1, u), assistant(1, 2, usage(0, 10), [], "claude-mystery-9")]);
  const out = parseFile(join(dir, "s.jsonl"));
  assert.ok(Math.abs(out.requests[0].cost - (4 + 20 + 5 + 8 + 0.2)) < 1e-9, String(out.requests[0].cost));
  assert.deepEqual([...out.unpriced], ["claude-mystery-9"]);
  assert.equal(priceOf("claude-sonnet-5-5-20261101")[1], 10);
  assert.deepEqual(priceOf("claude-opus-5-6"), [4, 20, 5, 8, 0.2]);
  assert.deepEqual(priceOf("claude-sonnet-5-6"), [2, 10, 2.5, 4, 0.1]);
  assert.deepEqual(priceOf("claude-haiku-5-5"), [0.1, 0.5, 0.125, 0.2, 0.01]);
  assert.deepEqual(priceOf("claude-fable-5-2"), [8, 40, 10, 16, 0.2]);
});

test("measure finds the pause, the compaction rewrite, the switch, the tiny agent and the inline script", () => {
  const dir = fixture();
  const since = new Date(at(-60)), until = new Date(at(200));
  const r = measure({ since, until, sessions: loadSessions(dir, new Date(0)) });
  const ids = r.signals.map((s) => s.id);
  assert.equal(r.sessions, 1);
  assert.equal(r.agents, 1);
  assert.equal(r.shares.cacheChurn.pauses[0], 1, "the write after 90 idle minutes");
  assert.equal(r.shares.cacheChurn.compactions[0], 1, "the write right after the compaction");
  assert.equal(r.shares.cacheChurn.switches[0], 0, "a small write after a switch is not a rebuild");
  assert.equal(r.check.claude, 1.5);
  for (const id of ["B3", "B4", "B5", "D1", "D3", "F3"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("B1"), "one compaction is below the threshold");
});

test("the window drops work done before it, Stop hooks included", () => {
  const since = new Date(at(90)), until = new Date(at(200));
  const sessions = loadSessions(fixture(), new Date(0));
  for (const s of sessions) [s.main, ...s.agents].forEach((p) => clip(p, since, until));
  const r = measure({ since, until, sessions });
  assert.equal(r.requests, 2);
  assert.ok(!r.signals.some((s) => s.id === "F3"), "the slow Stop hook ran before the window");
});

test("relatedDirs adds the project's worktrees and subfolders, not a sibling project", () => {
  const root = mkdtempSync(join(tmpdir(), "projects-"));
  const dirOf = (name, cwd) => { mkdirSync(join(root, name)); write(join(root, name, "s.jsonl"), [{ type: "user", cwd }]); };
  dirOf("-a-proj", "/a/proj");
  dirOf("-a-proj--claude-worktrees-x", "/a/proj/.claude/worktrees/x");
  dirOf("-a-proj-apps-web", "/a/proj/apps/web");
  dirOf("-a-proj-old", "/a/proj-old");
  assert.deepEqual(relatedDirs(root, "/a/proj").map((d) => d.slice(root.length + 1)).sort(), ["-a-proj", "-a-proj--claude-worktrees-x", "-a-proj-apps-web"]);
});

test("the script runs from a path with a space", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "skill dir ")), "scripts");
  cpSync(SCRIPTS, dir, { recursive: true });
  const out = spawnSync(process.execPath, [join(dir, "measure.mjs"), "--project", "/no/such/project"], { encoding: "utf8" });
  assert.equal(out.stdout.trim(), "No sessions in this window.");
});

test("a run's report is its handback message, else its last text", () => {
  const dir = mkdtempSync(join(tmpdir(), "report-"));
  write(join(dir, "a.jsonl"), [
    prompt(0, "Check the draft"),
    assistant(1, 1, usage(0, 10), [{ type: "text", text: "draft" }]),
    assistant(2, 2, usage(0, 10), [{ type: "tool_use", id: "h", name: "SubagentHandback", input: { message: "VERDICT: PASS" } }]),
  ]);
  write(join(dir, "b.jsonl"), [
    assistant(1, 1, usage(0, 10), [{ type: "text", text: "one" }]),
    assistant(2, 2, usage(0, 10), [{ type: "text", text: "two" }]),
  ]);
  assert.equal(parseFile(join(dir, "a.jsonl")).report, "VERDICT: PASS");
  assert.equal(parseFile(join(dir, "b.jsonl")).report, "two");
});

test("the first prompt is kept raw", () => {
  const dir = mkdtempSync(join(tmpdir(), "first-"));
  write(join(dir, "s.jsonl"), [prompt(0, "<task>Review X</task>\nmore"), prompt(1, "later")]);
  assert.equal(parseFile(join(dir, "s.jsonl")).firstPrompt, "<task>Review X</task>\nmore");
});


// A PreToolUse hook that injects text on every Bash call, shaped like the real entries: hook_success (command,
// stdout JSON) then hook_additional_context (same toolUseID), both after the tool call, before its result.
function hookSession(home, fires) {
  const proj = join(home, ".claude", "projects", "-p");
  mkdirSync(proj, { recursive: true });
  const text = "Cost check (cost-guard hook): you ran many shell reads, use the Explore agent.";
  const lines = [];
  for (let i = 0; i < fires; i++) {
    const id = `toolu_${i}`, m = i * 2;
    lines.push(assistant(m, `c${i}`, usage(0, 10), [bash(id, `grep -rn foo src/${i}`)]));
    lines.push({ type: "attachment", timestamp: at(m), attachment: { type: "hook_success", hookEvent: "PreToolUse", hookName: "PreToolUse:Bash", toolUseID: id, command: "command hook 3", exitCode: 0, stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: text } }) } });
    lines.push({ type: "attachment", timestamp: at(m), attachment: { type: "hook_additional_context", hookEvent: "PreToolUse", hookName: "PreToolUse:Bash", toolUseID: id, content: [text] } });
    lines.push(result(m, id, "ok"));
    lines.push(assistant(m + 1, `n${i}`, usage(0, 10), [{ type: "text", text: `Next step ${i}` }, { type: "tool_use", id: `x${i}`, name: "Read", input: { file_path: `/a/${i}.py` } }]));
    lines.push(result(m + 1, `x${i}`, "ok"));
  }
  // A blocking hook and a plain system message are not injected text.
  lines.push({ type: "attachment", timestamp: at(0), attachment: { type: "hook_blocking_error", hookEvent: "PreToolUse", hookName: "PreToolUse:Bash" } });
  lines.push({ type: "attachment", timestamp: at(0), attachment: { type: "hook_system_message", hookEvent: "Stop", hookName: "Stop", content: "Running checks" } });
  write(join(proj, "s1.jsonl"), lines);
}

test("a hook that injects text many times is flagged F6 and sampled with the step after each fire", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  hookSession(home, 60);
  const sessions = loadSessions(join(home, ".claude", "projects", "-p"), new Date(0));
  const fires = sessions[0].main.hooks.fires;
  assert.equal(fires.length, 60, "blocks and system messages are not fires");
  assert.equal(fires[0].command, "command hook 3");
  assert.equal(fires[0].next.text, "Next step 0", "the step after the tool call's own response");
  assert.equal(fires[0].next.tools[0].name, "Read");
  const r = measure({ since: new Date(at(-60)), until: new Date(at(500)), sessions });
  const f6 = r.signals.find((s) => s.id === "F6");
  assert.ok(f6, "F6");
  assert.match(f6.examples[0], /PreToolUse:Bash.*60 fires, \d+k? tokens, 1 sessions/);
  const run = spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), "--hook", "cost-guard", "--project", "/p", "--days", "36500"], { encoding: "utf8", env: { ...process.env, HOME: home } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /60 fires/);
  assert.match(run.stdout, /injected: Cost check/);
  assert.match(run.stdout, /next tool: Read/);
  assert.equal(run.stdout.match(/^--- /gm).length, 5);
});

test("a hook with few fires is not flagged", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  hookSession(home, 10);
  const sessions = loadSessions(join(home, ".claude", "projects", "-p"), new Date(0));
  const r = measure({ since: new Date(at(-60)), until: new Date(at(500)), sessions });
  assert.ok(!r.signals.some((s) => s.id === "F6"));
});

test("--issues prints the author's messages, rejections with their reason and repeated errors; skips quiet sessions", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const proj = join(home, ".claude", "projects", "-p");
  mkdirSync(proj, { recursive: true });
  const said = "The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\nUse the Edit tool, not sed";
  write(join(proj, "bbbbbbbb-1.jsonl"), [
    prompt(0, "Fix the lesson text"),
    assistant(1, 1, usage(0, 10), [bash("a", "sed -i s/a/b/ x.md"), bash("b", "npm test"), bash("c", "npm test")]),
    result(2, "a", said, true),
    result(2, "b", "Error: missing script: test\n  at x", true),
    result(2, "c", "Error: missing script: test\n  at y", true),
    prompt(3, `No, never rewrite files with sed. ${"long ".repeat(200)}`),
    assistant(4, 2, usage(0, 10), [bash("d", "rm x")]),
    result(5, "d", "Permission to use Bash has been denied.", true, REJECT),
  ]);
  write(join(proj, "cccccccc-1.jsonl"), [prompt(0, "One message only"), assistant(1, 1, usage(0, 10))]);
  const out = join(mkdtempSync(join(tmpdir(), "issues-out-")), "issues.txt");
  const run = spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), "--issues", "--out", out, "--project", "/p", "--days", "36500"], { encoding: "utf8", env: { ...process.env, HOME: home } });
  assert.equal(run.status, 0, run.stderr);
  // Stdout is only the total line, the file and the batches: never the sessions' text.
  const head = run.stdout.trim().split("\n");
  assert.match(head[0], /^Total: 1 sessions, 2 author messages, 2 rejections, 1 repeated errors, ~\d+ tokens$/);
  assert.ok(head[1].startsWith(`File: ${out} (`));
  assert.equal(head[2], "Read: main session (no subagent)");
  assert.match(head[3], /^batch 1: bbbbbbbb\.\.bbbbbbbb, lines 1-7, 2 author messages \(~\d+ tokens\)$/);
  assert.equal(head.length, 4);
  assert.ok(!run.stdout.includes("Fix the lesson text"));
  const lines = readFileSync(out, "utf8").trim().split("\n");
  assert.equal(lines.length, 7);
  assert.equal(lines[lines.findIndex((l) => l.includes("No, never rewrite")) - 1], "  after: Bash npm test (error)", "the agent's last call before the message");
  assert.match(lines[0], /^bbbbbbbb proj: Fix the lesson text/);
  assert.ok(lines.some((l) => /REJECTED Bash: sed -i s\/a\/b\/ x\.md \(reason: Use the Edit tool, not sed\)/.test(l)));
  assert.ok(lines.some((l) => /REJECTED Bash: rm x \(refused by a rule or hook: Permission to use Bash has been denied\.\)/.test(l)));
  assert.ok(lines.includes("error 2×: Error: missing script: test"));
  const long = lines.find((l) => l.includes("No, never rewrite"));
  assert.ok(long.length <= 500 + 14, "a message is cut to 500 chars");
  assert.ok(!lines.join("\n").includes("cccccccc"), "a session with one author message is skipped");
});

test("--issues splits sessions into batches of whole sessions, and a session bigger than a batch into parts", () => {
  const block = (id, n) => ({ id, lines: Array.from({ length: n }, (_, i) => `${i}${"x".repeat(1999)}`), message: Array.from({ length: n }, () => true), messages: n, rejections: 0, errors: 0 });
  // ~500 tokens a line: 40 + 10 lines (~25k) fit one 30k batch; the 100-line session (~50k) is cut into 59 + 41 lines, and the next one starts a new batch.
  const batches = batchesOf([block("aaaaaaaa", 40), block("bbbbbbbb", 10), block("cccccccc", 100), block("dddddddd", 5)]);
  assert.deepEqual(batches.map((b) => [b.first, b.last, b.from, b.to, b.part, b.messages]), [
    ["aaaaaaaa", "bbbbbbbb", 1, 50, undefined, 50],
    ["cccccccc", "cccccccc", 51, 109, "1/2", 59],
    ["cccccccc", "cccccccc", 110, 150, "2/2", 41],
    ["dddddddd", "dddddddd", 151, 155, undefined, 5],
  ]);
});

test("similar messages are found by their words, in any language", () => {
  const m = (ts, text) => ({ ts, text });
  const first = m("2026-12-01T10:00", "Ніколи не переписуй файли через sed, тільки через Edit");
  const again = m("2026-12-02T10:00", "ніколи не переписуй файли через sed — тільки через Edit!");
  const other = m("2026-12-02T11:00", "Зроби обкладинку для курсу про Docker і покажи мені");
  const found = similarMessages([again, other, first]);
  assert.equal(found.get(again), first);
  assert.equal(found.size, 1);
});

test("--sessions this reads the whole session and ignores the period", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const proj = join(home, ".claude", "projects", "-p");
  mkdirSync(proj, { recursive: true });
  // The fixture's dates are in 2026-12-01: far outside a 1-day window.
  write(join(proj, "eeeeeeee-1.jsonl"), [prompt(0, "Start the job"), assistant(1, 1, usage(0, 10)), prompt(2, "Second message"), assistant(3, 2, usage(0, 10))]);
  write(join(proj, "ffffffff-1.jsonl"), [prompt(0, "Another session"), assistant(1, 1, usage(0, 10)), prompt(2, "More"), assistant(3, 2, usage(0, 10))]);
  const env = { ...process.env, HOME: home, CLAUDE_CODE_SESSION_ID: "eeeeeeee-1" };
  const run = (...extra) => spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), "--issues", "--out", join(home, "i.txt"), "--project", "/p", ...extra], { encoding: "utf8", env });
  assert.match(run("--sessions", "this", "--days", "1").stdout, /^Total: 1 sessions, 2 author messages/);
  assert.match(run("--days", "1").stdout, /^No sessions in this window/, "the default period skips old sessions");
});

test("--rework is an alias of --agents", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  mkdirSync(join(home, ".claude", "projects", "-p"), { recursive: true });
  const run = spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), "--rework", "--project", "/p", "--compare", "bad"], { encoding: "utf8", env: { ...process.env, HOME: home } });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /--compare/);
});

test("--agents prints per type and compares periods", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const proj = join(home, ".claude", "projects", "-p");
  const day = (d, min) => new Date(Date.UTC(2026, 10, d, 10, min)).toISOString();
  const sub = join(proj, "s1", "subagents");
  mkdirSync(sub, { recursive: true });
  write(join(proj, "s1.jsonl"), [{ ...assistant(0, 1, usage(0, 10)), timestamp: day(1, 0) }, { ...assistant(0, 2, usage(0, 10)), timestamp: day(2, 0) }]);
  const agent = (name, d, report) => {
    write(join(sub, `${name}.jsonl`), [
      { ...prompt(0, "Check it"), timestamp: day(d, 0) },
      { ...assistant(0, `${name}a`, usage(0, 1000), [{ type: "tool_use", id: `h${name}`, name: "SubagentHandback", input: { message: report } }], "claude-sonnet-5-5"), timestamp: day(d, 1) },
    ]);
    writeFileSync(join(sub, `${name}.meta.json`), JSON.stringify({ agentType: "checker", description: `Check ${name}` }));
  };
  agent("a", 1, "VERDICT: FAIL");
  agent("b", 2, "VERDICT: PASS");
  const run = (...extra) => spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), "--agents", "--project", "/p", "--since", "2026-11-02", "--until", "2026-11-02", ...extra], { encoding: "utf8", env: { ...process.env, HOME: home } });
  const text = run("--compare", "2026-11-01..2026-11-01");
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /checker/);
  assert.match(text.stdout, /→/);
  assert.match(text.stdout, /\(few\)/);
  assert.match(text.stdout, /Compared with 2026-11-01\.\.2026-11-01/);
  const bad = run("--compare", "2026-11-01");
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--compare/);
  assert.equal(run("--task-key", "(").status, 2);
  const json = JSON.parse(run("--json").stdout);
  assert.ok(json.rows.some((r) => r.type === "checker" && r.firstPass === 1));
});

test("--sources prices a block by its tokens and the steps it stays in context, and names plugin skills by folder", () => {
  const dir = mkdtempSync(join(tmpdir(), "sources-"));
  write(join(dir, "s.jsonl"), [
    prompt(0, "Base directory for this skill: /h/.claude/plugins/cache/m/humanizer/4.0.0\nbody"),
    assistant(1, 1, usage(0, 10), [bash("g", "cd x && rtk grep -n a b")]),
    result(2, "g", "x".repeat(4_000)), // 1000 tokens, in context for the 2 steps below
    assistant(3, 2, usage(0, 10)),
    assistant(4, 3, usage(0, 10)),
  ]);
  const text = sourcesLines(loadSessions(dir, new Date(0)), { since: new Date(0), until: new Date(), top: 5 }).join("\n");
  // Opus 5.5: write $5, read $0.2 per million: 1000 × (5 + 2 × 0.2) / 1e6 = $0.0054
  assert.match(text, /Bash: file reads\/search: grep \| \$0\.0 \| 0\.00M \| 1 \| 2/);
  assert.match(text, /skill text: humanizer \|/);
  assert.match(text, /Cost of context by source: \$0/);
});

// A home with one project "/p" of the given sessions, and measure.mjs run against it.
function cli(sessions, env = {}) {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const proj = join(home, ".claude", "projects", "-p");
  mkdirSync(proj, { recursive: true });
  for (const [name, lines] of Object.entries(sessions)) {
    mkdirSync(dirname(join(proj, name)), { recursive: true });
    if (name.endsWith(".jsonl")) write(join(proj, name), lines);
    else writeFileSync(join(proj, name), JSON.stringify(lines));
  }
  const run = (...args) => spawnSync(process.execPath, [join(SCRIPTS, "measure.mjs"), ...args, "--project", "/p"], { encoding: "utf8", env: { ...process.env, HOME: home, ...env } });
  return { home, run };
}

const one = { "aaaaaaaa-1.jsonl": [prompt(0, "Start the job"), assistant(1, 1, usage(0, 10))] };

test("an unknown option is refused and --help prints the usage", () => {
  const { run } = cli(one);
  const typo = run("--dayz", "7");
  assert.equal(typo.status, 2);
  assert.match(typo.stderr, /Unknown option --dayz/);
  assert.equal(run("--days=7").status, 2);
  const help = run("--help");
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--steps <id-prefix>#<n>/);
  assert.equal(run("--steps", "aaaa", "--around", "--sessions", "--days", "36500").status, 0, "an option's value may start with dashes");
});

test("--steps <id>#<n> lists the tool calls of the coverage table's subagent run", () => {
  const big = usage(0, 2_000_000);
  const { run } = cli({
    ...one,
    "aaaaaaaa-1/subagents/agent-small.jsonl": [prompt(2, "Small task"), assistant(3, "s", usage(0, 700_000), [bash("s1", "ls small")])],
    "aaaaaaaa-1/subagents/agent-big.jsonl": [prompt(2, "Do the big task"), assistant(3, "b", big, [bash("b1", "make big-thing")]), result(4, "b1", "no", true)],
  });
  const out = run("--steps", "aaaaaaaa#1", "--days", "36500");
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /^run aaaaaaaa#1: .*1 tool calls/);
  assert.match(out.stdout, /prompt: Do the big task/);
  assert.match(out.stdout, /Bash make big-thing \[error\]/);
  assert.doesNotMatch(out.stdout, /ls small/);
  assert.match(run("--steps", "aaaaaaaa#9", "--days", "36500").stdout, /No run aaaaaaaa#9/);
});

test("a resumed session's start context is its first request, not the first one in the window", () => {
  const { run } = cli({ "aaaaaaaa-1.jsonl": [prompt(0, "Start the job"), assistant(1, 1, usage(0, 30_000)), prompt(3000, "Back again"), assistant(3001, 2, usage(200_000, 500))] });
  const out = run("--since", "2026-12-03", "--until", "2026-12-04");
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(out.stdout, /^A1 /m);
  assert.match(out.stdout, /aaaaaaaa \|.*\| 30k \|/);
});

test("Window prints the local dates that were asked for", () => {
  const { run } = cli(one, { TZ: "Europe/Kyiv" });
  assert.match(run("--since", "2026-12-01", "--until", "2026-12-01").stdout, /^Window 2026-12-01\.\.2026-12-01 /);
});

test("--session current is the session the script runs in", () => {
  const { run } = cli({ ...one, "bbbbbbbb-1.jsonl": [prompt(0, "Other"), assistant(1, 1, usage(0, 10)), assistant(2, 2, usage(0, 10))] }, { CLAUDE_CODE_SESSION_ID: "aaaaaaaa-1" });
  assert.match(run("--session", "current", "--days", "36500", "--total").stdout, /in 1 requests \(1 sessions/);
});

test("--issues: a task from a script or agent is not the author's message, and a hook's refusal keeps its reason", () => {
  const agentTask = { ...prompt(0, "Publish the module on the platform now"), promptSource: "sdk", turnOrigin: "sdk" };
  const hook = "PreToolUse:Bash hook error: [guard.sh]: force push is blocked";
  const { home, run } = cli({
    "aaaaaaaa-1.jsonl": [
      agentTask,
      assistant(1, 1, usage(0, 10), [bash("a", "git push -f")]),
      result(2, "a", hook, true, REJECT),
      { ...prompt(3, "]<hc from=\"t1p helper\">done</hc>") },
      { ...prompt(4, "No, do not push"), origin: { kind: "human" }, promptSource: "typed" },
      // Old versions mark neither: the author's message stays theirs.
      { ...prompt(5, "Old version message"), promptSource: "sdk" },
    ],
  });
  const out = join(home, "issues.txt");
  const stdout = run("--issues", "--out", out, "--days", "36500").stdout;
  assert.match(stdout, /^Total: 1 sessions, 2 author messages, 1 rejections/);
  const text = readFileSync(out, "utf8");
  assert.match(text, /\(refused by a rule or hook: force push is blocked\)/);
  assert.match(text, /not the author: Publish the module/);
  assert.match(text, /not the author: \]<hc from/);
});

test("a task from a script or agent is not counted or labelled as the author's in the table, --prompts and --steps", () => {
  const { run } = cli({
    "aaaaaaaa-1.jsonl": [
      { ...prompt(0, "Publish the module on the platform now"), promptSource: "sdk", turnOrigin: "sdk" },
      assistant(1, 1, usage(0, 10), [bash("a", "git status")]),
      result(2, "a", "ok"),
      { ...prompt(3, "No, do not push"), origin: { kind: "human" }, promptSource: "typed" },
      assistant(4, 2, usage(0, 10), [bash("b", "git log")]),
    ],
  });
  const listed = run("--prompts", "aaaa", "--days", "36500").stdout;
  assert.match(listed, /: 1 author messages/);
  assert.match(listed, /\] not the author: Publish the module/);
  const steps = run("--steps", "aaaa", "--around", "publish the module", "--days", "36500").stdout;
  assert.match(steps, />>> not the author: Publish the module/);
  assert.match(steps, /> author: No, do not push/);
  // The C2 signal (a long session) names the count too.
  const long = cli({
    "aaaaaaaa-1.jsonl": [
      { ...prompt(0, "Publish the module on the platform now"), promptSource: "sdk", turnOrigin: "sdk" },
      ...Array.from({ length: 400 }, (_, i) => assistant(1, i + 1, usage(0, 10))),
    ],
  });
  assert.match(long.run("--days", "36500").stdout, /400 steps, [\d.]+ h, 0 prompts/);
});

test("--fails says how big its file is", () => {
  const { home, run } = cli({
    ...one,
    "aaaaaaaa-1/subagents/agent-r.jsonl": [assistant(2, "r", usage(0, 10), [{ type: "text", text: `VERDICT: FAIL\n${"x".repeat(3_980)}` }])],
    "aaaaaaaa-1/subagents/agent-r.meta.json": { agentType: "checker" },
  });
  assert.match(run("--fails", "checker", "--out", join(home, "f.txt"), "--days", "36500").stdout, /^1 failed reports of checker in .*f\.txt \(~1k tokens\)/);
});

test("--sources sums every rules file read during sessions, past the top rows", () => {
  const dir = mkdtempSync(join(tmpdir(), "rules-"));
  const memory = (i) => ({ type: "attachment", timestamp: at(1), attachment: { type: "nested_memory", displayPath: `.claude/rules/r${i}.md`, content: "x".repeat(400 * (i + 1)) } });
  write(join(dir, "s.jsonl"), [prompt(0, "Go"), assistant(1, 1, usage(0, 10)), memory(0), memory(1), memory(2), memory(0), assistant(2, 2, usage(0, 10))]);
  const text = sourcesLines(loadSessions(dir, new Date(0)), { since: new Date(0), until: new Date(), top: 1 }).join("\n");
  const table = text.slice(text.indexOf("Rules and CLAUDE.md files"));
  assert.match(table, /\.claude\/rules\/r0\.md \| \$\d+\.\d \| [\d.]+M \| 2 \|/);
  assert.match(table, /r1\.md[\s\S]*|r2\.md/);
  assert.equal(table.match(/\.claude\/rules\/r\d\.md/g).length, 3);
});

test("--steps lists the tool calls around one author message, with the author's messages and errors", () => {
  const [s] = loadSessions(fixture(), new Date(0));
  const lines = stepsLines(s, "lesson text");
  assert.match(lines[0], /^aaaaaaaa: 2 tool calls around "Fix the lesson text"/);
  assert.match(lines[1], /\[10:00\] >>> author: Fix the lesson text/);
  assert.match(lines[2], /\[10:01\] Bash rtk grep -n foo src\/a.py$/);
  assert.match(lines[3], /\[10:03\] Bash python3 - <<'EOF' print\(1\) EOF \[denied\]/);
  assert.match(stepsLines(s, "nothing like this")[0], /No author message containing/);
});
