// apply.mjs with a stack in a folder: node + python at the root, Next.js in apps/reports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ALL_FOLDER, FOLDER_PKG, NEXT_PKG, NODE_PKG, apply, makeProject, snapshot } from './helpers.mjs';

const PYPROJECT = '[project]\nname = "smoke"\nversion = "0.0.1"\n';
const answers = (folder = 'apps/reports', extra = {}) => ({ stacks: ['node', 'python', 'nextjs'], stackFolders: { nextjs: folder }, modules: ALL_FOLDER, ...extra });
const SQLITE_IMPORT = 'import { DatabaseSync } from "node:sqlite";\n';
const project = () => makeProject({ 'package.json': NODE_PKG, 'pyproject.toml': PYPROJECT, 'apps/reports/package.json': FOLDER_PKG });
const run = (dir, a) => {
  const r = apply(dir, a);
  assert.equal(r.status, 0, r.stderr);
};
const json = (dir, path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const read = (dir, path) => readFileSync(join(dir, path), 'utf8');

test('folder checks run in the folder and carry paths', () => {
  const dir = project();
  run(dir, answers());
  const h = json(dir, '.claude/harness.json');
  assert.equal(h.checks.find((c) => c.name === 'lint-nextjs').command, 'npm --prefix apps/reports run -s lint');
  assert.deepEqual(h.fileChecks.find((c) => c.name === 'lint-nextjs').paths, ['apps/reports/']);
  assert.equal(h.fileChecks.find((c) => c.name === 'lint-nextjs').command, 'npm --prefix apps/reports run -s lint:file --');
  assert.equal('paths' in h.fileChecks.find((c) => c.name === 'lint'), false);
  assert.deepEqual(h.stackFolders, { nextjs: 'apps/reports' });
  assert.equal(typeof h.stackPorts.nextjs, 'number');
  assert.ok(h.modules.includes('react-practices'));
});

test('folder scripts land in the folder package.json', () => {
  const dir = project();
  run(dir, answers());
  run(dir, {});
  const pkg = json(dir, 'apps/reports/package.json');
  const port = json(dir, '.claude/harness.json').stackPorts.nextjs;
  assert.ok(pkg.scripts.lint);
  assert.equal(pkg.name, 'reports');
  assert.ok(pkg.dependencies.next);
  assert.equal(pkg.scripts.build, 'next build');
  assert.equal(pkg.scripts.dev, `next dev --port ${port}`);
});

test('the folder app gets its own stack rule', () => {
  const dir = project();
  run(dir, answers());
  assert.match(read(dir, '.claude/rules/harness/nextjs/stack-js.md'), /^ {2}- "apps\/reports\/\*\*"$/m);
});

test('rule paths are prefixed', () => {
  const dir = project();
  run(dir, answers());
  const rule = read(dir, '.claude/rules/harness/nextjs/structure-nextjs.md');
  const paths = rule.match(/^paths:\n((?: {2}- .*\n)+)/m)[1].trim().split('\n').map((l) => l.trim());
  assert.ok(paths.length > 0);
  for (const line of paths) assert.match(line, /^- "apps\/reports\//);
  assert.equal(existsSync(join(dir, '.claude/rules/harness/structure-nextjs.md')), false);
});

test('root ignore lines name the folder', () => {
  const dir = project();
  run(dir, answers());
  assert.ok(json(dir, '.oxlintrc.json').ignorePatterns.includes('apps/reports'));
  assert.ok(json(dir, 'knip.json').ignore.includes('apps/reports/**'));
  assert.match(read(dir, 'vitest.config.mts'), /"apps\/reports"/);
  assert.match(read(dir, '.prettierignore'), /^apps\/reports\/\.next$/m);
});

test('a second run changes nothing', () => {
  const dir = project();
  run(dir, answers());
  const first = snapshot(dir);
  const dirs = json(dir, '.claude/harness.json').srcDirs.nextjs;
  assert.ok(dirs.every((d) => d.startsWith('apps/reports/') && !d.startsWith('apps/reports/apps/')), dirs.join());
  run(dir, {});
  assert.deepEqual(snapshot(dir), first);
  run(dir, answers());
  assert.deepEqual(snapshot(dir), first);
});

test('moving the folder takes back the old one', () => {
  const dir = project();
  run(dir, answers());
  mkdirSync(join(dir, 'apps/stats'), { recursive: true });
  writeFileSync(join(dir, 'apps/stats/package.json'), FOLDER_PKG.replace('reports', 'stats'));
  run(dir, answers('apps/stats'));
  const files = Object.keys(snapshot(dir)).filter((f) => f.startsWith('apps/reports/'));
  assert.deepEqual(files, ['apps/reports/package.json']);
  assert.equal('lint' in json(dir, 'apps/reports/package.json').scripts, false);
  const h = json(dir, '.claude/harness.json');
  assert.ok(h.checks.some((c) => c.name === 'lint-nextjs' && c.command.includes('apps/stats')));
  assert.ok(!JSON.stringify(h.checks).includes('apps/reports'));
  assert.deepEqual(h.stackFolders, { nextjs: 'apps/stats' });
  assert.ok(json(dir, '.oxlintrc.json').ignorePatterns.includes('apps/stats'));
  assert.equal(json(dir, '.oxlintrc.json').ignorePatterns.includes('apps/reports'), false);
});

test('removing the folder app takes everything back', () => {
  const dir = project();
  run(dir, answers());
  run(dir, { stacks: ['node', 'python'], stackFolders: {} });
  assert.equal(existsSync(join(dir, '.claude/rules/harness/nextjs')), false);
  const h = json(dir, '.claude/harness.json');
  assert.equal(h.checks.some((c) => c.name.endsWith('-nextjs')), false);
  assert.equal(h.fileChecks.some((c) => c.name.endsWith('-nextjs')), false);
  assert.equal('stackFolders' in h, false);
  assert.equal('stackPorts' in h, false);
  assert.equal(Object.keys(snapshot(dir)).some((f) => f.startsWith('apps/reports/') && f !== 'apps/reports/package.json'), false);
  assert.equal('lint' in json(dir, 'apps/reports/package.json').scripts, false);
  assert.ok(!read(dir, '.gitignore').includes('apps/reports'));
  assert.equal(json(dir, '.oxlintrc.json').ignorePatterns.includes('apps/reports'), false);
  assert.doesNotMatch(read(dir, 'vitest.config.mts'), /apps\/reports/);
});

test('skipping types leaves types-nextjs on', () => {
  const dir = project();
  run(dir, answers('apps/reports', { skipChecks: ['types'] }));
  const names = json(dir, '.claude/harness.json').checks.map((c) => c.name);
  assert.ok(names.includes('types-nextjs'));
});

test('the folder gets its own libraries rule', () => {
  const dir = project();
  run(dir, answers());
  const folderRule = read(dir, '.claude/rules/harness/nextjs/libraries.md');
  assert.ok(folderRule.includes('In this app, these choices win over `libraries.md` for the same job.'));
  assert.ok(folderRule.includes('"apps/reports/**"'));
  assert.match(folderRule, /^## .*[Cc]omponents/m);
  const rootRule = read(dir, '.claude/rules/harness/libraries.md');
  assert.doesNotMatch(rootRule, /^## .*[Cc]omponents/m);
  assert.match(rootRule, /^## HTTP/m);
});

test('root ignore lines appear only with a folder', () => {
  const dir = project();
  run(dir, answers());
  assert.ok(json(dir, '.oxlintrc.json').ignorePatterns.includes('apps/reports'));
  assert.ok(json(dir, 'knip.json').ignore.includes('apps/reports/**'));
  assert.match(read(dir, 'vitest.config.mts'), /"apps\/reports"/);
  assert.match(read(dir, '.prettierignore'), /^apps\/reports\/\.next$/m);
  assert.match(read(dir, '.prettierignore'), /^apps\/reports\/next-env\.d\.ts$/m);
  const plain = makeProject({ 'package.json': NODE_PKG });
  run(plain, { stacks: ['node'], modules: ['core', 'oxlint', 'knip', 'prettier', 'vitest'] });
  for (const file of ['.oxlintrc.json', 'knip.json', 'vitest.config.mts', '.prettierignore']) if (existsSync(join(plain, file))) assert.doesNotMatch(read(plain, file), /apps\/reports/);
});

test('the root file checks skip the folder, which has its own', () => {
  const dir = project();
  run(dir, answers());
  const checks = json(dir, '.claude/harness.json').fileChecks;
  assert.deepEqual(checks.find((c) => c.name === 'lint').exclude, ['apps/reports/']);
  assert.ok(checks.find((c) => c.name === 'lint-nextjs').paths.includes('apps/reports/'));
  assert.equal(checks.find((c) => c.name === 'format').exclude, undefined);
});

test('ci with a folder app prints the CI note', () => {
  const note = 'harness: CI does not run the checks of apps/reports yet';
  const dir = project();
  const r = apply(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'ci'] }));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.split(note).length - 1, 1);
  const plain = makeProject({ 'package.json': NODE_PKG });
  const p = apply(plain, { stacks: ['node'], modules: ['core', 'oxlint', 'ci'] });
  assert.equal(p.status, 0, p.stderr);
  assert.ok(!p.stdout.includes('CI does not run the checks'));
});

test('a folder app needs node at the root', () => {
  const dir = makeProject({ 'pyproject.toml': PYPROJECT, 'apps/reports/package.json': FOLDER_PKG });
  const r = apply(dir, { stacks: ['python', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: ['core', 'ruff'] });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /a folder app needs node at the root/);
  assert.equal(existsSync(join(dir, '.claude/harness.json')), false);
});

test('the folder app keeps its own linter, eslint, while the root keeps oxlint', () => {
  const dir = project();
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'eslint'] }));
  assert.match(json(dir, 'package.json').scripts.lint, /^oxlint/);
  assert.match(json(dir, 'apps/reports/package.json').scripts.lint, /^eslint/);
  assert.ok(existsSync(join(dir, 'apps/reports/eslint.config.mjs')));
  assert.equal(existsSync(join(dir, 'eslint.config.mjs')), false);
  assert.ok(json(dir, '.claude/harness.json').modules.includes('eslint'));
  run(dir, {});
});

test('the root env-sync leaves the folder to its own env-sync', () => {
  const dir = makeProject({
    'package.json': NODE_PKG,
    'pyproject.toml': PYPROJECT,
    'apps/reports/package.json': FOLDER_PKG,
    'apps/reports/app/page.ts': 'export const key = process.env.REPORTS_KEY;\n',
    'apps/reports/.env.example': 'REPORTS_KEY=\n',
  });
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'env-sync'] }));
  for (const cwd of [dir, join(dir, 'apps/reports')]) {
    const r = spawnSync('bash', ['.claude/checks/env-sync.sh'], { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const plain = makeProject({ 'package.json': NODE_PKG });
  run(plain, { stacks: ['node'], modules: ['core', 'oxlint', 'env-sync'] });
  assert.doesNotMatch(read(plain, '.claude/checks/env-sync.sh'), /:\(exclude\)/);
});

test('a root Next.js project gets no folder pointer in the sqlite rule, a folder project does', () => {
  const plain = makeProject({ 'package.json': NEXT_PKG, 'lib/db.ts': SQLITE_IMPORT });
  run(plain, { stacks: ['nextjs'], modules: ['core', 'eslint', 'sqlite'] });
  assert.doesNotMatch(read(plain, '.claude/rules/harness/sqlite-node.md'), /Next\.js app in a folder/);
  const dir = makeProject({ 'package.json': NODE_PKG, 'pyproject.toml': PYPROJECT, 'apps/reports/package.json': FOLDER_PKG, 'server.mjs': SQLITE_IMPORT, 'apps/reports/lib/db.ts': SQLITE_IMPORT });
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'sqlite'] }));
  assert.match(read(dir, '.claude/rules/harness/sqlite-node.md'), /Next\.js app in a folder/);
  assert.doesNotMatch(read(dir, '.claude/rules/harness/nextjs/sqlite-node.md'), /Next\.js app in a folder/);
  run(dir, {});
});

test('the folder gets the .npmrc supply-chain guard', () => {
  const dir = project();
  run(dir, answers());
  assert.equal(read(dir, 'apps/reports/.npmrc'), read(dir, '.npmrc'));
});

test('next-docs in the folder: harness.md imports the folder AGENTS.md', () => {
  const dir = project();
  mkdirSync(join(dir, 'apps/reports/node_modules/next/dist/docs'), { recursive: true });
  writeFileSync(join(dir, 'apps/reports/node_modules/next/dist/docs/index.md'), '# docs\n');
  run(dir, answers());
  assert.ok(existsSync(join(dir, 'apps/reports/AGENTS.md')));
  assert.match(read(dir, '.claude/rules/harness/harness.md'), /^@\.\.\/\.\.\/\.\.\/apps\/reports\/AGENTS\.md$/m);
  // Claude Code reads agents from the root, so the folder app's agent goes there.
  assert.ok(existsSync(join(dir, '.claude/agents/next-debugger.md')));
  assert.equal(existsSync(join(dir, 'apps/reports/.claude/agents')), false);
});

test('dependabot updates the folder app packages', () => {
  const dir = project();
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'dependency-updates'] }));
  const text = read(dir, '.github/dependabot.yml');
  assert.match(text, /package-ecosystem: npm\n {4}directories:\n {6}- \/\n {6}- \/apps\/reports\n/);
  assert.match(text, /package-ecosystem: github-actions\n {4}directory: \/\n/);
  const plain = makeProject({ 'package.json': NODE_PKG });
  run(plain, { stacks: ['node'], modules: ['core', 'oxlint', 'dependency-updates'] });
  assert.doesNotMatch(read(plain, '.github/dependabot.yml'), /directories:/);
});

test('root node rules point to the folder app only when there is one', () => {
  const rules = ['tests-unit.md', 'structure-node.md', 'security-node.md'];
  const modules = ['core', 'oxlint', 'vitest', 'security'];
  const plain = makeProject({ 'package.json': NODE_PKG });
  run(plain, { stacks: ['node'], modules });
  for (const rule of rules) assert.doesNotMatch(read(plain, `.claude/rules/harness/${rule}`), /Next\.js app in a folder/, rule);
  const dir = project();
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'security'] }));
  for (const rule of rules) assert.equal(read(dir, `.claude/rules/harness/${rule}`).split('Next.js app in a folder').length - 1, 1, rule);
  run(dir, {});
});

test('the folder app git hooks are executable', () => {
  const dir = project();
  run(dir, answers('apps/reports', { modules: [...ALL_FOLDER, 'playwright'] }));
  const verify = join(dir, 'apps/reports/.githooks/verify.sh');
  assert.ok(existsSync(verify));
  assert.ok(statSync(verify).mode & 0o100);
});
