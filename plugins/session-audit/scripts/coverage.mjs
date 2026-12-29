#!/usr/bin/env node
// The coverage table of an audit: one row per thing the scripts flagged, so nothing leaves the report unnoticed.
// Usage: node measure.mjs --coverage <file> [--part cost|issues]   writes the empty table (all rows without --part)
//        node coverage.mjs <file> <report.md>                      fails while a row is missing or unjudged in the report
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { issueBlocks } from "./issues.mjs";

// A subagent type or run this expensive, or a reviewer this weak, needs its own verdict.
export const LIMITS = { typeShare: 0.05, runCost: 5, firstPass: 0.6, firstPassTasks: 5, reworkShare: 0.15, why: 20 };

const HEAD = "| Key | Fact | Verdict | Why |\n|:--|:--|:--|:--|";
const cell = (s) => String(s).replace(/\s+/g, " ").replaceAll("|", "/").trim();
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const usd = (n) => `$${n >= 10 ? Math.round(n) : n.toFixed(2)}`;
const pct = (v) => `${Math.round(100 * v)}%`;
const costOf = (run) => run.requests.reduce((s, r) => s + r.cost, 0);

/** The subagent runs that get their own row, costliest first, keyed "<session>#<n>" (measure.mjs --steps takes it). */
export function costlyRuns(sessions) {
  const runs = sessions.flatMap((s) => s.agents.map((run) => ({ session: s.id.slice(0, 8), run, cost: costOf(run) })));
  const seen = new Map();
  return runs.filter((x) => x.cost >= LIMITS.runCost).sort((a, b) => b.cost - a.cost).map((x) => {
    const n = (seen.get(x.session) ?? 0) + 1;
    seen.set(x.session, n);
    return { ...x, key: `${x.session}#${n}` };
  });
}

/** Rows of the cost part (signals, costly subagent types and runs) and the issues part (weak reviewers, messages). */
export function coverageRows({ measured, agentRows, sessions, part }) {
  const rows = [];
  if (part !== "issues") {
    const byId = new Map();
    for (const g of measured.signals) byId.set(g.id, [...(byId.get(g.id) ?? []), `${g.title}: ${g.count}`]);
    for (const [id, facts] of byId) rows.push({ key: `signal ${id}`, fact: facts.join("; ") });
    for (const t of agentRows) {
      if (t.type !== "(main sessions)" && t.total >= LIMITS.typeShare * measured.cost.total) rows.push({ key: `type ${t.type}`, fact: `${t.runs} runs, ${usd(t.total)}` });
    }
    for (const { key, run, cost } of costlyRuns(sessions)) rows.push({ key: `run ${key}`, fact: `${run.type} "${cut(run.description ?? "", 60)}", ${run.requests.length} steps, ${usd(cost)}` });
  }
  if (part !== "cost") {
    for (const t of agentRows) {
      const weak = t.firstPass !== null && t.tasks >= LIMITS.firstPassTasks && t.firstPass < LIMITS.firstPass;
      if (!weak && !(t.reworkShare >= LIMITS.reworkShare)) continue;
      const first = t.firstPass === null ? "no verdicts" : `first pass ${pct(t.firstPass)} of ${t.tasks} tasks`;
      rows.push({ key: `rework ${t.type}`, fact: `${first}, rework ${pct(t.reworkShare)}, ${usd(t.total)}` });
    }
    const messages = issueBlocks(sessions).reduce((n, b) => n + b.messages, 0);
    rows.push({ key: "messages", fact: `${messages} author messages` });
  }
  return rows.map((r) => ({ key: cell(r.key), fact: cell(r.fact) }));
}

export const skeleton = (rows) => `${HEAD}\n${rows.map((r) => `| ${r.key} | ${r.fact} |  |  |`).join("\n")}\n`;

const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const tableRows = (text) => text.split("\n").filter((l) => l.trim().startsWith("|") && !/^[\s|:-]+$/.test(l)).map(cellsOf);

/** What is still wrong with the coverage of a report: missing rows, no verdict, no reason, a finding that is not there. */
export function checkCoverage(table, report) {
  const problems = [], counts = { finding: 0, "no problem": 0, covered: 0, unclear: 0 };
  const reported = tableRows(report);
  const items = new Set(reported.map((c) => c[0].match(/^#?(\d+)$/)?.[1]).filter(Boolean));
  const byKey = new Map(reported.map((c) => [c[0], c]));
  for (const [key, fact] of tableRows(table).slice(1)) {
    const row = byKey.get(key);
    if (!row) { problems.push(`${key}: no row in the report (${fact})`); continue; }
    const verdict = (row[2] ?? "").toLowerCase(), why = row[3] ?? "";
    if (key === "messages") {
      const total = Number(fact.match(/\d+/)[0]);
      const marks = why.match(/(\d+) corrections?, (\d+) tasks?, (\d+) ok/i)?.slice(1).map(Number);
      if (!marks) problems.push(`messages: Why must say "<N> corrections, <N> tasks, <N> ok"`);
      else if (marks.reduce((a, b) => a + b) !== total) problems.push(`messages: ${marks.join(" + ")} is not ${total}`);
      continue;
    }
    const found = verdict.match(/^findings? (#?\d+(?:, ?#?\d+)*)$/)?.[1].match(/\d+/g);
    const kind = found ? "finding" : verdict;
    if (!(kind in counts)) { problems.push(`${key}: verdict "${row[2] ?? ""}" is not "finding <N>", "no problem", "covered" or "unclear"`); continue; }
    counts[kind]++;
    if (found) problems.push(...found.filter((n) => !items.has(n)).map((n) => `${key}: finding ${n} is not in the report`));
    else if (why.length < LIMITS.why) problems.push(`${key}: "${kind}" without a reason`);
  }
  return { problems, counts };
}

function main() {
  const [table, report] = process.argv.slice(2);
  if (!table || !report) { console.error("Usage: node coverage.mjs <coverage file> <report.md>"); process.exit(2); }
  const { problems, counts } = checkCoverage(readFileSync(table, "utf8"), readFileSync(report, "utf8"));
  console.log(Object.entries(counts).map(([k, n]) => `${k}: ${n}`).join(", "));
  if (!problems.length) return console.log("Coverage: complete");
  console.log(`Coverage: ${problems.length} problems\n${problems.join("\n")}`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
