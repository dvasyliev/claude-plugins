#!/usr/bin/env node
// Looks up each installed skill this project uses on skills.sh, run from the project root.
// Prints one line per skill that is not plainly passed: its scope (project or user), "harness" when the harness chose it,
// and its repo. Exits 1 when an audit fails one.
import { homedir } from "node:os";
import { auditSkill, projectSkills } from "./lib/skills.mjs";

const skills = projectSkills(homedir());
const results = await Promise.all(skills.map(async (e) => ({ ...e, ...(e.repo ? await auditSkill(e) : { verdict: "no-repo" }) })));
const say = {
  failed: (r) => `audit failed (${r.why})`,
  unaudited: () => "skills.sh has no audit for it",
  unknown: (r) => `the audit could not be read (${r.why})`,
  "no-repo": () => "not checked: no skills lock file names its GitHub repo (put there by hand, or the project's own)",
};
console.log(`skills-audit: ${skills.length} skills checked`);
for (const r of results) if (say[r.verdict]) console.log(`${r.skill} (${[r.scope, r.harness && "harness", r.repo].filter(Boolean).join(", ")}): ${say[r.verdict](r)}`);
process.exitCode = results.some((r) => r.verdict === "failed") ? 1 : 0;
