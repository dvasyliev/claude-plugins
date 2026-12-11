// Skills and rules that come only where the project needs them: a skill's `when` / `unless` / `optional`, and SQLite rules that
// come only to a stack whose code imports SQLite (`detect.imports`), with `paths` narrowed to the folders that do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_FOLDER, FOLDER_PKG, NODE_PKG, apply, makeProject } from './helpers.mjs';
import { onlyInstalledSkills, scopeRule } from '../tasks/lib/usage.mjs';

const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
const harness = (dir) => JSON.parse(read(dir, '.claude/harness.json'));
const pyproject = (deps = []) => `[project]\nname = "app"\nversion = "0.1.0"\ndependencies = [${deps.map((d) => `"${d}"`).join(', ')}]\n`;
const PY = { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] };
const NODE = { stacks: ['node'], modules: ['core', 'oxlint', 'node-practices'] };
const pkg = (dependencies) => JSON.stringify({ name: 'app', private: true, dependencies });
const ok = (dir, answers) => {
  const r = apply(dir, answers);
  assert.equal(r.status, 0, r.stderr);
  return r;
};

test('nodejs-backend-patterns comes only when a package lists a server framework', () => {
  const none = makeProject({ 'package.json': NODE_PKG, 'apps/web/package.json': FOLDER_PKG });
  ok(none, NODE);
  assert.deepEqual(harness(none).skills, ['modern-javascript-patterns', 'javascript-testing-patterns']);

  for (const [file, framework] of [['package.json', 'express'], ['apps/api/package.json', 'fastify'], ['package.json', '@nestjs/core']]) {
    const dir = makeProject({ 'package.json': NODE_PKG, [file]: pkg({ [framework]: '1.0.0' }) });
    ok(dir, NODE);
    assert.ok(harness(dir).skills.includes('nodejs-backend-patterns'), framework);
    assert.match(read(dir, '.claude/rules/harness/skills-node.md'), /`nodejs-backend-patterns`/);
  }
});

test('the skills rule lists only the skills that are installed', () => {
  const dir = makeProject({ 'package.json': NODE_PKG });
  ok(dir, NODE);
  const rule = read(dir, '.claude/rules/harness/skills-node.md');
  assert.doesNotMatch(rule, /nodejs-backend-patterns/);
  assert.match(rule, /`modern-javascript-patterns`/);
  assert.match(rule, /`javascript-testing-patterns`/);

  const known = new Set(['a', 'b']);
  assert.equal(onlyInstalledSkills('x\n- `a`: one\n- `b`: two\n- `c`: three\n', known, new Set(['a'])), 'x\n- `a`: one\n- `c`: three\n');
});

test('python-resilience needs an HTTP client and no retry library in the libraries answers', () => {
  const skills = (deps, answers = {}) => {
    const dir = makeProject({ 'pyproject.toml': pyproject(deps) });
    ok(dir, { ...PY, ...answers });
    return harness(dir).skills;
  };
  for (const client of ['requests>=2', 'httpx', 'aiohttp[speedups]>=3']) assert.ok(skills([client]).includes('python-resilience'), client);
  assert.equal(skills([]).includes('python-resilience'), false, 'no HTTP client');
  assert.equal(skills(['requests-mock']).includes('python-resilience'), false, 'another package');
  assert.equal(skills(['requests'], { libraries: { retry: 'tenacity' } }).includes('python-resilience'), false, 'a retry library is chosen');
  assert.equal(skills(['requests'], { libraries: { retry: 'stamina' } }).includes('python-resilience'), false, 'the user named a retry library');
  assert.ok(skills(['requests'], { libraries: { retry: 'none' } }).includes('python-resilience'), 'no retry library');
});

test('optional skills are not installed unless ticked, and the answer is kept', () => {
  const OPTIONAL = ['python-error-handling', 'python-project-structure', 'python-anti-patterns'];
  const dir = makeProject({ 'pyproject.toml': pyproject(['requests']) });
  ok(dir, PY);
  assert.deepEqual(harness(dir).skills, ['python-code-style', 'python-resilience', 'python-testing-patterns']);
  assert.deepEqual(harness(dir).optionalSkills, []);
  for (const skill of OPTIONAL) assert.doesNotMatch(read(dir, '.claude/rules/harness/skills-python.md'), new RegExp(skill));

  ok(dir, { optionalSkills: ['python-error-handling'] });
  assert.ok(harness(dir).skills.includes('python-error-handling'));
  assert.equal(harness(dir).skills.includes('python-anti-patterns'), false);
  assert.match(read(dir, '.claude/rules/harness/skills-python.md'), /`python-error-handling`/);

  ok(dir, {});
  assert.deepEqual(harness(dir).optionalSkills, ['python-error-handling'], 'an update keeps the answer');
});

test('an update takes back what no longer matches and says an old optional skill is not kept', () => {
  const dir = makeProject({ 'pyproject.toml': pyproject(['requests']) });
  const first = ok(dir, { ...PY, optionalSkills: ['python-anti-patterns'] });
  assert.doesNotMatch(first.stdout, /now an optional skill/);
  assert.ok(harness(dir).skills.includes('python-resilience'));
  // The skill folders an install made.
  for (const skill of ['python-resilience', 'python-anti-patterns']) {
    mkdirSync(join(dir, '.claude/skills', skill), { recursive: true });
    writeFileSync(join(dir, '.claude/skills', skill, 'SKILL.md'), 'x');
  }

  writeFileSync(join(dir, 'pyproject.toml'), pyproject([]));
  const r = ok(dir, { optionalSkills: [] });
  assert.deepEqual(harness(dir).skills, ['python-code-style', 'python-testing-patterns']);
  for (const skill of ['python-resilience', 'python-anti-patterns']) assert.match(r.stdout, new RegExp(`\\.claude/skills/${skill}: no module needs it here any more`));
  assert.equal('python-resilience' in (JSON.parse(read(dir, '.claude/settings.json')).skillOverrides ?? {}), false);
  assert.doesNotMatch(read(dir, '.claude/rules/harness/skills-python.md'), /python-resilience|python-anti-patterns/);

  // A project from before a skill was optional: it lists it, and the update passes no answer.
  const old = makeProject({ 'pyproject.toml': pyproject([]) });
  ok(old, PY);
  const state = harness(old);
  delete state.optionalSkills;
  state.skills.push('python-error-handling');
  writeFileSync(join(old, '.claude/harness.json'), JSON.stringify(state));
  const again = ok(old, {});
  assert.match(again.stdout, /python-error-handling: now an optional skill, so it is not kept/);
  assert.equal(harness(old).skills.includes('python-error-handling'), false);
});

const SQLITE_PY = 'import sqlite3\n\ncon = sqlite3.connect("app.db")\n';
const SQLITE_JS = 'import { DatabaseSync } from "node:sqlite";\n';
const RULE = (stack) => `.claude/rules/harness/${stack}`;

test('the SQLite rule of a stack comes only when its code imports SQLite, scoped to the folder that does', () => {
  const dir = makeProject({
    'pyproject.toml': pyproject(),
    'src/store/db.py': SQLITE_PY,
    'src/other/mod.py': 'x = "db.sqlite3"\n# import sqlite3 in a comment\n',
    'package.json': NODE_PKG,
    'lib/app.mjs': 'export const x = 1;\n',
  });
  ok(dir, { stacks: ['python', 'node'], modules: ['core', 'ruff', 'oxlint', 'sqlite'] });
  assert.match(read(dir, `${RULE('sqlite-python.md')}`), /^---\npaths:\n {2}- "lib\/\*\*\/\*\.py"\n|^---\npaths:\n {2}- "src\/\*\*\/\*\.py"\n---\n/);
  assert.equal(existsSync(join(dir, RULE('sqlite-node.md'))), false, 'no JavaScript uses SQLite');
  assert.equal(existsSync(join(dir, '.claude/checks/sql-strings.mjs')), false);
  assert.deepEqual(harness(dir).modules.includes('sqlite'), true);
});

test('a project that does not use SQLite gets no SQLite rule, keeps the module waiting, and writes it once the code uses it', () => {
  const dir = makeProject({ 'pyproject.toml': pyproject(), 'src/app.py': 'x = 1\n' });
  const first = ok(dir, { stacks: ['python'], modules: ['core', 'ruff', 'sqlite'] });
  assert.equal(existsSync(join(dir, RULE('sqlite-python.md'))), false);
  assert.deepEqual(harness(dir).waiting, ['sqlite']);
  assert.match(first.stdout, /sqlite: no code uses its tool yet/);

  writeFileSync(join(dir, 'src/db.py'), SQLITE_PY);
  ok(dir, {});
  assert.match(read(dir, RULE('sqlite-python.md')), /paths:\n {2}- "src\/\*\*\/\*\.py"/);
  assert.equal(harness(dir).waiting, undefined);

  rmSync(join(dir, 'src/db.py'));
  ok(dir, {});
  assert.equal(existsSync(join(dir, RULE('sqlite-python.md'))), false, 'the rule goes when the code stops using SQLite');
  assert.deepEqual(harness(dir).waiting, ['sqlite']);
});

test('a nested Node app that uses SQLite gets its own scoped rule, the folder app its own', () => {
  const dir = makeProject({
    'package.json': NODE_PKG,
    'pyproject.toml': pyproject(),
    'apps/reports/package.json': FOLDER_PKG,
    'apps/reports/lib/db.ts': SQLITE_JS,
    'apps/jobs/package.json': pkg({ 'better-sqlite3': '12.0.0' }),
    'apps/jobs/db.js': 'const Database = require("better-sqlite3");\n',
  });
  ok(dir, { stacks: ['node', 'python', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: [...ALL_FOLDER, 'sqlite'], srcDirs: { node: ['apps'], python: ['src'] } });
  assert.match(read(dir, RULE('sqlite-node.md')), /^---\npaths:\n {2}- "apps\/jobs\/\*\*\/\*\.\{js,mjs,cjs,ts,mts,cts,tsx\}"\n---\n/);
  assert.match(read(dir, RULE('nextjs/sqlite-node.md')), /^---\npaths:\n {2}- "apps\/reports\/\*\*\/\*\.\{js/);
  assert.equal(existsSync(join(dir, RULE('nextjs/sqlite-nextjs.md'))), true);
  assert.equal(existsSync(join(dir, RULE('sqlite-python.md'))), false);
});

test('only the folder app uses SQLite: no root rule, the folder keeps its two', () => {
  const dir = makeProject({
    'package.json': NODE_PKG,
    'pyproject.toml': pyproject(),
    'apps/reports/package.json': FOLDER_PKG,
    'apps/reports/lib/db.ts': SQLITE_JS,
    'src/db_name.py': 'FILE = "db.sqlite3"\n',
  });
  ok(dir, { stacks: ['node', 'python', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: [...ALL_FOLDER, 'sqlite'], srcDirs: { node: ['apps'], python: ['src'] } });
  assert.equal(existsSync(join(dir, RULE('sqlite-python.md'))), false);
  assert.equal(existsSync(join(dir, RULE('sqlite-node.md'))), false);
  assert.equal(existsSync(join(dir, RULE('nextjs/sqlite-node.md'))), true);
  assert.equal(existsSync(join(dir, RULE('nextjs/sqlite-nextjs.md'))), true);
  assert.ok(harness(dir).modules.includes('sqlite'));
});

test('scopeRule puts each folder in front of each glob', () => {
  const text = '---\npaths:\n  - "**/*.py"\n---\n\nbody\n';
  assert.equal(scopeRule(text, ['src', 'tools']), '---\npaths:\n  - "src/**/*.py"\n  - "tools/**/*.py"\n---\n\nbody\n');
  assert.equal(scopeRule(text, ['.']), text);
});
