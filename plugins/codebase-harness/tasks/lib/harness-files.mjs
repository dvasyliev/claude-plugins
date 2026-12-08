import { writeJson } from "./io.mjs";

// .claude/harness.json: what the hooks read, and what this run wrote.
// `stackFolders` and `stackPorts` (a stack in a folder, and its dev server port) are left out when empty.
export function writeHarnessJson({ stackFolders = {}, stackPorts = {}, ...data }) {
  writeJson(".claude/harness.json", {
    $comment: "Written by the codebase-harness plugin (tasks/apply.mjs). Do not edit; change the answers with /codebase-harness:setup.",
    ...data,
    ...(Object.keys(stackFolders).length && { stackFolders }),
    ...(Object.keys(stackPorts).length && { stackPorts }),
  });
}

// .claude/rules/harness/harness.md: the always-loaded summary (a rule with no paths). `commands` are the lines of its code block
// after the dev server's. A stack in a folder has its own dev server line (`stackPorts`), npm only.
export function harnessMd({ modules, docsLanguage, paths, port, pm, commands, stackFolders = {}, stackPorts = {} }) {
  return [
    "<!-- Written by the codebase-harness plugin from .claude/harness.json. Change it with /codebase-harness:setup; it is rewritten on update. -->",
    "",
    "# Harness",
    "",
    ...[...(paths.includes("AGENTS.md") ? ["AGENTS.md"] : []), ...Object.values(stackFolders).map((f) => `${f}/AGENTS.md`).filter((p) => paths.includes(p))].flatMap((p) => [`@../../../${p}`, ""]),
    `Harness modules: ${modules.map(([id]) => id).join(", ")}. Specs and plans are written in ${docsLanguage}.`,
    "",
    "## Commands",
    "",
    "```bash",
    ...(port ? [`${pm} run dev`.padEnd(24) + `# http://localhost:${port}`] : []),
    ...Object.entries(stackFolders).filter(([id]) => stackPorts[id]).map(([id, folder]) => `npm --prefix ${folder} run dev  `.padEnd(24) + `# http://localhost:${stackPorts[id]}`),
    ...commands,
    "```",
    "",
    ...(pm === "pnpm" ? ["The project uses pnpm: where a harness rule or skill says `npm run <script>` or `npx <tool>`, run `pnpm run <script>` or `pnpm exec <tool>`.", ""] : []),
  ].join("\n");
}
