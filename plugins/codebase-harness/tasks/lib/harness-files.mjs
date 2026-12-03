import { writeJson } from "./io.mjs";

// .claude/harness.json: what the hooks read, and what this run wrote.
export function writeHarnessJson(data) {
  writeJson(".claude/harness.json", {
    $comment: "Written by the codebase-harness plugin (tasks/apply.mjs). Do not edit; change the answers with /codebase-harness:setup.",
    ...data,
  });
}

// .claude/rules/harness/harness.md: the always-loaded summary (a rule with no paths). `commands` are the lines of its code block
// after the dev server's.
export function harnessMd({ modules, docsLanguage, paths, port, pm, commands }) {
  return [
    "<!-- Written by the codebase-harness plugin from .claude/harness.json. Change it with /codebase-harness:setup; it is rewritten on update. -->",
    "",
    "# Harness",
    "",
    ...(paths.includes("AGENTS.md") ? ["@../../../AGENTS.md", ""] : []),
    `Harness modules: ${modules.map(([id]) => id).join(", ")}. Specs and plans are written in ${docsLanguage}.`,
    "",
    "## Commands",
    "",
    "```bash",
    ...(port ? [`${pm} run dev`.padEnd(24) + `# http://localhost:${port}`] : []),
    ...commands,
    "```",
    "",
    ...(pm === "pnpm" ? ["The project uses pnpm: where a harness rule or skill says `npm run <script>` or `npx <tool>`, run `pnpm run <script>` or `pnpm exec <tool>`.", ""] : []),
  ].join("\n");
}
