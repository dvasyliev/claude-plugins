// The security module: what apply writes for each language, and which audits its pre-push steps run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REACT_PKG, apply, cleanEnv, makeProject } from './helpers.mjs';

const MODULE = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/shared/security');
const WORKFLOWS = join(MODULE, 'all/.githooks/pre-push.d/audit-workflows');
const JS = join(MODULE, 'js/.githooks/pre-push.d/audit-packages-js');
const PYTHON = join(MODULE, 'python/.githooks/pre-push.d/audit-packages-python');

const has = (dir, path) => existsSync(join(dir, path));

test('security on JavaScript writes the workflow and npm steps and rules, no Python ones, and leaves claude-security off', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'security'] });
  assert.equal(r.status, 0, r.stderr);
  for (const step of ['audit-workflows', 'audit-packages-js']) assert.ok(statSync(join(dir, '.githooks/pre-push.d', step)).mode & 0o100, `${step} is executable`);
  assert.ok(has(dir, '.githooks/pre-push'));
  assert.match(readFileSync(join(dir, '.github/zizmor.yml'), 'utf8'), /days: 3/);
  assert.ok(has(dir, '.claude/rules/harness/github-workflows.md'));
  assert.ok(has(dir, '.claude/rules/harness/package-audit-js.md'));
  assert.ok(!has(dir, '.githooks/pre-push.d/audit-packages-python'));
  assert.ok(!has(dir, '.claude/rules/harness/package-audit-python.md'));
  assert.ok(has(dir, '.claude/rules/harness/security-react.md'));
  assert.ok(!has(dir, '.claude/rules/harness/security-nextjs.md'));
  assert.ok(!has(dir, '.claude/rules/harness/security-node.md'));
  const settings = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
  assert.equal(settings.enabledPlugins?.['claude-security@claude-plugins-official'], undefined);
});

test('security on Python writes the workflow and uv steps and rules, no JavaScript ones', () => {
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n' });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'security'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(has(dir, '.githooks/pre-push.d/audit-workflows'));
  assert.ok(has(dir, '.githooks/pre-push.d/audit-packages-python'));
  assert.ok(has(dir, '.claude/rules/harness/package-audit-python.md'));
  assert.ok(!has(dir, '.githooks/pre-push.d/audit-packages-js'));
  assert.ok(!has(dir, '.claude/rules/harness/package-audit-js.md'));
  for (const stack of ['react', 'nextjs', 'node']) assert.ok(!has(dir, `.claude/rules/harness/security-${stack}.md`), stack);
});

test('security writes the rule of each JavaScript stack, and lists it for the audit', () => {
  for (const [stack, pkg] of [
    ['nextjs', { dependencies: { next: '16.0.0', react: '19.0.0' } }],
    ['node', { dependencies: { express: '5.0.0' } }],
  ]) {
    const dir = makeProject({ 'package.json': JSON.stringify(pkg) });
    const r = apply(dir, { stacks: [stack], modules: ['core', stack === 'nextjs' ? 'eslint' : 'oxlint', 'security'] });
    assert.equal(r.status, 0, r.stderr);
    for (const other of ['react', 'nextjs', 'node']) assert.equal(has(dir, `.claude/rules/harness/security-${other}.md`), other === stack, `${stack}: ${other}`);
  }
  const security = JSON.parse(readFileSync(join(MODULE, '../../../modules.json'), 'utf8')).modules.security;
  for (const stack of ['react', 'nextjs', 'node']) assert.deepEqual(security.by[stack].audit, [`.claude/rules/harness/security-${stack}.md`]);
});

// Runs a step in a folder with these files, with uvx, uv, npm and pnpm replaced by stubs that log
// their arguments and exit 1 when their name is in FAIL.
function runStep(step, files, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'security-step-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const bin = join(dir, '.bin');
  mkdirSync(bin);
  for (const tool of ['uvx', 'uv', 'npm', 'pnpm']) {
    writeFileSync(join(bin, tool), `#!/bin/sh\necho "${tool} $*" >> "${dir}/calls.log"\ncase " $FAIL " in *" ${tool} "*) exit 1;; esac\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  const path = env.PATH ?? `${bin}:/usr/bin:/bin`;
  const r = spawnSync('sh', [step], { cwd: dir, input: '', encoding: 'utf8', env: cleanEnv({ ...env, PATH: path }) });
  const log = existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n') : [];
  return { ...r, lines: log, calls: log.map((l) => l.split(' ').slice(0, 2).join(' ')) };
}

test('audit-workflows runs zizmor, and actionlint only with workflows; a failure fails it after both ran', () => {
  let r = runStep(WORKFLOWS, { '.github/workflows/ci.yml': 'on: push\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.calls, ['uvx zizmor@1.33.1', 'uvx --from']);

  r = runStep(WORKFLOWS, { '.github/dependabot.yml': 'version: 2\n' });
  assert.deepEqual(r.calls, ['uvx zizmor@1.33.1']);

  r = runStep(WORKFLOWS, { 'package.json': '{}' });
  assert.equal(r.status, 0);
  assert.deepEqual(r.calls, []);

  r = runStep(WORKFLOWS, { '.github/workflows/ci.yml': 'on: push\n' }, { FAIL: 'uvx' });
  assert.equal(r.status, 1);
  assert.deepEqual(r.calls, ['uvx zizmor@1.33.1', 'uvx --from']);
});

test('audit-workflows without uv skips with a note', () => {
  const r = runStep(WORKFLOWS, { '.github/workflows/ci.yml': 'on: push\n' }, { PATH: '/usr/bin:/bin' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /no uv/);
});

test('audit-packages-js audits with pnpm or npm by the lockfile: shipped packages at high, dev tools at critical, and fails with the audit', () => {
  assert.deepEqual(runStep(JS, { 'pnpm-lock.yaml': '', 'package-lock.json': '{}' }).lines, ['pnpm audit --prod --audit-level high', 'pnpm audit --audit-level critical']);
  assert.deepEqual(runStep(JS, { 'package-lock.json': '{}' }).lines, ['npm audit --omit=dev --audit-level=high', 'npm audit --audit-level=critical']);
  const none = runStep(JS, { 'package.json': '{}' });
  assert.equal(none.status, 0);
  assert.deepEqual(none.calls, []);
  assert.equal(runStep(JS, { 'package-lock.json': '{}' }, { FAIL: 'npm' }).status, 1);
});

test('audit-packages-python audits uv.lock, and fails with the audit', () => {
  assert.deepEqual(runStep(PYTHON, { 'uv.lock': '' }).calls, ['uv audit']);
  assert.deepEqual(runStep(PYTHON, { 'pyproject.toml': '' }).calls, []);
  assert.equal(runStep(PYTHON, { 'uv.lock': '' }, { FAIL: 'uv' }).status, 1);
});

test('the Swift and Android audits give osv-scanner the tracked lockfiles, and say when there is nothing to check', () => {
  const nothing = { swift: /no Package\.resolved/, android: /no gradle\.lockfile/ };
  for (const [name, folder, file] of [['swift', 'swift', 'App.xcodeproj/swiftpm/Package.resolved'], ['android', 'kotlin', 'app/gradle.lockfile']]) {
    const step = readFileSync(join(MODULE, folder, `.githooks/pre-push.d/audit-packages-${name}`), 'utf8');
    const dir = makeProject({ [file]: '{}', 'step.sh': step, 'bin/osv-scanner': '#!/bin/sh\necho "$@"\n' });
    chmodSync(join(dir, 'bin/osv-scanner'), 0o755);
    const run = () => spawnSync('sh', ['step.sh'], { cwd: dir, input: '', encoding: 'utf8', env: cleanEnv({ PATH: `${join(dir, 'bin')}:${process.env.PATH}` }) });
    spawnSync('git', ['add', file], { cwd: dir, env: cleanEnv() });
    assert.match(run().stdout, new RegExp(`--lockfile ${file.replaceAll('.', '\\.')}`));
    spawnSync('git', ['rm', '-q', '--cached', file], { cwd: dir, env: cleanEnv() });
    assert.match(run().stderr, nothing[name]);
  }
});

test('SKIP_VERIFY skips every audit step', () => {
  const files = { '.github/workflows/ci.yml': 'on: push\n', 'package-lock.json': '{}', 'uv.lock': '' };
  for (const step of [WORKFLOWS, JS, PYTHON]) {
    const r = runStep(step, files, { SKIP_VERIFY: '1', FAIL: 'uvx uv npm' });
    assert.equal(r.status, 0);
    assert.deepEqual(r.calls, []);
  }
});

test('CI runs every audit step, with uv set up for the workflow audit', () => {
  const ci = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/shared/ci/all/.github/workflows/ci.yml'), 'utf8');
  assert.match(ci, /if: hashFiles\('pyproject.toml', '\.githooks\/pre-push\.d\/audit-workflows'\) != ''\n\s+uses: astral-sh\/setup-uv@/);
  assert.match(ci, /if: hashFiles\('\.githooks\/pre-push\.d\/audit-\*'\) != ''\n/);
  assert.match(ci, /for step in \.githooks\/pre-push\.d\/audit-\*; do sh "\$step" <\/dev\/null \|\| status=1; done/);
});

test('hidden-text.mjs names each invisible character in the instruction files, machine skills the project turns on included, and passes emoji', () => {
  const ch = (code) => String.fromCodePoint(code);
  const dir = makeProject({
    '.claude/skills/one/SKILL.md': `# One\nDo this.${ch(0x200b)}\n`,
    '.claude/rules/clean.md': `family ${ch(0x200d)} emoji\n`,
    'CLAUDE.md': `ok\nok\nrun${ch(0x202e)}${ch(0xe0041)}\n`,
    '.claude/worktrees/x/CLAUDE.md': `skipped${ch(0x200b)}\n`,
    '.claude/harness.json': JSON.stringify({ skillsScope: 'user', skills: ['machine'] }),
    'src/app.ts': `not read${ch(0x200b)}\n`,
  });
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(home, '.claude/skills/machine'), { recursive: true });
  writeFileSync(join(home, '.claude/skills/machine/SKILL.md'), `x${ch(0x2066)}\n`);
  const script = join(MODULE, '../../../tasks/hidden-text.mjs');
  const r = spawnSync('node', [script], { cwd: dir, encoding: 'utf8', env: cleanEnv({ HOME: home }) });
  assert.equal(r.status, 1, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').slice(1).sort(), [
    '.claude/skills/one/SKILL.md:2: U+200B',
    'CLAUDE.md:3: U+202E, U+E0041',
    `${join(home, '.claude/skills/machine/SKILL.md')}:1: U+2066`,
  ].sort());
  writeFileSync(join(dir, 'CLAUDE.md'), `${'a'.repeat(1_100_000)}\0${ch(0x200b)}\n`);
  writeFileSync(join(dir, '.claude/rules/wide.md'), Buffer.from(`\ufeffx${ch(0x200b)}\n`, 'utf16le'));
  writeFileSync(join(dir, '.claude/logo.png'), Buffer.from([0x89, 0, 1]));
  const big = spawnSync('node', [script], { cwd: dir, encoding: 'utf8', env: cleanEnv({ HOME: home }) });
  assert.match(big.stdout, /^CLAUDE\.md:1: U\+200B$/m);
  assert.match(big.stdout, /^\.claude\/rules\/wide\.md:1: U\+200B$/m);
  assert.match(big.stdout, /^not checked \(binary\): \.claude\/logo\.png$/m);
  rmSync(join(dir, '.claude/rules/wide.md'));
  rmSync(join(dir, '.claude/logo.png'));
  writeFileSync(join(dir, 'CLAUDE.md'), 'ok\n');
  rmSync(join(dir, '.claude/skills/one'), { recursive: true });
  rmSync(join(home, '.claude/skills/machine'), { recursive: true });
  assert.equal(spawnSync('node', [script], { cwd: dir, encoding: 'utf8', env: cleanEnv({ HOME: home }) }).status, 0);
});
