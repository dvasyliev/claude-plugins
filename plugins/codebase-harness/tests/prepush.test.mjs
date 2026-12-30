// The pre-push dispatcher: runs .githooks/pre-push.d/* in name order, then pre-push.local.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_FOLDER, FOLDER_PKG, apply, cleanEnv, makeProject } from './helpers.mjs';

const OLD_HOOK = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'old-pre-push'), 'utf8');
const REFS = 'refs/heads/main aaaa refs/heads/main bbbb';

// A react project with playwright applied; `verify` appends to verify.log.
function setup() {
  const dir = makeProject({
    'package.json': '{"name":"smoke","private":true,"scripts":{"dev":"vite","verify":"echo verify >> verify.log"},"dependencies":{"react":"19.2.0","react-dom":"19.2.0"},"devDependencies":{"vite":"7.0.0"}}',
  });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  // apply.mjs may overwrite the verify script with its own; set it back to the fake.
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  pkg.scripts.verify = 'echo verify >> verify.log';
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  return dir;
}

// A step that logs its name and the stdin it got.
function addStep(dir, path, { exec = true, exit = 0 } = {}) {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/sh\necho "${path} $(cat)" >> "${dir}/steps.log"\nexit ${exit}\n`);
  if (exec) chmodSync(file, 0o755);
}

function push(dir, env = {}) {
  const r = spawnSync('sh', ['.githooks/pre-push', 'origin', 'url'], { cwd: dir, input: REFS + '\n', encoding: 'utf8', env: cleanEnv(env) });
  let log = '';
  try { log = readFileSync(join(dir, 'steps.log'), 'utf8'); } catch {}
  let verify = '';
  try { verify = readFileSync(join(dir, 'verify.log'), 'utf8'); } catch {}
  return { ...r, log: log.trim().split('\n').filter(Boolean), verify };
}

test('dispatcher runs pre-push.d steps in name order with the refs, then pre-push.local', () => {
  const dir = setup();
  addStep(dir, '.githooks/pre-push.d/b');
  addStep(dir, '.githooks/pre-push.d/a');
  addStep(dir, '.githooks/pre-push.local');
  const r = push(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.log, [`.githooks/pre-push.d/a ${REFS}`, `.githooks/pre-push.d/b ${REFS}`, `.githooks/pre-push.local ${REFS}`]);
  assert.equal(r.verify, 'verify\n');
});

test('playwright sorts after a and b and before pre-push.local', () => {
  const dir = setup();
  // Make the order visible: a step after "playwright" in name order, and verify logs into the same file.
  addStep(dir, '.githooks/pre-push.d/a');
  addStep(dir, '.githooks/pre-push.d/z');
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  pkg.scripts.verify = `echo playwright >> ${dir}/steps.log`;
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  addStep(dir, '.githooks/pre-push.local');
  const r = push(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.log.map((l) => l.split(' ')[0]), ['.githooks/pre-push.d/a', 'playwright', '.githooks/pre-push.d/z', '.githooks/pre-push.local']);
});

test('a failing step stops the push and later steps do not run', () => {
  const dir = setup();
  addStep(dir, '.githooks/pre-push.d/a', { exit: 1 });
  addStep(dir, '.githooks/pre-push.local');
  const r = push(dir);
  assert.notEqual(r.status, 0);
  assert.deepEqual(r.log, [`.githooks/pre-push.d/a ${REFS}`]);
  assert.equal(r.verify, '');
});

test('a non-executable file in pre-push.d is skipped', () => {
  const dir = setup();
  addStep(dir, '.githooks/pre-push.d/a', { exec: false });
  const r = push(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.log, []);
  assert.equal(r.verify, 'verify\n');
});

test('SKIP_VERIFY=1 skips the tests but not the other steps', () => {
  const dir = setup();
  addStep(dir, '.githooks/pre-push.d/a');
  addStep(dir, '.githooks/pre-push.local');
  const r = push(dir, { SKIP_VERIFY: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.log, [`.githooks/pre-push.d/a ${REFS}`, `.githooks/pre-push.local ${REFS}`]);
  assert.equal(r.verify, '');
});

test('an edited old pre-push conflicts instead of being overwritten', () => {
  const dir = setup();
  // Simulate a project installed with the old hook: its text is the file and the base, plus a user edit.
  const hook = join(dir, '.githooks', 'pre-push');
  const harness = join(dir, '.claude', 'harness.json');
  const json = JSON.parse(readFileSync(harness, 'utf8'));
  json.base['.githooks/pre-push'] = OLD_HOOK;
  writeFileSync(harness, JSON.stringify(json, null, 2) + '\n');
  // The edit is inside the logic that moved, so the harness version cannot be merged in cleanly.
  writeFileSync(hook, OLD_HOOK.replace('running npm run verify', 'running my own verify'));
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(hook, 'utf8'), /<<<<<<< project/);
});

test('an unedited old pre-push is replaced by the dispatcher', () => {
  const dir = setup();
  const hook = join(dir, '.githooks', 'pre-push');
  const harness = join(dir, '.claude', 'harness.json');
  const json = JSON.parse(readFileSync(harness, 'utf8'));
  json.base['.githooks/pre-push'] = OLD_HOOK;
  writeFileSync(harness, JSON.stringify(json, null, 2) + '\n');
  writeFileSync(hook, OLD_HOOK);
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  const dispatcher = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'modules', 'web', 'playwright', 'all', '.githooks', 'pre-push'), 'utf8');
  assert.equal(readFileSync(hook, 'utf8'), dispatcher);
});

test('a release commit on top of the code that passed skips the tests; other changed code runs them', () => {
  const dir = setup();
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const commit = (subject) => {
    writeFileSync(join(dir, 'CHANGELOG.md'), `${subject}\n`);
    git('add', 'CHANGELOG.md');
    git('commit', '-q', '--no-verify', '-m', subject);
    return git('rev-parse', 'HEAD');
  };
  const pushSha = (sha) => {
    rmSync(join(dir, 'verify.log'), { force: true });
    const r = spawnSync('sh', ['.githooks/pre-push', 'origin', 'url'], { cwd: dir, input: `refs/heads/main ${sha} refs/heads/main ${'0'.repeat(40)}\n`, encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, r.stderr);
    return existsSync(join(dir, 'verify.log'));
  };
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'feat: app');
  writeFileSync(join(git('rev-parse', '--git-dir').replace(/^(?!\/)/, `${dir}/`), 'e2e-green'), git('rev-parse', 'HEAD^{tree}') + '\n');
  assert.equal(pushSha(commit('chore: release v1.1.0')), false);
  assert.equal(pushSha(commit('chore(app): release v1.1.1')), true, 'its parent is not the code that passed');
  assert.equal(pushSha(commit('fix: other')), true);
});

for (const e2eOn of ['ci', 'ci-weekly']) test(`e2eOn ${e2eOn} runs only the test files changed since the remote commit`, () => {
  const dir = setup();
  const harness = join(dir, '.claude', 'harness.json');
  const json = JSON.parse(readFileSync(harness, 'utf8'));
  json.e2eOn = e2eOn;
  writeFileSync(harness, JSON.stringify(json, null, 2) + '\n');
  // A fake verify.sh that logs its arguments.
  writeFileSync(join(dir, '.githooks', 'verify.sh'), `#!/bin/sh\necho "$@" >> "${dir}/verify.log"\n`);
  const git = (...args) => spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8', env: cleanEnv() }).stdout.trim();
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'feat: app');
  const remote = git('rev-parse', 'HEAD');
  const r = spawnSync('sh', ['.githooks/pre-push', 'origin', 'url'], { cwd: dir, input: `refs/heads/main ${'a'.repeat(40)} refs/heads/main ${remote}\n`, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, 'verify.log'), 'utf8'), `--only-changed=${remote} --pass-with-no-tests\n`);
});

test('full-tests runs in full each check the Stop hook runs in part, and a failure stops the push', () => {
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "smoke"\nversion = "0.1.0"\n' });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'pytest'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, '.githooks/pre-push.d/full-tests')));
  const harness = (checks) => writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify({ checks }));
  harness([
    { name: 'lint', command: 'echo lint >> steps.log' },
    { name: 'pytest', command: 'echo full >> steps.log', turnCommand: 'echo changed >> steps.log' },
  ]);
  const ok = push(dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(ok.log, ['full']);
  harness([{ name: 'pytest', command: 'false', turnCommand: 'true' }]);
  assert.notEqual(push(dir).status, 0);
  assert.equal(push(dir, { SKIP_VERIFY: '1' }).status, 0);
});

// Holds a free port busy until the returned function is called.
async function listen() {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { port: server.address().port, close: () => new Promise((r) => server.close(r)) };
}

function pushAsync(dir, env) {
  return new Promise((resolve) => {
    const child = spawn('sh', ['.githooks/pre-push', 'origin', 'url'], { cwd: dir, env: cleanEnv(env) });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.stdin.end(REFS + '\n');
    child.on('close', (status) => resolve({ status, stderr, verify: existsSync(join(dir, 'verify.log')) }));
  });
}

test('playwright waits while an end-to-end port is busy, then runs the tests once', async () => {
  const dir = setup();
  const busy = await listen();
  writeFileSync(join(dir, 'playwright.config.ts'), `const FAKE = "http://localhost:${busy.port}";\n`);
  const run = pushAsync(dir, { E2E_PORT_WAIT_SECONDS: '30', E2E_PORT_POLL_SECONDS: '1' });
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal(existsSync(join(dir, 'verify.log')), false, 'must not run while the port is busy');
  await busy.close();
  const r = await run;
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, new RegExp(`end-to-end ports ${busy.port} busy`));
  assert.equal(readFileSync(join(dir, 'verify.log'), 'utf8'), 'verify\n');
});

test('playwright fails when an end-to-end port stays busy past the limit', async () => {
  const dir = setup();
  const busy = await listen();
  writeFileSync(join(dir, 'playwright.config.ts'), `const FAKE = "http://localhost:${busy.port}";\n`);
  const r = await pushAsync(dir, { E2E_PORT_WAIT_SECONDS: '2', E2E_PORT_POLL_SECONDS: '1' });
  await busy.close();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /still busy after 2s/);
  assert.equal(r.verify, false);
});

test('the root e2e step runs the folder app', () => {
  const dir = makeProject({
    'package.json': '{"name":"smoke","private":true,"type":"module"}',
    'pyproject.toml': '[project]\nname = "smoke"\nversion = "0.0.1"\n',
    'apps/reports/package.json': FOLDER_PKG,
  });
  const r = apply(dir, { stacks: ['node', 'python', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: [...ALL_FOLDER, 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  const step = readFileSync(join(dir, '.githooks/pre-push.d/playwright'), 'utf8');
  assert.ok(step.includes('npm --prefix apps/reports run -s verify'));
  assert.ok(step.includes('apps/reports/playwright.config.mjs 2>/dev/null'));
  assert.ok(step.includes('.claude/harness.json'));
});
