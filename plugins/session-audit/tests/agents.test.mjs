import assert from "node:assert/strict";
import { test } from "node:test";
import { agentMetrics, normalizeDescription, taskKeyOf, verdictsOf } from "../skills/review/scripts/agents.mjs";

const at = (min) => new Date(Date.UTC(2026, 11, 1, 10, 0) + min * 60_000).toISOString();
const run = (type, description, min, cost, report = "", extra = {}) => ({
  type, description, firstPrompt: "", report, parent: null,
  requests: [{ ts: at(min), cost }, { ts: at(min + 2), cost: 0 }], calls: [{ error: false }], ...extra,
});
const session = (agents, id = "s1") => ({ id, main: { requests: [{ ts: at(0), cost: 0.5 }], calls: [{ ts: at(0), error: true }] }, agents });
const PERIOD = { since: new Date(at(-10)), until: new Date(at(500)), taskKey: null };
const row = (r, type) => r.rows.find((x) => x.type === type);

test("normalizes round words", () => {
  assert.equal(normalizeDescription("Re-review Item 4 again"), "review item 4");
  assert.equal(normalizeDescription("Second  review item 4"), "review item 4");
});

test("task key from a regex on the prompt, else the prompt's first line", () => {
  const re = /Ticket: (\S+)/;
  assert.deepEqual(taskKeyOf({ description: "Review", firstPrompt: "Do it\nTicket: T-17\nmore" }, re), { key: "T-17", by: "regex" });
  assert.deepEqual(taskKeyOf({ description: "", firstPrompt: "Check the thing\nmore" }, re), { key: "Check the thing", by: "prompt" });
  assert.deepEqual(taskKeyOf({ description: "Re-check A", firstPrompt: "" }, null), { key: "check a", by: "description" });
});

test("a run verdict wins over item lines", () => {
  assert.deepEqual(verdictsOf("**VERDICT: FAIL**\n1: PASS\n2: FAIL"), { kind: "run", items: [{ key: null, pass: false }] });
  assert.deepEqual(verdictsOf("Verdict — pass\n"), { kind: "run", items: [{ key: null, pass: true }] });
});

test("per-item verdicts; prose is not one", () => {
  assert.deepEqual(verdictsOf("- abc Intro: PASS\nxyz Setup: fail\nAll tests now pass"), {
    kind: "items", items: [{ key: "abc Intro", pass: true }, { key: "xyz Setup", pass: false }],
  });
  assert.deepEqual(verdictsOf("Done, all good."), { kind: null, items: [] });
});

test("rework and first pass per type", () => {
  const r = agentMetrics([session([
    run("checker", "Review item 4", 0, 1, "VERDICT: FAIL"),
    run("checker", "Re-review item 4", 30, 2, "VERDICT: PASS"),
    run("checker", "Review item 5", 60, 1, "VERDICT: PASS"),
    run("writer", "Write item 4", 10, 3, "done"),
  ])], PERIOD);
  const c = row(r, "checker");
  assert.equal(c.runs, 3);
  assert.equal(c.total, 4);
  assert.equal(c.rework, 2);
  assert.equal(c.reworkShare, 0.5);
  assert.equal(c.tasks, 2);
  assert.equal(c.firstPass, 0.5);
  assert.equal(c.rounds, 1.5);
  assert.equal(c.minutes, 2);
  const w = row(r, "writer");
  assert.equal(w.firstPass, null);
  assert.equal(w.rework, 0);
  assert.deepEqual(r.rework[0], { type: "checker", key: "review item 4", runs: 2, cost: 3 });
  assert.equal(row(r, "(main sessions)").toolErrors, 1);
});

test("item verdicts are tasks of their own across runs", () => {
  const r = agentMetrics([session([
    run("checker", "Review part 1", 0, 1, "a Intro: FAIL\nb Setup: PASS"),
    run("checker", "Review part 1 again", 30, 1, "a Intro: PASS"),
  ])], PERIOD);
  const c = row(r, "checker");
  assert.equal(c.tasks, 2);
  assert.equal(c.firstPass, 0.5);
  assert.equal(c.rounds, 1.5);
});

test("a run outside the period or without requests is skipped", () => {
  const r = agentMetrics([session([
    run("checker", "A", 1000, 5),
    run("checker", "B", 0, 1, "", { requests: [] }),
    run("checker", "C", 0, 1),
  ])], PERIOD);
  assert.equal(row(r, "checker").runs, 1);
});

test("nested runs count only in their own row", () => {
  const r = agentMetrics([session([
    run("lead", "Lead", 0, 2),
    run("checker", "Check", 1, 1, "", { parent: "lead-id" }),
  ])], PERIOD);
  assert.equal(row(r, "lead").total, 2);
  assert.equal(row(r, "checker").total, 1);
  assert.equal(r.rows.reduce((s, x) => s + x.total, 0), 3.5);
});

test("same description in different sessions is not rework", () => {
  const r = agentMetrics([session([run("checker", "A", 0, 1)], "s1"), session([run("checker", "A", 0, 1)], "s2")], PERIOD);
  assert.equal(row(r, "checker").rework, 0);
});

test("bold anywhere on the line still reads as a verdict", () => {
  assert.deepEqual(verdictsOf("**VERDICT:** PASS").items, [{ key: null, pass: true }]);
  assert.deepEqual(verdictsOf("VERDICT: **FAIL**").items, [{ key: null, pass: false }]);
  assert.deepEqual(verdictsOf("Result: **PASS**").items, [{ key: "Result", pass: true }]);
});

test("item keys that read as prose are not verdicts", () => {
  assert.equal(verdictsOf("I changed the lines. Then the check: PASS").kind, null);
  assert.equal(verdictsOf(`${"x".repeat(90)}: PASS`).kind, null);
});

test("a type gets first pass only when most of its runs give verdicts", () => {
  const r = agentMetrics([session([
    run("writer", "Write 1", 0, 1, "npm run check: pass"),
    run("writer", "Write 2", 10, 1, "done"),
    run("writer", "Write 3", 20, 1, "done"),
  ])], PERIOD);
  assert.equal(row(r, "writer").firstPass, null);
  assert.equal(row(r, "writer").rounds, null);
});
