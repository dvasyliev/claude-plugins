// The editor module: config files nested and cache folders hidden in .vscode/settings.json (VS Code, Cursor, Windsurf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEXT_PKG, REACT_PKG, apply, makeProject } from './helpers.mjs';

const PYPROJECT = '[project]\nname = "app"\nversion = "0.1.0"\n';
const BASE = ['core', 'oxlint', 'ruff', 'basedpyright', 'file-size'];
const ANSWERS = { stacks: ['react', 'python'], srcDirs: { python: ['app'] }, modules: [...BASE, 'editor'] };
const vscode = (dir) => JSON.parse(readFileSync(join(dir, '.vscode/settings.json'), 'utf8'));
const harnessJson = (dir) => JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));

test('editor nests the config files and hides the caches of the chosen languages', () => {
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT });
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  const s = vscode(dir);
  assert.equal(s['explorer.fileNesting.enabled'], true);
  const patterns = s['explorer.fileNesting.patterns'];
  assert.match(patterns['package.json'], /(^|, )package-lock\.json(, |$)/);
  assert.match(patterns['package.json'], /(^|, )\.oxlintrc\.json(, |$)/);
  assert.ok(Object.values(patterns).every((list) => !list.includes('*')), 'names only: the globs broke the VS Code file tree');
  assert.match(patterns['pyproject.toml'], /(^|, )ruff\.toml(, |$)/);
  assert.equal(s['files.exclude']['**/node_modules'], true);
  assert.equal(s['files.exclude']['.ruff_cache'], true);
  assert.deepEqual(harnessJson(dir).editor, ['nest', 'hide']);
});

test('editor on next.js nests its config and hides its build folders', () => {
  const dir = makeProject({ 'package.json': NEXT_PKG });
  const r = apply(dir, { stacks: ['nextjs'], srcDirs: { nextjs: ['app'] }, modules: ['core', 'eslint', 'editor'] });
  assert.equal(r.status, 0, r.stderr);
  const s = vscode(dir);
  assert.match(s['explorer.fileNesting.patterns']['package.json'], /(^|, )next\.config\.ts(, |$)/);
  assert.match(s['explorer.fileNesting.patterns']['package.json'], /(^|, )tsconfig\.json(, |$)/);
  assert.equal(s['files.exclude']['.next*'], true);
  assert.equal(s['files.exclude']['test-results'], true);
});

test('editor on python alone brings no package.json nesting and no node_modules', () => {
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  const r = apply(dir, { stacks: ['python'], srcDirs: { python: ['app'] }, modules: ['core', 'ruff', 'basedpyright', 'file-size', 'editor'] });
  assert.equal(r.status, 0, r.stderr);
  const s = vscode(dir);
  assert.equal(s['explorer.fileNesting.patterns']['package.json'], undefined);
  assert.equal(s['files.exclude']['**/node_modules'], undefined);
  assert.equal(s['files.exclude']['.venv'], true);
});

test('editor stops VS Code watching the hidden folders and the Claude worktrees', () => {
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT });
  assert.equal(apply(dir, { ...ANSWERS, editor: ['hide'] }).status, 0);
  const w = vscode(dir)['files.watcherExclude'];
  assert.equal(w['**/node_modules'], true);
  assert.equal(w['**/node_modules/**'], true);
  assert.equal(w['.ruff_cache/**'], true);
  assert.equal(w['.claude/worktrees/**'], true);
  assert.equal(Object.keys(w).length, new Set(Object.keys(w)).size);
  assert.equal(apply(dir, { ...ANSWERS, editor: ['nest'] }).status, 0);
  assert.equal(vscode(dir)['files.watcherExclude'], undefined);
});

test('editor with only hide writes no nesting', () => {
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT });
  assert.equal(apply(dir, { ...ANSWERS, editor: ['hide'] }).status, 0);
  const s = vscode(dir);
  assert.equal(s['explorer.fileNesting.patterns'], undefined);
  assert.equal(s['explorer.fileNesting.enabled'], undefined);
  assert.equal(s['files.exclude']['.ruff_cache'], true);
});

test("the project's own settings stay, a pattern it set differently stays with a note, and removing editor takes back only the harness keys", () => {
  const own = { 'editor.tabSize': 2, 'explorer.fileNesting.patterns': { 'package.json': 'mine.json', 'CLAUDE.md': 'AGENTS.md' } };
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT, '.vscode/settings.json': JSON.stringify(own) });
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  const s = vscode(dir);
  assert.equal(s['editor.tabSize'], 2);
  assert.equal(s['explorer.fileNesting.patterns']['package.json'], 'mine.json');
  assert.equal(s['explorer.fileNesting.patterns']['CLAUDE.md'], 'AGENTS.md');
  assert.ok(s['explorer.fileNesting.patterns']['pyproject.toml']);
  assert.ok(r.stdout.includes(".vscode/settings.json: the project's explorer.fileNesting.patterns.package.json stays"), r.stdout);

  assert.equal(apply(dir, { modules: BASE }).status, 0);
  assert.deepEqual(vscode(dir), own);
  assert.equal(harnessJson(dir).editor, undefined);
});

test('removing editor deletes the .vscode/settings.json it created', () => {
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT });
  assert.equal(apply(dir, ANSWERS).status, 0);
  assert.equal(apply(dir, { modules: BASE }).status, 0);
  assert.equal(existsSync(join(dir, '.vscode/settings.json')), false);
});

test('a .vscode/settings.json with comments is left as it is, with a note', () => {
  const text = '{\n  // mine\n  "editor.tabSize": 2\n}\n';
  const dir = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': PYPROJECT });
  mkdirSync(join(dir, '.vscode'), { recursive: true });
  writeFileSync(join(dir, '.vscode/settings.json'), text);
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.vscode/settings.json'), 'utf8'), text);
  assert.ok(r.stdout.includes('.vscode/settings.json is not plain JSON'), r.stdout);
});
