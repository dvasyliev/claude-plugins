// Other authors' skills: the skills rule each stack gets, and feature-workflow naming none of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chosenSkills, skillCommand, skillDir } from '../tasks/lib/skills.mjs';
import { NODE_PKG, REACT_PKG, apply, makeProject } from './helpers.mjs';

const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
const PYPROJECT = '[project]\nname = "app"\nversion = "0.1.0"\n';

test('each practices module writes its skills rule on its stacks', () => {
  const py = makeProject({ 'pyproject.toml': PYPROJECT });
  let r = apply(py, { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(py, '.claude/rules/skills-python.md'), /^---\npaths:\n {2}- "\*\*\/\*\.py"\n---\n/);
  assert.match(read(py, '.claude/rules/skills-python.md'), /`python-error-handling`/);

  const web = makeProject({ 'package.json': REACT_PKG });
  r = apply(web, { stacks: ['react'], modules: ['core', 'oxlint', 'react-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(read(web, '.claude/rules/skills-react.md'), /^paths:/m);
  assert.match(read(web, '.claude/rules/skills-react.md'), /`frontend-design`/);
  assert.equal(existsSync(join(web, '.claude/rules/browser-check.md')), false);

  const desk = makeProject({ 'package.json': NODE_PKG, 'tsconfig.json': '{"include":["src"]}' });
  r = apply(desk, { stacks: ['node', 'electron'], modules: ['core', 'tsc', 'prettier', 'oxlint', 'node-practices', 'react-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(desk, '.claude/rules/skills-node.md'), /^---\npaths:\n {2}- "\*\*\/\*\.\{js,mjs,cjs,ts,mts,cts\}"\n---\n/);
  assert.match(read(desk, '.claude/rules/skills-electron.md'), /^---\npaths:\n {2}- "desktop\/\*\*"\n---\n/);
  assert.match(read(desk, '.claude/rules/skills-electron.md'), /agent-browser@0\.43\.0/);
  assert.equal(read(desk, '.claude/rules/skills-react.md'), read(web, '.claude/rules/skills-react.md'));
});

test('playwright writes the browser-check rule with the screenshot steps', () => {
  const web = makeProject({ 'package.json': REACT_PKG });
  const r = apply(web, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(web, '.claude/rules/browser-check.md'), /npx playwright-cli -s=<feature> open/);
  assert.match(read(web, '.claude/rules/browser-check.md'), /## Screenshots/);
});

test("feature-workflow names no stack and no other author's skill", () => {
  const text = read(plugin, 'skills/feature-workflow/SKILL.md').replaceAll('react-practices', '').replaceAll('electron-app', '');
  for (const word of ['react', 'next\\.?js', 'electron', 'python', 'node', 'playwright-cli', 'frontend-design', 'shadcn', 'vercel-', 'web-design-guidelines', 'agent-browser'])
    assert.doesNotMatch(text, new RegExp(`\\b${word}`, 'i'), word);
});

test('a skill entry gives its install command and folder in each scope', () => {
  const entry = { repo: 'wshobson/agents', skill: 'python-code-style' };
  assert.equal(skillCommand(entry, 'project'), 'npx -y skills@1.8.1 add wshobson/agents --skill python-code-style -a claude-code --copy -y');
  assert.equal(skillCommand(entry, 'user'), 'npx -y skills@1.8.1 add wshobson/agents --skill python-code-style -a claude-code --copy -y -g');
  assert.equal(skillDir('x', 'project', '/h'), '.claude/skills/x');
  assert.equal(skillDir('x', 'user', '/h'), '/h/.claude/skills/x');
});

test('chosenSkills drops an unmatched when, a skipped name and a duplicate', () => {
  const entries = [
    { repo: 'a/b', skill: 'one' },
    { repo: 'a/b', skill: 'two', when: { files: ['x'] } },
    { repo: 'a/b', skill: 'three' },
    { repo: 'a/b', skill: 'one' },
  ];
  assert.deepEqual(chosenSkills(entries, () => false, ['three']).map((e) => e.skill), ['one']);
  assert.deepEqual(chosenSkills(entries, () => true, []).map((e) => e.skill), ['one', 'two', 'three']);
});
