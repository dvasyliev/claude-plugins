import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readJson } from "./io.mjs";

// The libraries rule: its fixed text with one section per sections.json entry of the chosen stacks, from the `libraries` answers.
// The fixed text is libraries.md (libraries-node.md on node), or libraries-python.md when no `js` stack is chosen. With both,
// the Python sections follow the JS rule under libraries-python-after-js.md, and the rule's paths take Python files too.
// An answer is an option id, `none`, or a library the user named. A section with no answer yet gets its first option
// (`none` when it has none), or the one whose `firstWhen` matches an earlier section's answer.
// A section with `modules` comes only when one of them is installed (`wanted`).
const FOLDER_INTRO = "In this app, these choices win over `libraries.md` for the same job.";
const sectionsOf = (root, catalog, stackIds, wanted) => {
  const dir = join(root, "modules", catalog.modules.libraries.group, "libraries");
  const onStack = (section) => stackIds.some((id) => section.stacks.includes(id) || section.stacks.includes(catalog.stacks[id].language));
  const chosen = (section) => onStack(section) && (!section.modules || section.modules.some((id) => wanted.has(id)));
  return { dir, sections: readJson(join(dir, "sections.json")).sections.filter(chosen) };
};

function fillAnswer(section, answers, notes) {
  if (section.id in answers.libraries) return;
  const matches = (o) => Object.entries(o.firstWhen ?? {}).some(([id, answer]) => answers.libraries[id] === answer);
  answers.libraries[section.id] = (section.options.find(matches) ?? section.options[0])?.id ?? "none";
  notes.push(`libraries: no answer for ${section.id}, so it uses ${answers.libraries[section.id]}`);
}

// Fills the answers still missing, before anything reads them (a skill that comes only with an answer, such as shadcn):
// otherwise the first run would not install it, and the next run, which finds the answer stored, would.
export function fillLibraryAnswers(root, catalog, stackIds, wanted, answers, notes) {
  for (const section of sectionsOf(root, catalog, stackIds, wanted).sections) fillAnswer(section, answers, notes);
}

// With a `folder`, the rule is the one of the stack placed there: its paths are the folder's, and its choices win over the root rule's.
export function librariesRule(root, catalog, stackIds, wanted, answers, notes, folder = "") {
  const hasJs = stackIds.some((id) => catalog.stacks[id].language === "js");
  const { dir, sections } = sectionsOf(root, catalog, stackIds, wanted);
  const render = (section) => {
    fillAnswer(section, answers, notes);
    const answer = answers.libraries[section.id];
    const name = section.options.find((o) => o.id === answer)?.name ?? answer;
    const library = answer === "none" ? [] : ["", `**Library:** ${name}${section.use}`, ...(section.notes ? ["", ...section.notes.map((note) => `- ${note}`)] : [])];
    return [`## ${section.title}`, "", `**Platform:** ${section.platform}`, ...library, ""].join("\n");
  };
  const fill = (file, sections) => readFileSync(join(dir, file), "utf8").replace("<!-- sections -->\n", () => sections.map(render).join("\n") + "\n");
  if (!hasJs) return fill("libraries-python.md", sections);
  const python = sections.filter((section) => section.stacks.includes("python"));
  // The rule also loads for the desktop app (electron, its .tsx included) and for Python files.
  const globs = [...(stackIds.includes("electron") ? ["desktop/**"] : []), ...(python.length ? ["**/*.py"] : [])];
  // On node with another JS stack (a React app, a desktop window), the node text says what the platform is in React code.
  const node = stackIds.includes("node");
  const react = node && stackIds.some((id) => id !== "node" && catalog.stacks[id].language === "js");
  const text = fill(node ? "libraries-node.md" : "libraries.md", sections.filter((section) => !python.includes(section)));
  const intro = react ? text.replace(" One library per job.", " In React code, such as a desktop app's window, it means the browser and React. One library per job.") : text;
  const js = intro.replace(/^(paths:\n(?: {2}- .*\n)*)/m, (head) => (folder ? `paths:\n  - "${folder}/**"\n` : head + globs.map((glob) => `  - "${glob}"\n`).join("")));
  if (folder) return js.replace("\n# Libraries\n", () => `\n# Libraries\n\n${FOLDER_INTRO}\n`);
  if (!python.length) return js;
  return js + "\n" + fill("libraries-python-after-js.md", python);
}
