// The markdownlint rules for skills, agents and rules, run by the real markdownlint-cli2 through npx.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply, cleanEnv, makeProject, REACT_PKG } from './helpers.mjs';

const config = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/js/markdownlint/all/.claude/checks/instructions.markdownlint-cli2.jsonc');

// The lines the check reports, as "<line> <rule>".
function lint(text) {
  const dir = mkdtempSync(join(tmpdir(), 'markdownlint test-'));
  const file = join(dir, 'SKILL.md');
  writeFileSync(file, text);
  const r = spawnSync('npx', ['-y', 'markdownlint-cli2@0.25.0', '--config', config, file], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  const found = [...r.stderr.matchAll(/SKILL\.md:(\d+)(?::\d+)? error (\S+)/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.equal(r.status, found.length ? 1 : 0, r.stderr);
  return found;
}

test('step numbers: a repeated and a skipped number are reported', () => {
  assert.deepEqual(lint('1. a\n2. b\n2. c\n4. d\n'), ['3 step-numbers', '4 step-numbers']);
  assert.deepEqual(lint('1. a\n2. b\n\n## Next\n\n4. c\n'), ['6 step-numbers']);
});

test('step numbers: steps that go on under the next heading, a new list and all ones are fine', () => {
  assert.deepEqual(lint('1. a\n2. b\n   - x\n   1. inner\n\n## Next\n\n3. c\n\n## Other\n\n1. d\n\n## Zero\n\n0. e\n1. f\n'), []);
  assert.deepEqual(lint('1. a\n1. b\n1. c\n'), []);
});

test('tables: a cut-off row and a row with missing cells are reported, code is not', () => {
  assert.deepEqual(lint('| a | b |\n| - | - |\n| 1 | 2 |\n\n| 3 | 4 |\n'), ['5 stray-table-row']);
  assert.deepEqual(lint('| a | b |\n| - | - |\n| 1 |\n'), ['3 MD056/table-column-count']);
  assert.deepEqual(lint('```text\n| 3 | 4 |\n```\n'), []);
});

test('the edit hook runs the check only on files in .claude/', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'markdownlint'] });
  assert.equal(r.status, 0, r.stderr);
  const { fileChecks } = JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));
  const check = fileChecks.find((c) => c.name === 'instructions');
  assert.deepEqual(check.paths, ['.claude/']);
  assert.equal(check.command, 'npm run -s lint:instructions --');
});
