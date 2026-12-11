// The electron add-on stack: its files go under desktop/, its scripts, checks and packages to the `desktop` npm workspace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply, cleanEnv, makeProject, snapshot } from './helpers.mjs';

const ANSWERS = { stacks: ['node', 'electron'], modules: ['core', 'tsc', 'prettier', 'oxlint', 'knip', 'vitest', 'electron-vitest'] };
const PROJECT = { 'package.json': '{"name":"bot","private":true,"type":"module"}', 'tsconfig.json': '{"include":["src"]}' };
const json = (dir, path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const rootScripts = (dir) => json(dir, 'package.json').scripts;
const gitStatus = (dir) => spawnSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8', env: cleanEnv() }).stdout;

test('node + electron: workspace, desktop package and routed scripts', () => {
  const dir = makeProject(PROJECT);
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  const root = json(dir, 'package.json');
  assert.deepEqual(root.workspaces, ['desktop']);
  assert.equal(root.scripts['app:dev'], 'npm run -w desktop dev');
  assert.equal(root.scripts['app:dist'], 'npm run -w desktop dist');
  assert.equal(root.scripts.test, 'vitest run --passWithNoTests');
  assert.equal(root.scripts.dev, undefined);
  const desktop = json(dir, 'desktop/package.json');
  assert.equal(desktop.name, 'bot-desktop');
  assert.equal(desktop.productName, 'bot');
  assert.equal(desktop.main, 'out/main/index.js');
  assert.equal(desktop.private, true);
  assert.equal(desktop.scripts.test, 'vitest run --passWithNoTests');
  // Electron 45+ downloads its binary only when asked; electron-vite fails with "Electron uninstall" without it.
  assert.equal(desktop.scripts.dev, 'install-electron && env -u ELECTRON_RUN_AS_NODE electron-vite dev --remoteDebuggingPort 9333');
  assert.equal(desktop.scripts.dist, 'env -u ELECTRON_RUN_AS_NODE electron-vite build && env -u ELECTRON_RUN_AS_NODE electron-builder');
  assert.equal(desktop.scripts['app:dev'], undefined);
});

test('node + electron writes the desktop configs', () => {
  const dir = makeProject(PROJECT);
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  for (const path of [
    'desktop/electron.vite.config.ts',
    'desktop/electron-builder.yml',
    'desktop/tsconfig.json',
    'desktop/tsconfig.node.json',
    'desktop/tsconfig.web.json',
    'desktop/.oxlintrc.json',
    'desktop/vitest.config.mts',
    'desktop/src/main/security.test.ts',
    '.claude/rules/harness/electron.md',
    '.claude/rules/harness/structure-electron.md',
  ])
    assert.ok(existsSync(join(dir, path)), path);
  const oxlint = json(dir, 'desktop/.oxlintrc.json');
  const renderer = oxlint.overrides.find((o) => o.files.includes('src/renderer/**'));
  // Exact module names in `paths`: a bare name in `patterns` would also match the app's own `./utils/path`.
  const [, restricted] = renderer.rules['no-restricted-imports'];
  assert.deepEqual(restricted.paths.map((p) => p.name), ['electron', 'fs', 'path', 'child_process', 'os']);
  assert.deepEqual(restricted.patterns.flatMap((p) => p.group), ['node:*', '**/main/**', '**/preload/**']);
  // The root keeps its own configs.
  assert.notDeepEqual(json(dir, '.oxlintrc.json'), oxlint);
  const gitignore = readFileSync(join(dir, '.gitignore'), 'utf8');
  assert.match(gitignore, /^desktop\/out\/$/m);
  assert.match(gitignore, /^desktop\/dist\/$/m);
  assert.match(gitignore, /^desktop\/\*\.tsbuildinfo$/m);
});

test('node + electron checks', () => {
  const dir = makeProject(PROJECT);
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /choose one linter/);
  const harness = json(dir, '.claude/harness.json');
  const check = (name) => harness.checks.find((c) => c.name === name);
  assert.equal(check('types-desktop').command, 'npm run -s -w desktop typecheck');
  assert.equal(check('lint-desktop').command, 'npm run -s -w desktop lint');
  assert.equal(check('test-desktop').command, 'npm run -s -w desktop test');
  assert.equal(check('test-desktop').turnCommand, 'npm run -s -w desktop test:changed');
  assert.equal(check('types').command, 'npm run -s typecheck');
  assert.equal(check('lint').command, 'npm run -s lint');
  // Without this flag oxlint reads desktop/.oxlintrc.json and lints desktop/ from the root too, whatever the root's `ignorePatterns`.
  assert.equal(rootScripts(dir).lint, 'oxlint --deny-warnings --disable-nested-config');
  assert.equal(rootScripts(dir)['lint:file'], 'oxlint --deny-warnings --disable-nested-config --no-error-on-unmatched-pattern');
  assert.equal(check('test').command, 'npm run -s test');
  assert.equal(check('test').turnCommand, 'npm run -s test:changed');
  assert.equal(check('format').command, 'npm run -s format:check');
  assert.equal(check('format').turnCommand, 'npm run -s format:changed');
  assert.equal(rootScripts(dir)['format:changed'], "bash .claude/hooks/on-changed.sh '*' prettier --check --ignore-unknown --no-error-on-unmatched-pattern");
  assert.ok(existsSync(join(dir, '.claude/hooks/on-changed.sh')));
  const fileCheck = (name) => harness.fileChecks.find((c) => c.name === name);
  assert.deepEqual(fileCheck('lint-desktop'), {
    name: 'lint-desktop',
    command: 'npm run -s -w desktop lint:file --',
    extensions: ['ts', 'tsx', 'mts', 'js', 'jsx', 'mjs'],
    blocking: true,
    paths: ['desktop/'],
  });
  assert.equal(fileCheck('lint').command, 'npm run -s lint:file --');
  assert.equal(fileCheck('lint').paths, undefined);
});

test('harness.md lists desktop scripts with -w desktop', () => {
  const dir = makeProject(PROJECT);
  assert.equal(apply(dir, ANSWERS).status, 0);
  const md = readFileSync(join(dir, '.claude/rules/harness/harness.md'), 'utf8');
  assert.match(md, /^npm run test +# all unit tests/m);
  assert.match(md, /^npm run app:dev +# the desktop app in dev mode/m);
  assert.match(md, /^npm run -w desktop test +# desktop unit tests/m);
  assert.match(md, /^npm run -w desktop lint:file +# desktop oxlint on one file/m);
  assert.doesNotMatch(md, /^npm run -w desktop app:dev/m);
});

test('an existing desktop/package.json keeps its values and scripts', () => {
  const own = { name: 'my-desktop', productName: 'My App', version: '2.0.0', main: 'dist/main.js', scripts: { start: 'electron .', test: 'jest' } };
  const dir = makeProject({ ...PROJECT, 'desktop/package.json': JSON.stringify(own) });
  const r = apply(dir, ANSWERS);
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
  assert.equal(apply(dir, ANSWERS).status, 0);
  const first = snapshot(dir);
  const r = apply(dir, ANSWERS);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(snapshot(dir), first);
});

test('removing electron takes back its scripts and the workspace', () => {
  const dir = makeProject(PROJECT);
  assert.equal(apply(dir, ANSWERS).status, 0);
  const r = apply(dir, { stacks: ['node'] });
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

// Fake `npm`, `npx` and `uv` on PATH log their arguments instead of installing.
function fakeBin() {
  const bin = mkdtempSync(join(tmpdir(), 'harness-bin-'));
  symlinkSync(process.execPath, join(bin, 'node'));
  for (const name of ['npm', 'npx', 'uv']) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "$@" >> "${join(bin, `${name}.log`)}"\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return { PATH: `${bin}:/usr/bin:/bin`, log: (name) => readFileSync(join(bin, `${name}.log`), 'utf8') };
}

test('react-practices on node + electron installs its skills once, shadcn only in a shadcn project', () => {
  const dir = makeProject(PROJECT);
  const bin = fakeBin();
  const r = apply(dir, { ...ANSWERS, modules: [...ANSWERS.modules, 'react-practices'] }, { PATH: bin.PATH, HARNESS_NO_INSTALL: '' });
  assert.equal(r.status, 0, r.stderr);
  const npx = bin.log('npx');
  for (const skill of ['vercel-react-best-practices', 'vercel-composition-patterns', 'web-design-guidelines', 'frontend-design'])
    assert.equal(npx.split('\n').filter((line) => line.includes(`--skill ${skill} `)).length, 1, skill);
  assert.match(npx, /add anthropics\/claude-plugins-official --skill frontend-design /);
  assert.doesNotMatch(npx, /--skill shadcn /);
  assert.ok(!json(dir, '.claude/harness.json').paths.includes('.claude/skills/shadcn'));
  assert.match(npx, /--skill electron /);
  assert.match(bin.log('npm'), /^install --save-dev --save-exact -w desktop .*\belectron\b/m);
  // The rule for outside calls is written for the web stacks' folders, not desktop/.
  assert.ok(!existsSync(join(dir, '.claude/rules/harness/external-requests.md')));
});

test('react-practices installs the shadcn skill with a components.json or a shadcn components answer', () => {
  const shadcn = (project, answers) => {
    const dir = makeProject({ ...PROJECT, ...project });
    const bin = fakeBin();
    const r = apply(dir, { ...ANSWERS, modules: [...ANSWERS.modules, 'react-practices', 'libraries'], ...answers }, { PATH: bin.PATH, HARNESS_NO_INSTALL: '' });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(json(dir, '.claude/harness.json').paths.includes('.claude/skills/shadcn'));
    return bin.log('npx');
  };
  assert.match(shadcn({ 'desktop/components.json': '{}' }, {}), /add shadcn\/ui --skill shadcn /);
  assert.match(shadcn({}, { libraries: { components: 'shadcn/ui' } }), /add shadcn\/ui --skill shadcn /);
});

test('python + electron installs typescript into the desktop workspace', () => {
  // The root `tsc` module needs a root tsconfig.json, so here the desktop `tsc -b` gets its TypeScript only from this install.
  const dir = makeProject({ 'package.json': PROJECT['package.json'], 'pyproject.toml': '[project]\nname = "bot"\n' });
  const bin = fakeBin();
  const r = apply(dir, { stacks: ['python', 'node', 'electron'], modules: ['core', 'ruff', 'oxlint', 'electron-vitest'] }, { PATH: bin.PATH, HARNESS_NO_INSTALL: '' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(bin.log('npm'), /^install --save-dev --save-exact -w desktop .*\btypescript\b/m);
});

const BOT = { 'package.json': PROJECT['package.json'], 'pyproject.toml': '[project]\nname = "bot"\n' };
const BOT_MODULES = ['core', 'ruff', 'oxlint', 'libraries'];

test('libraries on python + node + electron: the React sections too, loaded for desktop/', () => {
  const dir = makeProject(BOT);
  const r = apply(dir, { stacks: ['python', 'node', 'electron'], modules: [...BOT_MODULES, 'electron-vitest'] });
  assert.equal(r.status, 0, r.stderr);
  const rule = readFileSync(join(dir, '.claude/rules/harness/libraries.md'), 'utf8');
  assert.equal(rule.startsWith('---\npaths:\n  - "**/*.{js,mjs,cjs,ts,mts,cts}"\n  - "desktop/**"\n  - "**/*.py"\n---\n'), true);
  for (const heading of ['Components', 'Forms', 'Validation', 'URL state', 'Data', 'Client state', 'Notifications', 'Dates and numbers', 'HTTP', 'Command line'])
    assert.match(rule, new RegExp(`^## ${heading}$`, 'm'), heading);
  assert.match(rule, /In React code, such as a desktop app's window, it means the browser and React\./);
  assert.match(rule, /the preload's function in a desktop window/);
  assert.equal(json(dir, '.claude/harness.json').libraries.components, 'shadcn');
});

test('an update that adds electron asks only the new sections: the old answers stay', () => {
  const dir = makeProject(BOT);
  assert.equal(apply(dir, { stacks: ['python', 'node'], modules: BOT_MODULES, libraries: { 'validation-node': 'valibot' } }).status, 0);
  const r = apply(dir, { stacks: ['python', 'node', 'electron'], modules: [...BOT_MODULES, 'electron-vitest'], libraries: { components: 'radix' } });
  assert.equal(r.status, 0, r.stderr);
  const { libraries } = json(dir, '.claude/harness.json');
  assert.equal(libraries['validation-node'], 'valibot');
  assert.equal(libraries.components, 'radix');
  assert.equal(libraries.forms, 'react-hook-form');
  assert.match(r.stdout, /no answer for forms/);
  assert.doesNotMatch(r.stdout, /no answer for (validation-node|components)\b/);
});

test('electron alone fails', () => {
  const dir = makeProject(PROJECT);
  const r = apply(dir, { stacks: ['electron'], modules: ['core', 'electron-vitest'] });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /needs a js stack/);
  assert.equal(gitStatus(dir), '');
});

test('electron on pnpm fails', () => {
  const dir = makeProject({ ...PROJECT, 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n" });
  const r = apply(dir, ANSWERS);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /the electron stack needs npm in v1 \(pnpm is not supported yet\)/);
  assert.equal(gitStatus(dir), '');
  assert.ok(!existsSync(join(dir, 'desktop')));
});
