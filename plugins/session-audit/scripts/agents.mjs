// Per subagent type: what a run costs and takes, what its rework costs and how often its work passes review the
// first time. Pure functions over sessions from parse.mjs's loadSessions; measure.mjs --agents prints them.

const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

const LEAD = /^(?:re-|second\s+|fix\s+|retry\s+)/;
const TRAIL = /(?:\s+again|\s+\(\d+\))$/;

/** A description with round words dropped, so "Re-review X again" and "Review X" are one task. */
export function normalizeDescription(s = "") {
  let t = s.toLowerCase().replace(/\s+/g, " ").trim();
  for (let prev; prev !== t;) { prev = t; t = t.replace(LEAD, "").replace(TRAIL, "").trim(); }
  return t;
}

/** The task a run works on: the --task-key regex on its description or prompt, else its description, else its prompt. */
export function taskKeyOf(run, re) {
  if (re) {
    const m = (run.description ?? "").match(re) ?? (run.firstPrompt ?? "").split("\n").slice(0, 20).join("\n").match(re);
    if (m?.[1]) return { key: m[1], by: "regex" };
  }
  const d = normalizeDescription(run.description);
  if (d) return { key: d, by: "description" };
  return { key: (run.firstPrompt ?? "").split("\n")[0].trim(), by: "prompt" };
}

const strip = (line) => line.replace(/[*_`]/g, "").trim().replace(/^[\s#>-]+/, "").trim();
// An item key longer than this, or with a sentence break in it, is prose that happens to end in "pass".
const MAX_KEY = 80;
// A type shows first pass only when at least this share of its runs gave verdicts (a writer quoting "check: PASS" is not a reviewer).
const VERDICT_RUNS = 0.5;
const RUN_VERDICT = /^verdict\s*[:—–-]\s*(pass|fail)\b/i;
const ITEM_VERDICT = /^(.+?):\s*(pass|fail)$/i;

/** Verdict lines of a run's report: one run verdict ("VERDICT: PASS"), else per-item lines ("<item>: FAIL"). */
export function verdictsOf(report = "") {
  const lines = report.split("\n").map(strip);
  for (const l of lines) {
    const m = l.match(RUN_VERDICT);
    if (m) return { kind: "run", items: [{ key: null, pass: m[1].toLowerCase() === "pass" }] };
  }
  const items = lines.map((l) => l.match(ITEM_VERDICT)).filter((m) => m && m[1].length <= MAX_KEY && !/[.!?]\s/.test(m[1])).map((m) => ({ key: m[1].trim(), pass: m[2].toLowerCase() === "pass" }));
  return items.length ? { kind: "items", items } : { kind: null, items: [] };
}

const startOf = (run) => new Date(run.requests[0].ts);
const costOf = (run) => sum(run.requests, (r) => r.cost);
const minutesOf = (run) => (new Date(run.requests.at(-1).ts) - startOf(run)) / 60_000;

function baseRow(type, runs) {
  const calls = sum(runs, (r) => r.calls.length), errors = sum(runs, (r) => r.calls.filter((c) => c.error).length);
  return {
    type, runs: runs.length, perRun: median(runs.map(costOf)), minutes: median(runs.map(minutesOf)), total: sum(runs, costOf),
    rework: null, reworkShare: null, tasks: 0, firstPass: null, rounds: null, toolErrors: calls ? errors / calls : 0, calls, errors,
  };
}

/** The reports in which a reviewer type failed something: one header per run, then the report, cut to `max` chars. */
export function failLines(sessions, type, max = 4000) {
  return sessions.flatMap((s) => s.agents.filter((a) => a.type === type && a.requests.length && verdictsOf(a.report).items.some((i) => !i.pass))
    .flatMap((a) => [`--- ${s.id.slice(0, 8)} "${a.description ?? ""}"`, (a.report ?? "").trim().slice(0, max)]));
}

/** Rows per subagent type plus one for the main sessions, the top rework tasks and how task keys were found. */
export function agentMetrics(sessions, { since, until, taskKey = null }) {
  const keys = { regex: 0, description: 0, prompt: 0 };
  const byType = new Map();
  const inPeriod = (run) => run.requests.length && startOf(run) >= since && startOf(run) <= until;
  for (const s of sessions) for (const run of s.agents.filter(inPeriod)) {
    const k = taskKeyOf(run, taskKey);
    keys[k.by]++;
    if (!byType.has(run.type)) byType.set(run.type, []);
    byType.get(run.type).push({ ...run, session: s.id, key: k.key });
  }
  const rows = [], rework = [];
  for (const [type, runs] of byType) {
    const row = baseRow(type, runs);
    const tasks = new Map(), verdicts = new Map();
    let verdictRuns = 0;
    for (const run of [...runs].sort((a, b) => startOf(a) - startOf(b))) {
      const id = `${run.session}|${run.key}`;
      if (!tasks.has(id)) tasks.set(id, []);
      tasks.get(id).push(run);
      const v = verdictsOf(run.report);
      if (v.kind) verdictRuns++;
      for (const item of v.items) {
        const itemKey = item.key === null ? run.key : (taskKey && item.key.match(taskKey)?.[1]) || item.key;
        const vid = `${run.session}|${item.key === null ? "run" : "item"}|${itemKey}`;
        if (!verdicts.has(vid)) verdicts.set(vid, []);
        verdicts.get(vid).push(item.pass);
      }
    }
    row.rework = 0;
    for (const [id, list] of tasks) {
      if (list.length < 2) continue;
      const cost = sum(list.slice(1), costOf);
      row.rework += cost;
      rework.push({ type, key: id.slice(id.indexOf("|") + 1), runs: list.length, cost: sum(list, costOf) });
    }
    row.reworkShare = row.total ? row.rework / row.total : 0;
    if (verdicts.size && verdictRuns >= VERDICT_RUNS * runs.length) {
      row.tasks = verdicts.size;
      row.firstPass = [...verdicts.values()].filter((v) => v[0]).length / verdicts.size;
      row.rounds = sum([...verdicts.values()], (v) => v.length) / verdicts.size;
    }
    rows.push(row);
  }
  const inside = (x) => new Date(x.ts) >= since && new Date(x.ts) <= until;
  const mains = sessions.map((s) => ({ requests: s.main.requests.filter(inside), calls: s.main.calls.filter(inside) })).filter((m) => m.requests.length);
  if (mains.length) {
    const m = baseRow("(main sessions)", mains);
    m.runs = mains.length;
    rows.push(m);
  }
  rows.sort((a, b) => b.total - a.total);
  rework.sort((a, b) => b.cost - a.cost);
  return { rows, rework: rework.slice(0, 5), keys };
}
