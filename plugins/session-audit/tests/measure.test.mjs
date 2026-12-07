import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { measure } from "../skills/review/scripts/measure.mjs";
import { bashHead, isAuthorPrompt, loadSessions, parseFile, priceOf } from "../skills/review/scripts/parse.mjs";

const at = (min) => new Date(Date.UTC(2026, 11, 1, 10, 0) + min * 60_000).toISOString();
const usage = (read, write, output = 100) => ({ input_tokens: 2, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: output, cache_creation: { ephemeral_1h_input_tokens: write, ephemeral_5m_input_tokens: 0 } });
const assistant = (min, id, u, content = [], model = "claude-opus-5-5") => ({ type: "assistant", timestamp: at(min), requestId: `r${id}`, entrypoint: "claude-vscode", cwd: "/tmp/proj", message: { id: `m${id}`, model, usage: u, content } });
const prompt = (min, text) => ({ type: "user", timestamp: at(min), message: { role: "user", content: text } });
const result = (min, id, text, isError = false) => ({ type: "user", timestamp: at(min), message: { content: [{ type: "tool_result", tool_use_id: id, content: text, is_error: isError }] } });
const bash = (id, command) => ({ type: "tool_use", id, name: "Bash", input: { command } });

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "sessions-"));
  const lines = [
    prompt(0, "<ide_opened_file>x</ide_opened_file>"),
    prompt(0, "Fix the lesson text"),
    assistant(1, 1, usage(0, 70_000), [bash("t1", "rtk grep -n foo src/a.py")]),
    assistant(1, 1, usage(0, 70_000), [{ type: "text", text: "same response, streamed twice" }]),
    result(2, "t1", "x".repeat(25_000)),
    assistant(3, 2, usage(70_000, 500), [bash("t2", "python3 - <<'EOF'\nprint(1)\nEOF")]),
    result(4, "t2", "Permission to use Bash has been denied.", true),
    { type: "system", subtype: "compact_boundary", timestamp: at(5), compactMetadata: { trigger: "auto", preTokens: 170_000, postTokens: 30_000, durationMs: 40_000 } },
    assistant(6, 3, usage(0, 40_000)),
    // 90 minutes later: the cache has expired and the whole context is written again.
    assistant(96, 4, usage(0, 45_000)),
    assistant(97, 5, usage(45_000, 200), [], "claude-sonnet-5-5"),
  ];
  writeFileSync(join(dir, "aaaaaaaa-1.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n"));
  mkdirSync(join(dir, "aaaaaaaa-1", "subagents"), { recursive: true });
  writeFileSync(join(dir, "aaaaaaaa-1", "subagents", "agent-x.jsonl"), JSON.stringify(assistant(2, 9, usage(0, 56_000), [], "claude-sonnet-5-5")));
  writeFileSync(join(dir, "aaaaaaaa-1", "subagents", "agent-x.meta.json"), JSON.stringify({ agentType: "general-purpose", description: "Check one file", model: "sonnet" }));
  return dir;
}

test("one response streamed in several records is counted once", () => {
  const out = parseFile(join(fixture(), "aaaaaaaa-1.jsonl"));
  assert.equal(out.requests.length, 5);
  assert.equal(out.prompts.length, 1);
  assert.equal(out.compactions.length, 1);
  assert.equal(out.calls[0].resultChars, 25_000);
  assert.ok(out.calls[1].denied);
});

test("bashHead looks through rtk, cd and env prefixes", () => {
  assert.deepEqual(bashHead("cd /x && rtk grep -n a b"), ["grep", "-n", "a"]);
  assert.deepEqual(bashHead("FOO=1 uv run pytest tests"), ["uv", "run", "pytest"]);
});

test("isAuthorPrompt skips wrappers and tool results", () => {
  assert.equal(isAuthorPrompt(prompt(0, "<system-reminder>x</system-reminder>")), false);
  assert.equal(isAuthorPrompt(result(0, "t", "x")), false);
  assert.equal(isAuthorPrompt(prompt(0, "go")), true);
});

test("priceOf picks the model family, newest first", () => {
  assert.equal(priceOf("claude-opus-5-5")[0], 4);
  assert.equal(priceOf("claude-sonnet-5-5-20261101")[1], 10);
});

test("measure finds the pause, the switch, the tiny agent and the inline script", () => {
  const dir = fixture();
  const since = new Date(at(-60)), until = new Date(at(200));
  const r = measure({ since, until, sessions: loadSessions(dir, new Date(0)) });
  const ids = r.signals.map((s) => s.id);
  assert.equal(r.sessions, 1);
  assert.equal(r.agents, 1);
  assert.equal(r.shares.cacheChurn.pauses[0], 1, "the write after 90 idle minutes");
  assert.equal(r.shares.cacheChurn.switches[0], 0, "a small write after a switch is not a rebuild");
  for (const id of ["B3", "B4", "B5", "D1", "D3"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("B1"), "one compaction is below the threshold");
});

test("the window drops work done before it", () => {
  const dir = fixture();
  const r = measure({ since: new Date(at(90)), until: new Date(at(200)), sessions: loadSessions(dir, new Date(0)).map((s) => {
    for (const p of [s.main, ...s.agents]) p.requests = p.requests.filter((x) => new Date(x.ts) >= new Date(at(90)));
    return s;
  }) });
  assert.equal(r.requests, 2);
});
