// The Dependabot config: a weekly grouped pull request for GitHub Actions and for each package manager the stacks use.
// The `chore(deps)` commit messages pass commitlint.
// With folder apps their package.json folders join the npm entry (`directories`).
export function dependabotConfig(catalog, stackIds, folders = []) {
  const isJs = (stackId) => catalog.stacks[stackId].language === "js";
  const hasJs = stackIds.some(isJs);
  const ecosystems = ["github-actions", ...(hasJs ? ["npm"] : []), ...(stackIds.some((id) => !isJs(id)) ? ["uv"] : [])];
  const update = (ecosystem) =>
    [
      `  - package-ecosystem: ${ecosystem}`,
      ...(ecosystem === "npm" && folders.length ? ["    directories:", "      - /", ...folders.map((f) => `      - /${f}`)] : ["    directory: /"]),
      "    schedule:",
      "      interval: weekly",
      "    cooldown:",
      "      default-days: 3",
      "    commit-message:",
      "      prefix: chore",
      "      include: scope",
      "    groups:",
      `      ${ecosystem}:`,
      '        patterns: ["*"]',
    ].join("\n");
  return [
    "# Opens a weekly pull request with the new versions of this project's packages and GitHub Actions.",
    "# A version waits 3 days after its release (cooldown); security updates do not wait.",
    "version: 2",
    "updates:",
    ...ecosystems.map(update),
    "",
  ].join("\n");
}
