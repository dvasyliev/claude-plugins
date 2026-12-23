#!/usr/bin/env node
// Looks for invisible characters in what Claude reads as instructions, run from the project root: .claude/ (skills, rules,
// agents, commands, settings), CLAUDE.md, AGENTS.md, .mcp.json, and in user scope the machine skills the project turns on.
// Zero-width characters, text-direction overrides and Unicode tag characters can hide an instruction a person never sees.
// The zero-width joiner (U+200D) is left out: emoji sequences use it. hooks/guard.sh blocks the same characters in edits.
// Prints one line per file and line that has any, with their code points. Exits 1 when it finds one.
// A text file is read whatever its size or bytes; another file with a NUL byte is binary, named as not checked.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { projectSkills, skillDir } from "./lib/skills.mjs";

export const HIDDEN = /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/gu;
const TEXT = new Set(["", ".md", ".mdc", ".txt", ".json", ".yml", ".yaml", ".toml", ".sh", ".js", ".mjs", ".cjs", ".ts", ".py"]);
const SKIP = new Set([".claude/worktrees", ".claude/harness-merge", ".claude/harness.json"]);

function files(path, seen = new Set()) {
  if (SKIP.has(path) || !existsSync(path)) return [];
  const real = realpathSync(path);
  if (seen.has(real)) return [];
  seen.add(real);
  if (!statSync(real).isDirectory()) return [path];
  return readdirSync(path).flatMap((name) => files(join(path, name), seen));
}

export function hiddenText(home) {
  const roots = [".claude", "CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", ".mcp.json"];
  const user = projectSkills(home).filter((e) => e.scope === "user").map((e) => skillDir(e.skill, "user", home));
  const all = [...roots, ...user].flatMap((root) => files(root));
  const found = [];
  const skipped = [];
  for (const file of all) {
    const bytes = readFileSync(file);
    if (bytes.includes(0) && !TEXT.has(extname(file).toLowerCase())) {
      skipped.push(file);
      continue;
    }
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    const text = utf16 ? new TextDecoder("utf-16le").decode(bytes) : bytes.toString("utf8");
    text.split("\n").forEach((line, i) => {
      const chars = [...new Set(line.match(HIDDEN) ?? [])];
      if (chars.length) found.push(`${file}:${i + 1}: ${chars.map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join(", ")}`);
    });
  }
  return { checked: all.length - skipped.length, found, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { checked, found, skipped } = hiddenText(homedir());
  console.log(`hidden-text: ${checked} files checked`);
  for (const file of skipped) console.log(`not checked (binary): ${file}`);
  for (const line of found) console.log(line);
  process.exitCode = found.length ? 1 : 0;
}
