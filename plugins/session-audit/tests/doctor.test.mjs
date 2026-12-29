import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { diagnose, readerBatches } from "../scripts/doctor.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "doctor.mjs");

function project(files) {
  const root = mkdtempSync(join(tmpdir(), "doctor-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

const run = (files) => diagnose(project(files), { home: mkdtempSync(join(tmpdir(), "home-")) });
const refs = (d) => d.broken.map((b) => `${b.file}:${b.line} ${b.kind} ${b.ref}`);

test("a reference to a missing file, section, make target, npm script, agent or skill is reported with its line", () => {
  const d = run({
    "CLAUDE.md": [
      "Read `docs/gone.md` and [the guide](docs/guide.md#no-such-part).",
      'The rule is in `rules.md` "Missing heading".',
      "Run `make absent` or `npm run absent`.",
      "Give it to the `ghost` agent, then use the `phantom` skill.",
    ].join("\n"),
    "docs/guide.md": "# Guide\n## Setup\n",
    "docs/rules.md": "# Rules\n",
    Makefile: "build:\n",
    "package.json": '{"scripts":{"lint":"x"}}',
  });
  assert.deepEqual(refs(d), [
    "CLAUDE.md:1 section docs/guide.md#no-such-part",
    "CLAUDE.md:1 file docs/gone.md",
    'CLAUDE.md:2 section rules.md "Missing heading"',
    "CLAUDE.md:3 make absent",
    "CLAUDE.md:3 npm absent",
    "CLAUDE.md:4 agent ghost",
    "CLAUDE.md:4 skill phantom",
  ]);
});

test("references that exist, placeholders, outside paths and ignored files are not reported", () => {
  const d = run({
    "CLAUDE.md": [
      "Read `docs/guide.md`, `guide.md`, [setup](docs/guide.md#set-up-the-thing) and `guide.md` \"Set up\".",
      "Run `make build` or `npm run lint -- --fix`. The `writer` agent and the `ship` skill, the `general-purpose` agent.",
      "Writes `out/<name>.md`, `~/.claude/x.md`, `lessons/*.md`, https://example.com/a.md and `.env.local`, `build/report.json`.",
      "```bash", "cat nowhere.md", "```",
    ].join("\n"),
    "docs/guide.md": "# Guide\n## Set up the thing\n",
    Makefile: "include mk/*.mk\n",
    "mk/a.mk": "build: ## Build\n\ttrue\n",
    "package.json": '{"scripts":{"lint":"x"}}',
    ".gitignore": "build/\n",
    ".claude/agents/writer.md": "---\nname: writer\n---\n",
    ".claude/skills/ship/SKILL.md": "---\nname: ship\n---\n",
  });
  assert.deepEqual(refs(d), []);
});

test("make and npm flags, target patterns, files the code names, example folders and data folders are not reported", () => {
  const d = run({
    "CLAUDE.md": [
      "Run `make -s build NAME=x`, `rtk make -s build`, `make lesson-*`, `make lesson-<type>-publish`, `npm run -w app lint`.",
      "Each run writes `result.json`.",
      '`notes.md` "Cost" applies.',
      "Then in `../site` run `npm run sync`.",
    ].join("\n"),
    Makefile: "build:\n",
    "package.json": '{"scripts":{"lint":"x"}}',
    "tool.py": 'OUT = "result.json"\n',
    "notes.md": "- Cost: redo only what changed.\n",
    "generated/lab/CLAUDE.md": "See `gone.md`.\n",
    ".claude/skills/ship/SKILL.md": "Covers are in `examples/udemy/`.\n",
    ".claude/skills/ship/examples/udemy/cover.png": "",
    ".claude/skills/ship/examples/demo.md": "See `gone.md`.\n",
  });
  assert.deepEqual(refs(d), []);
  assert.deepEqual(d.orphans, [".claude/skills/ship/examples/demo.md"]);
});

test("a missing name without a folder is listed apart, and a section may be in any file of that name", () => {
  const d = run({
    "CLAUDE.md": 'Read `gone.md` and `docs/lost.md`. See `content.md` "Idea".\n',
    "a/content.md": "# A\n",
    "b/content.md": "## Idea\n",
  });
  assert.deepEqual(d.broken.map((b) => [b.ref, b.bare]), [["gone.md", true], ["docs/lost.md", false]]);
});

test("a skill file nothing mentions is an orphan; vendored and symlinked skills are left alone", () => {
  const files = {
    ".claude/skills/ship/SKILL.md": "Run `scripts/used.py`, `helpers` is imported.\n",
    ".claude/skills/ship/scripts/used.py": "import helpers\n",
    ".claude/skills/ship/scripts/helpers.py": "",
    ".claude/skills/ship/reference/forgotten.md": "# Forgotten\n",
    ".claude/skills/vendor/SKILL.md": "See `missing.md`.\n",
    ".claude/skills/vendor/extra.md": "",
    "skills-lock.json": '{"skills":{"vendor":{}}}',
    "elsewhere/SKILL.md": "See `missing.md`.\n",
  };
  const root = project(files);
  symlinkSync("../../elsewhere", join(root, ".claude/skills/linked"));
  const d = diagnose(root, { home: mkdtempSync(join(tmpdir(), "home-")) });
  assert.deepEqual(d.orphans, [".claude/skills/ship/reference/forgotten.md"]);
  assert.deepEqual(refs(d), []);
});

test("an agent in a subfolder of .claude/agents/ is found, and a missing one is still reported", () => {
  const d = run({
    "CLAUDE.md": "Give it to the `builder` agent (Opus), then the `ghost` agent.\n",
    ".claude/agents/module/builder.md": "---\nname: builder\nmodel: sonnet\n---\n",
  });
  assert.deepEqual(refs(d), ["CLAUDE.md:1 agent ghost"]);
  assert.deepEqual(d.models.map((m) => [m.agent, m.frontmatter]), [["builder", "sonnet"]]);
});

test("subfolders count only under .claude/agents/ and a plugin's agents/", () => {
  const d = run({
    "CLAUDE.md": "Use the `frontend` agent, then the `linter` agent, then the `flat` agent.\n",
    "generated/demo/agents/rules/frontend.md": "# Frontend rules\n",
    "plugins/tools/.claude-plugin/plugin.json": "{}\n",
    "plugins/tools/agents/review/linter.md": "---\nname: linter\n---\n",
    "templates/agents/flat.md": "---\nname: flat\n---\n",
  });
  assert.deepEqual(refs(d), ["CLAUDE.md:1 agent frontend"]);
});

test("an agent's model that differs from the model a text names for it is reported", () => {
  const d = run({
    ".claude/agents/writer.md": "---\nname: writer\nmodel: sonnet\n---\n",
    "CLAUDE.md": "The `writer` agent (Opus) writes.\nAsk `.claude/agents/writer.md`, Sonnet.\n",
  });
  assert.deepEqual(d.models, [{ file: "CLAUDE.md", line: 1, agent: "writer", text: "opus", frontmatter: "sonnet" }]);
});

test("a bare % in a link, a path outside the project and a basename inside a longer name do not hide or break findings", () => {
  const d = run({
    "CLAUDE.md": [
      "[half](docs/50%-off.md) and `../site/README.md`, then `build/report.json`.",
      "Read `docs/setup/config.json` and `api.md`. Run `make -C apps/web build`.",
    ].join("\n"),
    ".gitignore": "build/\n",
    "code.js": 'read("config.json"); read("openapi.md");\n',
    Makefile: "other:\n",
  });
  assert.deepEqual(refs(d), ["CLAUDE.md:1 file docs/50%-off.md", "CLAUDE.md:2 file docs/setup/config.json", "CLAUDE.md:2 file api.md"]);
});

test("a link is followed from its own file, and an import of an always-loaded file is counted or reported", () => {
  const d = run({
    "CLAUDE.md": "[g](guide.md)\n@docs/big.md\n@docs/gone.md\n",
    "docs/guide.md": "# Guide\n",
    "docs/big.md": "text\n",
  });
  assert.deepEqual(refs(d), ["CLAUDE.md:1 file guide.md", "CLAUDE.md:3 file docs/gone.md"]);
  assert.deepEqual(d.always.map((f) => f.path), ["CLAUDE.md", "docs/big.md"]);
});

test("a CLAUDE.md linked to AGENTS.md and an ignored CLAUDE.local.md are loaded", () => {
  const root = project({ "AGENTS.md": "# Rules\n", "CLAUDE.local.md": "local\n", ".gitignore": "CLAUDE.local.md\n" });
  symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
  const d = diagnose(root, { home: mkdtempSync(join(tmpdir(), "home-")) });
  assert.deepEqual(d.always.map((f) => f.path).sort(), ["AGENTS.md", "CLAUDE.local.md"]);
});

test("readers get the instruction files in batches, and the CLI prints every part", () => {
  const root = project({ "CLAUDE.md": "x".repeat(100), ".claude/rules/a.md": "y".repeat(400_000), ".claude/rules/b.md": "z".repeat(400_000) });
  assert.deepEqual(readerBatches(diagnose(root).files).map((b) => b.files.map((f) => f.path)), [["CLAUDE.md", ".claude/rules/a.md"], [".claude/rules/b.md"]]);
  const out = spawnSync(process.execPath, [SCRIPT, "--root", root], { encoding: "utf8" });
  assert.match(out.stdout, /^Instructions: 3 files/);
  assert.match(out.stdout, /Broken references: 0/);
  assert.match(out.stdout, /batch 2 \(~\d+k tokens\): \.claude\/rules\/b\.md/);
});
