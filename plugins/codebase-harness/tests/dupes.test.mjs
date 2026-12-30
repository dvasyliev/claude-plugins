// The dupes module: the script that lists new copied code, and the hook that stops Claude's commit when it brings some.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cleanEnv, makeProject } from './helpers.mjs';

const root = join(import.meta.dirname, '..');
const SCRIPT = '.claude/checks/dupes.sh';
const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe', env: cleanEnv() });
const put = (dir, path, text = 'x\n') => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const clone = (first, second, isNew = true) => ({ isNew, lines: 20, firstFile: { name: first, start: 1 }, secondFile: { name: second, start: 5 } });

// `npx jscpd` replaced by one that writes the given report (null: it fails) and keeps its arguments in npx.log.
function project(duplicates, harness = {}) {
  const dir = makeProject({ '.gitignore': '.claude/\n', 'src/old.js': 'old\n' });
  put(dir, '.claude/harness.json', JSON.stringify({ modules: ['dupes'], ...harness }));
  mkdirSync(join(dir, '.claude/checks'), { recursive: true });
  cpSync(join(root, 'modules/shared/dupes/all', SCRIPT), join(dir, SCRIPT));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'first', '--allow-empty');
  const bin = mkdtempSync(join(tmpdir(), 'dupes-bin-'));
  writeFileSync(join(bin, 'report.json'), JSON.stringify({ duplicates }));
  writeFileSync(join(bin, 'npx'), `#!/usr/bin/env bash
echo "$*" >"${bin}/npx.log"
${duplicates ? '' : 'echo "no network" >&2; exit 1'}
while [ "$1" != -o ]; do shift; done
cp "${bin}/report.json" "$2/jscpd-report.json"
exit 1
`);
  chmodSync(join(bin, 'npx'), 0o755);
  return { dir, env: cleanEnv({ CLAUDE_PROJECT_DIR: dir, PATH: `${bin}:${process.env.PATH}` }) };
}
const script = ({ dir, env }, ...files) => spawnSync('bash', [SCRIPT, ...files], { cwd: dir, encoding: 'utf8', env });
const hook = ({ dir, env }, command, cwd = dir) =>
  spawnSync('bash', [join(root, 'hooks/run.sh'), 'dupes'], { cwd, input: JSON.stringify({ cwd, tool_input: { command } }), encoding: 'utf8', env });
const passes = (r) => assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
const blocked = (r) => {
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /20 lines: src\/new\.js:1 and src\/old\.js:5/);
};

test('the script lists only the copies the last commit does not have', () => {
  const r = script(project([clone('src/a.js', 'src/b.js', false), clone('src/new.js', 'src/old.js')]));
  assert.equal(r.status, 1);
  assert.equal(r.stdout, 'New copied code:\n  20 lines: src/new.js:1 and src/old.js:5\n');
  passes(script(project([clone('src/a.js', 'src/b.js', false)])));
});

test('the script with files lists only the copies that touch one of them, and says when jscpd did not run', () => {
  const p = project([clone('src/new.js', 'src/old.js')]);
  assert.equal(script(p, 'src/old.js').status, 1);
  passes(script(p, 'src/other.js'));
  const failed = script(project(null));
  assert.equal(failed.status, 2);
  assert.match(failed.stderr, /no network/);
});

test('a commit that brings copied code is stopped, however its files are named', () => {
  const p = project([clone('src/new.js', 'src/old.js')]);
  put(p.dir, 'src/new.js');
  for (const command of [
    'git add src/new.js && git commit -m "feat: new"',
    'git add -A; git commit -qm "feat: new"',
    'git add . && git commit -F - <<\'EOF\'\nfeat: it\'s new\nEOF',
    'git add "src/new.js" && git commit -m "$(cat <<\'EOF\'\nfeat: say "new"\nEOF\n)"',
    'git add src/new.js && git commit -m "feat: a -> b" 2>&1 | tail -3',
    'cd src && git add new.js && git commit -m x',
    `cd / && git -C ${p.dir} add src && git -C ${p.dir} commit -m x`,
  ]) blocked(hook(p, command));
  git(p.dir, 'add', 'src/new.js');
  blocked(hook(p, 'git commit -m x'));
  blocked(hook(p, 'git commit -m x -- src/new.js'));
  blocked(hook(p, 'git commit -am "x"'));
});

test('another agent\'s copies, a project without the module and other commands do not stop it', () => {
  const p = project([clone('src/new.js', 'src/old.js')]);
  put(p.dir, 'src/new.js');
  put(p.dir, 'src/mine.js');
  passes(hook(p, 'git add src/mine.js && git commit -m "touch src/new.js" -- src/mine.js'));
  passes(hook(p, 'git add src/new.js'));
  passes(hook(p, 'git log --grep commit'));
  passes(hook(p, 'echo "git commit src/new.js"'));
  for (const harness of [{ modules: [] }, { skipChecks: ['dupes'] }]) {
    const off = project([clone('src/new.js', 'src/old.js')], harness);
    put(off.dir, 'src/new.js');
    passes(hook(off, 'git add -A && git commit -m x'));
  }
});

test('DUPES_OK=1 makes Claude Code ask the user, and a check that cannot run stops nothing', () => {
  const p = project([clone('src/new.js', 'src/old.js')]);
  put(p.dir, 'src/new.js');
  const r = hook(p, 'git add -A && DUPES_OK=1 git commit -m x');
  assert.equal(r.status, 0, r.stderr);
  const { hookSpecificOutput: answer } = JSON.parse(r.stdout);
  assert.equal(answer.permissionDecision, 'ask');
  assert.match(answer.permissionDecisionReason, /src\/new\.js:1/);
  const broken = project(null);
  put(broken.dir, 'src/new.js');
  passes(hook(broken, 'git add -A && git commit -m x'));
});

test('every knip.json ignores jscpd: only the dupes script runs it, which knip does not read', () => {
  for (const layer of ['all', 'node']) assert.ok(JSON.parse(readFileSync(join(root, 'modules/js/knip', layer, 'knip.json'), 'utf8')).ignoreDependencies.includes('jscpd'), layer);
});
