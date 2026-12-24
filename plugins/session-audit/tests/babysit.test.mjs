import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { issueBlocks } from "../scripts/issues.mjs";
import { parseFile } from "../scripts/parse.mjs";

const at = (min) => new Date(Date.UTC(2026, 11, 1, 10, 0) + min * 60_000).toISOString();
const prompt = (min, text) => ({ type: "user", timestamp: at(min), message: { role: "user", content: text } });
const says = (min, id, content) => ({ type: "assistant", timestamp: at(min), requestId: `r${id}`, message: { id: `m${id}`, model: "claude-sonnet-5-6", usage: { input_tokens: 1, output_tokens: 1 }, content } });
const text = (t) => [{ type: "text", text: t }];

function session(name, lines) {
  const file = join(mkdtempSync(join(tmpdir(), "babysit-")), `${name}.jsonl`);
  writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n"));
  return { id: name, project: "-p", main: parseFile(file), agents: [] };
}

const ask = { type: "tool_use", id: "q1", name: "AskUserQuestion", input: { questions: [{ question: "Commit now?", options: [{ label: "Yes" }, { label: "No" }] }, { question: "Which one?", options: [{ label: "A" }, { label: "B" }] }] } };
const answered = { type: "user", timestamp: at(2), toolUseResult: { answers: { "Commit now?": "Yes", "Which one?": "B" } }, message: { content: [{ type: "tool_result", tool_use_id: "q1", content: "answered" }] } };

test("a short message carries what the agent said before it, a long one does not", () => {
  const s = session("aaaaaaaa", [prompt(0, "Do it"), says(1, 1, text(`${"x".repeat(500)} Shall I go on?`)), prompt(2, "go on"), says(3, 2, text("Done.")), prompt(4, `Now ${"change this ".repeat(30)}`)]);
  const lines = issueBlocks([s])[0].lines;
  const said = lines.filter((l) => l.startsWith("  said: "));
  assert.equal(said.length, 1);
  assert.ok(said[0].endsWith("Shall I go on?") && said[0].length < 320);
  assert.equal(lines[lines.indexOf(said[0]) + 1].endsWith("go on"), true);
});

test("what the agent said before an earlier message is not shown again", () => {
  const s = session("ffffffff", [prompt(0, "Do it"), says(1, 1, text("Shall I publish?")), prompt(2, "no"), says(3, 2, [{ type: "tool_use", id: "b1", name: "Bash", input: { command: "ls" } }]), prompt(4, "continue")]);
  assert.equal(issueBlocks([s])[0].lines.filter((l) => l.startsWith("  said: ")).length, 1);
});

test("dialog answers are listed, marking the first option picked, and keep a one-message session", () => {
  const s = session("bbbbbbbb", [prompt(0, "Release it"), says(1, 1, [ask]), answered]);
  const lines = issueBlocks([s])[0].lines;
  assert.ok(lines.some((l) => l.endsWith("ASKED: Commit now? -> Yes (first option)")));
  assert.ok(lines.some((l) => l.endsWith("ASKED: Which one? -> B")));
});

test("a one-message session is listed only when another session repeats its message", () => {
  const request = "Please sync the knowledge base before you start";
  const blocks = issueBlocks([session("cccccccc", [prompt(0, request)]), session("dddddddd", [prompt(9, request)]), session("eeeeeeee", [prompt(5, "Something entirely different to do here now")])]);
  assert.deepEqual(blocks.map((b) => b.id), ["cccccccc", "dddddddd"]);
});
