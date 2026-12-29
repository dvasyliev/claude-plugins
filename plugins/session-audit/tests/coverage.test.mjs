import assert from "node:assert/strict";
import { test } from "node:test";
import { failLines } from "../scripts/agents.mjs";
import { checkCoverage, coverageRows, skeleton } from "../scripts/coverage.mjs";

const measured = { cost: { total: 100 }, signals: [{ id: "A3", title: "servers (cli)", count: 1 }, { id: "A3", title: "servers (sdk)", count: 2 }, { id: "D1", title: "general | purpose", count: 1 }] };
const agentRows = [
  { type: "reviewer", runs: 9, total: 20, reworkShare: 0, firstPass: 0.4, tasks: 8 },
  { type: "rare", runs: 2, total: 1, reworkShare: 0, firstPass: 0, tasks: 2 },
  { type: "(main sessions)", runs: 1, total: 50, reworkShare: null, firstPass: null, tasks: 0 },
];
const agent = (cost) => ({ type: "general-purpose", description: "Big job", requests: [{ cost }] });
const sessions = [{ id: "abcdef1234", project: "-p", main: { calls: [], prompts: ["add a page", "fix the title", "ok"].map((text, n) => ({ ts: `2026-12-01T10:0${n}:00Z`, text })) }, agents: [agent(18), agent(9), agent(1)] }];
const rows = (part) => coverageRows({ measured, agentRows, sessions, part });

test("one row per signal, costly type, costly run, weak reviewer and the messages", () => {
  assert.deepEqual(rows().map((r) => r.key), ["signal A3", "signal D1", "type reviewer", "run abcdef12#1", "run abcdef12#2", "rework reviewer", "messages"]);
  assert.deepEqual(rows("issues").map((r) => r.key), ["rework reviewer", "messages"]);
  assert.equal(rows("cost").some((r) => r.key === "messages"), false);
});

const REASON = "the project keeps it on purpose";
const report = (over = {}) => {
  const verdicts = { "signal A3": `no problem | ${REASON}`, "signal D1": "finding 1 | ", "type reviewer": `covered | ${REASON}`, "run abcdef12#1": "finding 1, 2 | ", "run abcdef12#2": `unclear | ${REASON}`, "rework reviewer": "Finding 2 | ", messages: " | 1 correction, 1 task, 1 ok", ...over };
  return `| # | Problem |\n|--:|:--|\n| 1 | a |\n| 2 | b |\n\n| Key | Fact | Verdict | Why |\n|:--|:--|:--|:--|\n${Object.entries(verdicts).filter(([, v]) => v).map(([k, v]) => `| ${k} | fact | ${v} |`).join("\n")}\n`;
};
const problems = (over) => checkCoverage(skeleton(rows()), report(over)).problems;

test("a full report passes and is counted", () => {
  assert.deepEqual(checkCoverage(skeleton(rows()), report()), { problems: [], counts: { finding: 3, "no problem": 1, covered: 1, unclear: 1 } });
});

test("an untouched table fails on every row", () => {
  assert.equal(checkCoverage(skeleton(rows()), skeleton(rows())).problems.length, rows().length);
});

test("names what is missing or empty", () => {
  assert.match(problems({ "signal D1": null })[0], /^signal D1: no row/);
  assert.match(problems({ "signal A3": "no problem | ok" })[0], /without a reason/);
  assert.match(problems({ "signal D1": "finding 7 | " })[0], /finding 7 is not in the report/);
  assert.match(problems({ "signal D1": `skipped | ${REASON}` })[0], /verdict "skipped"/);
  assert.match(problems({ messages: " | 1 correction, 1 task, 0 ok" })[0], /is not 3/);
});

test("FAIL reports of one type, without the passes", () => {
  const run = (type, report) => ({ type, description: `Review ${type}`, report, requests: [{ ts: "2026-12-01T10:00:00Z", cost: 1 }] });
  const lines = failLines([{ id: "abcdef1234", agents: [run("reviewer", "VERDICT: FAIL\nthe reason"), run("reviewer", "VERDICT: PASS\nfine"), run("other", "VERDICT: FAIL\nno")] }], "reviewer").join("\n");
  assert.match(lines, /abcdef12 "Review reviewer"[\s\S]*the reason/);
  assert.doesNotMatch(lines, /fine|other/);
});
