import { existsSync } from "node:fs";

export const ECOSYSTEMS = { js: "npm", python: "uv", rust: "cargo", kotlin: "gradle", swift: "swift" };

// The Dependabot config: a weekly grouped pull request for GitHub Actions and for each package manager the stacks use.
// The `chore(deps)` commit messages pass commitlint.
// With folder apps their package.json folders join the npm entry (`directories`).
export function dependabotConfig(catalog, stackIds, folders = []) {
  const languages = stackIds.map((stackId) => catalog.stacks[stackId].language);
  const ecosystems = ["github-actions", ...Object.entries(ECOSYSTEMS).filter(([language]) => languages.includes(language)).map(([, name]) => name)];
  // Dependabot reads Swift packages from a Package.swift only.
  if (!existsSync("Package.swift") && ecosystems.includes("swift")) ecosystems.splice(ecosystems.indexOf("swift"), 1);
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
