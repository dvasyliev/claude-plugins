// Other authors' skills, listed in the catalog as `skills` entries: { repo, skill, when? }.
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { readJson, writeJson } from "./io.mjs";

// `project`: into .claude/skills/ of the project; `user`: once per machine, into ~/.claude/skills/.
export const skillCommand = ({ repo, skill }, scope) =>
  `npx -y skills@1.8.1 add ${repo} --skill ${skill} -a claude-code --copy -y${scope === "user" ? " -g" : ""}`;

export const skillDir = (skill, scope, home) => (scope === "user" ? join(home, ".claude/skills", skill) : `.claude/skills/${skill}`);

// The entries whose `when` matches, without the skipped names, one per skill.
export function chosenSkills(entries, matches, skip) {
  const seen = new Set(skip);
  return entries.filter((e) => (!e.when || matches(e.when)) && !seen.has(e.skill) && seen.add(e.skill));
}

// `user` scope, before the installs: a skill missing from ~/.claude/skills becomes the harness's (listed in
// ~/.claude/codebase-harness/skills.json) and is turned off for every project, unless the user already set its key.
// A skill the user installed is left as it is, and noted only on the run that chose it (`known`: the skills the last run chose). The user's files are written only when something changes.
export function userScope({ skills, known = [], home, notes }) {
  const ownedPath = join(home, ".claude/codebase-harness/skills.json");
  const settingsPath = join(home, ".claude/settings.json");
  const before = readJson(ownedPath, { owned: [] }).owned;
  const owned = new Set(before);
  const settings = readJson(settingsPath, {});
  let changed = false;
  for (const skill of skills) {
    if (existsSync(join(home, ".claude/skills", skill))) {
      if (!owned.has(skill) && !known.includes(skill)) notes.push(`${skill}: you installed it in ~/.claude/skills; the harness uses your copy`);
      continue;
    }
    owned.add(skill);
    settings.skillOverrides ??= {};
    if (!(skill in settings.skillOverrides)) {
      settings.skillOverrides[skill] = "off";
      changed = true;
    }
  }
  mkdirSync(dirname(ownedPath), { recursive: true });
  if (changed) writeJson(settingsPath, settings);
  if (owned.size !== before.length) writeJson(ownedPath, { owned: [...owned].sort() });
}

// The skills the harness owns on this machine.
export const ownedSkills = (home) => readJson(join(home, ".claude/codebase-harness/skills.json"), { owned: [] }).owned;

// skills.sh shows each skill's audits by several security providers (Snyk, Socket, ...); no token needed.
const AUDIT_URL = "https://skills.sh/api/v1/skills/audit";

// The audits that fail a skill: a `fail` status, or a high or critical risk.
export const failedAudits = (audits = []) => audits.filter((a) => a.status === "fail" || ["HIGH", "CRITICAL"].includes(a.riskLevel));

// A skill's audits, or null when skills.sh has none for it.
async function fetchAudits(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).audits ?? [];
}

const describe = (a) => `${a.provider}: ${a.status}${a.riskLevel ? `, ${a.riskLevel}` : ""}`;

// What skills.sh says of one skill: `failed` (with the audits that fail it), `accepted` (every failing audit is one the
// catalog entry's `accepted` list names, at that provider and risk level, with why), `passed`, `unaudited`, or `unknown` (the lookup failed).
export async function auditSkill({ repo, skill, accepted = [] }, audits = fetchAudits) {
  try {
    const found = await audits(`${AUDIT_URL}/${repo.replace(/@.*/, "")}/${skill}`);
    if (found === null) return { verdict: "unaudited" };
    const failed = failedAudits(found);
    const acceptance = (a) => accepted.find((x) => x.provider === a.provider && x.riskLevel === a.riskLevel);
    const open = failed.filter((a) => !acceptance(a));
    if (open.length) return { verdict: "failed", why: open.map(describe).join("; ") };
    if (failed.length) return { verdict: "accepted", why: failed.map((a) => `${describe(a)} (accepted: ${acceptance(a).why})`).join("; ") };
    return { verdict: "passed" };
  } catch (err) {
    return { verdict: "unknown", why: err.message };
  }
}

// The skills to install: each one not installed yet is looked up on skills.sh first and dropped when an audit fails it.
// One with no audits, or whose lookup fails, is installed with a note.
export async function auditedSkills(skills, { installed, notes, audits = fetchAudits }) {
  const checked = await Promise.all(
    skills.map(async (e) => {
      if (installed(e)) return e;
      const { verdict, why } = await auditSkill(e, audits);
      if (verdict === "unaudited") notes.push(`${e.skill}: skills.sh has no security audit for it; installed unchecked`);
      if (verdict === "unknown") notes.push(`${e.skill}: the skills.sh audit could not be read (${why}); installed unchecked`);
      if (verdict !== "failed") return e;
      notes.push(`${e.skill}: not installed, its skills.sh audit failed (${why})`);
      return null;
    }),
  );
  return checked.filter(Boolean);
}

// The audit failures each catalog skill accepts (`accepted` on its `skills` entry), by skill name.
export function acceptedAudits(catalogPath) {
  const found = {};
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object")
      for (const [key, value] of Object.entries(node)) {
        if (key === "skills" && Array.isArray(value)) for (const e of value) if (e?.skill && e.accepted) found[e.skill] = e.accepted;
        walk(value);
      }
  };
  walk(readJson(catalogPath, {}));
  return found;
}

// The installed skills this project uses, with the repo each came from: every skill in .claude/skills/ (from the project's
// skills-lock.json, which `npx skills add` keeps, whoever installed it), and in `user` scope the skills .claude/harness.json
// turns on, from ~/.agents/.skill-lock.json (`npx skills add -g` keeps it). A skill whose repo is not known (put there by hand,
// or the project's own), or not on GitHub, gets no `repo`. `harness` marks the skills the harness chose (harness.json `skills`).
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : []);

export function projectSkills(home) {
  const fromLock = (lock, skill) => (lock[skill]?.sourceType === "github" ? lock[skill].source : undefined);
  const local = readJson("skills-lock.json", {}).skills ?? {};
  const harness = readJson(".claude/harness.json", {});
  const global = harness.skillsScope === "user" ? (readJson(join(home, ".agents/.skill-lock.json"), {}).skills ?? {}) : {};
  const chosen = harness.skills ?? [];
  return [
    ...[...new Set([...Object.keys(local), ...folders(".claude/skills")])].map((skill) => ({ skill, repo: fromLock(local, skill), scope: "project", harness: chosen.includes(skill) })),
    ...(harness.skillsScope === "user" ? chosen : []).map((skill) => ({ skill, repo: fromLock(global, skill), scope: "user", harness: true })),
  ];
}
