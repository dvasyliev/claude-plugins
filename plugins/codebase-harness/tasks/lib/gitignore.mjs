import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

// .gitignore: the modules' lines go in one block under a harness comment. A line the project already has
// (with or without its leading or trailing slash) stays the project's; only the lines the harness added go with their module.
// `previousAdded` is what the last run added; the lines this run adds or keeps are returned.
// `file` is another file of the same format (local mode's .git/info/exclude).
const gitignoreHeader = "# Added by the codebase-harness plugin";
const ignoreKey = (line) => line.trim().replace(/^\/|\/$/g, "");
export function updateGitignore(ignores, previousAdded = [], file = ".gitignore") {
  const gitignoreText = existsSync(file) ? readFileSync(file, "utf8") : "";
  const gone = previousAdded.filter((line) => !ignores.includes(line));
  const lines = (gitignoreText ? gitignoreText.replace(/\n$/, "").split("\n") : []).filter((line) => !gone.includes(line));
  const stillAdded = previousAdded.filter((line) => ignores.includes(line) && lines.includes(line));
  const newIgnores = ignores.filter((line) => !lines.some((l) => ignoreKey(l) === ignoreKey(line)));
  const ignoresAdded = [...stillAdded, ...newIgnores];
  const legacyHeader = lines.indexOf("# Added by the frontend-harness plugin");
  if (legacyHeader >= 0) lines[legacyHeader] = gitignoreHeader;
  let header = lines.indexOf(gitignoreHeader);
  if (newIgnores.length && header < 0) {
    if (lines.length && lines.at(-1).trim()) lines.push("");
    header = lines.push(gitignoreHeader) - 1;
  }
  if (newIgnores.length) {
    let end = header + 1;
    while (end < lines.length && stillAdded.includes(lines[end])) end++;
    lines.splice(end, 0, ...newIgnores);
  } else if (!ignoresAdded.length && header >= 0) {
    // No harness line left: its comment goes too, with the blank line before it.
    const blank = Number(header > 0 && !lines[header - 1].trim());
    lines.splice(header - blank, 1 + blank);
  }
  if (lines.some((line) => line.trim())) {
    if (lines.join("\n") + "\n" !== gitignoreText) writeFileSync(file, lines.join("\n") + "\n");
  } else if (gone.length) rmSync(file, { force: true });
  return ignoresAdded;
}
