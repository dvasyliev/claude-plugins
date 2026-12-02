// The electron add-on stack: its scripts, checks and packages go to the `desktop` npm workspace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyFrom, cleanEnv, makeProject, snapshot } from './helpers.mjs';

// Until the plugin has its electron modules, a copy of it gets the electron stack and a stub module, `electron-x`.
function pluginWithElectron() {
  const copy = mkdtempSync(join(tmpdir(), 'harness-plugin-'));
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const name of ['modules', 'modules.json', 'tasks', '.claude-plugin']) cpSync(join(plugin, name), join(copy, name), { recursive: true });
  const catalog = JSON.parse(readFileSync(join(copy, 'modules.json'), 'utf8'));
  catalog.stacks.electron = { description: 'Electron desktop app (in desktop/)', language: 'js', addon: true, package: 'desktop', srcDirs: ['desktop/src'], detect: { files: ['desktop/package.json'] } };
  catalog.groups.electron = { description: 'Electron desktop app', stacks: ['electron'] };
  catalog.modules['electron-x'] = {
    description: 'Test module for the electron stack.',
    group: 'electron',
    category: 'testing',
    required: true,
    by: {
      electron: {
        scripts: {
          test: { command: 'vitest run', description: 'desktop unit tests' },
          lint: { command: 'oxlint --deny-warnings', description: 'desktop oxlint' },
          'lint:file': { command: 'oxlint --deny-warnings --no-error-on-unmatched-pattern', description: 'desktop oxlint on one file' },
          'app:dev': { command: 'npm run -w desktop dev', description: 'the desktop app in dev mode', root: true },
          dev: { command: 'electron-vite dev', description: 'desktop dev server' },
        },
        checks: [
          { name: 'test-desktop', script: 'test' },
          { name: 'lint-desktop', script: 'lint' },
        ],
        fileChecks: [{ name: 'lint-desktop', script: 'lint:file', extensions: ['ts', 'tsx'], blocking: true }],
        devDependencies: ['vitest'],
      },
    },
  };
  writeFileSync(join(copy, 'modules.json'), JSON.stringify(catalog, null, 2));
  return join(copy, 'tasks', 'apply.mjs');
}

const APPLY = pluginWithElectron();
const run = (dir, answers) => applyFrom(APPLY, dir, answers);
const ANSWERS = { stacks: ['node', 'electron'], modules: ['core', 'tsc', 'prettier', 'oxlint', 'vitest', 'electron-x'] };
const PROJECT = { 'package.json': '{"name":"bot","private":true,"type":"module"}', 'tsconfig.json': '{"include":["src"]}' };
const json = (dir, path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const gitStatus = (dir) => spawnSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8', env: cleanEnv() }).stdout;

test('node + electron: workspace, desktop package and routed scripts', () => {
  const dir = makeProject(PROJECT);
  const r = run(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  const root = json(dir, 'package.json');
  assert.deepEqual(root.workspaces, ['desktop']);
  assert.equal(root.scripts['app:dev'], 'npm run -w desktop dev');
  assert.equal(root.scripts.test, 'vitest run --passWithNoTests');
  assert.equal(root.scripts.dev, undefined);
  const desktop = json(dir, 'desktop/package.json');
  assert.equal(desktop.name, 'bot-desktop');
  assert.equal(desktop.productName, 'bot');
  assert.equal(desktop.main, 'out/main/index.js');
  assert.equal(desktop.private, true);
  assert.equal(desktop.scripts.test, 'vitest run');
  assert.equal(desktop.scripts.dev, 'electron-vite dev');
  assert.equal(desktop.scripts['app:dev'], undefined);
});

test('node + electron: checks run in the workspace, file checks only on its files', () => {
  const dir = makeProject(PROJECT);
  assert.equal(run(dir, ANSWERS).status, 0);
  const harness = json(dir, '.claude/harness.json');
  const check = (name) => harness.checks.find((c) => c.name === name);
  assert.equal(check('test-desktop').command, 'npm run -s -w desktop test');
  assert.equal(check('lint-desktop').command, 'npm run -s -w desktop lint');
  assert.equal(check('test').command, 'npm run -s test');
  const fileCheck = (name) => harness.fileChecks.find((c) => c.name === name);
  assert.deepEqual(fileCheck('lint-desktop'), { name: 'lint-desktop', command: 'npm run -s -w desktop lint:file --', extensions: ['ts', 'tsx'], blocking: true, paths: ['desktop/'] });
  assert.equal(fileCheck('lint').command, 'npm run -s lint:file --');
  assert.equal(fileCheck('lint').paths, undefined);
});

test('harness.md lists desktop scripts with -w desktop', () => {
  const dir = makeProject(PROJECT);
  assert.equal(run(dir, ANSWERS).status, 0);
  const md = readFileSync(join(dir, '.claude/rules/harness.md'), 'utf8');
  assert.match(md, /^npm run test +# all unit tests/m);
  assert.match(md, /^npm run app:dev +# the desktop app in dev mode$/m);
  assert.match(md, /^npm run -w desktop test +# desktop unit tests$/m);
  assert.match(md, /^npm run -w desktop lint:file +# desktop oxlint on one file$/m);
  assert.doesNotMatch(md, /^npm run -w desktop app:dev/m);
});

test('an existing desktop/package.json keeps its values and scripts', () => {
  const own = { name: 'my-desktop', productName: 'My App', version: '2.0.0', main: 'dist/main.js', scripts: { start: 'electron .', test: 'jest' } };
  const dir = makeProject({ ...PROJECT, 'desktop/package.json': JSON.stringify(own) });
  const r = run(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  const desktop = json(dir, 'desktop/package.json');
  assert.equal(desktop.name, 'my-desktop');
  assert.equal(desktop.productName, 'My App');
  assert.equal(desktop.version, '2.0.0');
  assert.equal(desktop.main, 'dist/main.js');
  assert.equal(desktop.scripts.start, 'electron .');
  assert.equal(desktop.scripts.test, 'jest');
  assert.equal(desktop.scripts.lint, 'oxlint --deny-warnings');
  assert.match(r.stdout, /desktop\/package\.json: the project's scripts\.test stays "jest"/);
});

test('a second run changes nothing', () => {
  const dir = makeProject(PROJECT);
  assert.equal(run(dir, ANSWERS).status, 0);
  const first = snapshot(dir);
  const r = run(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(snapshot(dir), first);
});

test('removing electron takes back its scripts and the workspace', () => {
  const dir = makeProject(PROJECT);
  assert.equal(run(dir, ANSWERS).status, 0);
  const r = run(dir, { stacks: ['node'] });
  assert.equal(r.status, 0, r.stderr);
  const root = json(dir, 'package.json');
  assert.equal(root.workspaces, undefined);
  assert.deepEqual(Object.keys(root.scripts).filter((name) => name.startsWith('app:')), []);
  assert.equal(root.scripts.test, 'vitest run --passWithNoTests');
  const desktop = json(dir, 'desktop/package.json');
  assert.equal(desktop.scripts, undefined);
  assert.equal(desktop.name, 'bot-desktop');
  const harness = json(dir, '.claude/harness.json');
  assert.ok(!harness.checks.some((c) => c.name.endsWith('-desktop')));
  assert.ok(!('desktop/package.json' in harness.merged));
});

test('electron alone fails', () => {
  const dir = makeProject(PROJECT);
  const r = run(dir, { stacks: ['electron'], modules: ['core', 'electron-x'] });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /needs a js stack/);
  assert.equal(gitStatus(dir), '');
});

test('electron on pnpm fails', () => {
  const dir = makeProject({ ...PROJECT, 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n" });
  const r = run(dir, ANSWERS);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /the electron stack needs npm in v1 \(pnpm is not supported yet\)/);
  assert.equal(gitStatus(dir), '');
  assert.ok(!existsSync(join(dir, 'desktop')));
});
