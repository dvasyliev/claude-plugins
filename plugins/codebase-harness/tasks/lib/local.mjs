import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fail } from "./io.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// Local mode, for a repository that is not the user's: checks that it can work here (before anything is written) and narrows the
// answers to what needs no tracked file. Returns null without the `local` module, else `excludeFile` (git's own ignore file, which
// is never committed) and `keepFiles`.
export function startLocal({ catalog, answers, old, stackIds, notes }) {
  const on = answers.modules.includes("local");
  if (old.modules && old.modules.includes("local") !== on)
    fail(`local mode cannot be turned ${on ? "on" : "off"} in a project that is set up; remove the harness first (.claude/harness.json and the files it lists in "paths")`);
  if (!on) return null;
  const other = stackIds.filter((id) => !catalog.stacks[id].local);
  if (other.length) fail(`local mode does not support the ${other.join(", ")} stack yet`);
  let prefix, tracked, excludeFile;
  try {
    prefix = git("rev-parse", "--show-prefix");
    tracked = new Set(git("ls-files", "-z", "--", ".claude").split("\0"));
    excludeFile = git("rev-parse", "--git-path", "info/exclude");
  } catch {
    fail("local mode needs a git repository");
  }
  if (prefix) fail("local mode runs in the repository's top folder");
  for (const path of [".claude/harness.json", ".claude/settings.local.json"])
    if (tracked.has(path)) fail(`local mode would change ${path}, which git tracks here`);

  const dropped = answers.modules.filter((id) => catalog.modules[id]?.tracked);
  if (dropped.length) notes.push(`local mode leaves out ${dropped.join(", ")}: they work only through files in git`);
  answers.modules = answers.modules.filter((id) => !dropped.includes(id));
  answers.skillsScope = "user";
  mkdirSync(dirname(excludeFile), { recursive: true });
  return {
    excludeFile,
    keepFiles(files) {
      for (const path of Object.keys(files)) {
        if (tracked.has(path)) notes.push(`${path}: the project has its own in git, so the harness one is left out`);
        if (tracked.has(path) || !path.startsWith(".claude/")) delete files[path];
      }
    },
  };
}
