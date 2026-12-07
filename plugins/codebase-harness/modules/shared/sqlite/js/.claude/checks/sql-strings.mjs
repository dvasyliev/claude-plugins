#!/usr/bin/env node
// Fails for SQL built from strings in a database call: `.prepare(`, `.exec(`, `.run(`, `.get(`, `.all(` or `.iterate(`
// whose first argument is SQL (it starts with a SQL keyword) written as a template literal with `${...}`, or as a
// string joined with `+`. Values go in as bound parameters instead. A call that must build its SQL (a name from a
// fixed list, a PRAGMA value, which cannot be bound) carries `// sql-strings-ok: <reason>` on its line or the line before.
// Usage: node .claude/checks/sql-strings.mjs <file>
import { readFileSync } from "node:fs";

const file = process.argv[2];
const text = readFileSync(file, "utf8");
const lines = text.split("\n");
const CALL = /\.(prepare|exec|run|get|all|iterate)\(\s*/g;
const SQL = /^\s*(SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP|PRAGMA|WITH|BEGIN|VACUUM|ATTACH)\b/i;
const MARKER = "sql-strings-ok:";

// The end of the string literal opened by the quote at `start` (the index after its closing quote), and whether a
// template literal has a `${` in it.
function literal(start) {
  const quote = text[start];
  let i = start + 1;
  let interpolated = false;
  while (i < text.length && text[i] !== quote) {
    if (text[i] === "\\") i += 2;
    else if (quote === "`" && text.startsWith("${", i)) {
      interpolated = true;
      let depth = 1;
      i += 2;
      while (i < text.length && depth > 0) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
        i++;
      }
    } else i++;
  }
  return { end: i + 1, body: text.slice(start + 1, i), interpolated };
}

const lineOf = (index) => text.slice(0, index).split("\n").length;
const problems = [];
for (const match of text.matchAll(CALL)) {
  const start = match.index + match[0].length;
  if (!["`", "'", '"'].includes(text[start])) continue;
  const { end, body, interpolated } = literal(start);
  if (!SQL.test(body)) continue;
  const joined = /^\s*\+/.test(text.slice(end));
  if (!interpolated && !joined) continue;
  const line = lineOf(match.index);
  if (lines[line - 1].includes(MARKER) || (line > 1 && lines[line - 2].includes(MARKER))) continue;
  const how = interpolated ? "a template literal with ${...}" : "a string joined with +";
  problems.push(`${file}:${line}: SQL in .${match[1]}() is ${how}. Bind values as ? or :name parameters; a name from a fixed list or a PRAGMA value takes // ${MARKER} <reason>.`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
