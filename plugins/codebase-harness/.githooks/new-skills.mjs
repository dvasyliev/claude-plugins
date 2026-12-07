// Before a commit that adds a skill to modules.json: looks up each new skill's security audits on skills.sh.
// Fails on a skill an audit fails; names one with no audit. Runs from the repo root.
import { execFileSync } from "node:child_process";
import { auditSkill } from "../tasks/lib/skills.mjs";

const FILE = "plugins/codebase-harness/modules.json";

// Every `skills` entry anywhere in the catalog, as "repo skill".
function skillsIn(text) {
  const found = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object")
      for (const [key, value] of Object.entries(node)) {
        if (key === "skills" && Array.isArray(value)) for (const e of value) if (e?.repo && e?.skill) found.add(`${e.repo} ${e.skill}`);
        walk(value);
      }
  };
  walk(JSON.parse(text));
  return found;
}

const show = (ref) => {
  try {
    return execFileSync("git", ["show", `${ref}:${FILE}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "{}";
  }
};
const before = skillsIn(show("HEAD"));
const added = [...skillsIn(show(""))].filter((s) => !before.has(s)).map((s) => ({ repo: s.split(" ")[0], skill: s.split(" ")[1] }));
let failed = false;
for (const e of added) {
  const { verdict, why } = await auditSkill(e);
  if (verdict === "passed") continue;
  if (verdict === "failed") failed = true;
  const say = { failed: `its skills.sh audit failed (${why}); do not add it`, unaudited: "skills.sh has no audit for it; read it before you add it", unknown: `the skills.sh audit could not be read (${why})` };
  console.error(`new skill ${e.skill} (${e.repo}): ${say[verdict]}`);
}
process.exitCode = failed ? 1 : 0;
