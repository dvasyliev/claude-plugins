// Other authors' skills, listed in the catalog as `skills` entries: { repo, skill, when? }.
import { existsSync, mkdirSync } from "node:fs";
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
