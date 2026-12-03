// Other authors' skills, listed in the catalog as `skills` entries: { repo, skill, when? }.
import { join } from "node:path";

// `project`: into .claude/skills/ of the project; `user`: once per machine, into ~/.claude/skills/.
export const skillCommand = ({ repo, skill }, scope) =>
  `npx -y skills@1.8.1 add ${repo} --skill ${skill} -a claude-code --copy -y${scope === "user" ? " -g" : ""}`;

export const skillDir = (skill, scope, home) => (scope === "user" ? join(home, ".claude/skills", skill) : `.claude/skills/${skill}`);

// The entries whose `when` matches, without the skipped names, one per skill.
export function chosenSkills(entries, matches, skip) {
  const seen = new Set(skip);
  return entries.filter((e) => (!e.when || matches(e.when)) && !seen.has(e.skill) && seen.add(e.skill));
}
