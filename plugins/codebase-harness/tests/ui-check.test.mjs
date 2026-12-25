// The ui-check module: how each stack's UI files are found, and the hook that asks for screenshots before a merge of UI changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REACT_PKG, apply, cleanEnv, makeProject } from './helpers.mjs';

const runner = join(import.meta.dirname, '../hooks/run.sh');
const T = 1_800_000_000;
const git = (dir, args, at = T) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe', env: cleanEnv({ GIT_AUTHOR_DATE: `${at} +0000`, GIT_COMMITTER_DATE: `${at} +0000` }) }).trim();
const put = (dir, path, text = 'x\n') => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const commit = (dir, path, at) => {
  put(dir, path, `${at}\n`);
  git(dir, ['add', '-f', path]);
  git(dir, ['commit', '-qm', path], at);
};
const shot = (dir, at, name = 'a.png') => {
  put(dir, `.claude/ui-check/f/${name}`);
  utimesSync(join(dir, `.claude/ui-check/f/${name}`), at, at);
};
// On main, with a branch `feat` whose UI file was committed at T.
function repo({ file = 'src/ui/a.rs', harness = {} } = {}) {
  const dir = makeProject({ '.gitignore': '.claude/\n' });
  put(dir, '.claude/harness.json', JSON.stringify({ modules: ['ui-check'], uiPaths: ['src/ui/*.rs'], ...harness }));
  git(dir, ['branch', '-M', 'main']);
  git(dir, ['switch', '-qc', 'feat']);
  commit(dir, file, T);
  git(dir, ['switch', '-q', 'main']);
  return dir;
}
const hook = (dir, command, { cwd = dir, env = {} } = {}) =>
  spawnSync('bash', [runner, 'ui-check'], { cwd, input: JSON.stringify({ cwd, tool_input: { command } }), encoding: 'utf8', env: cleanEnv({ CLAUDE_PROJECT_DIR: dir, ...env }) });
const blocked = (r) => {
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /src\/ui\/a\.rs/);
};
const passes = (r) => assert.deepEqual([r.status, r.stderr], [0, '']);

test('git merge into main needs a screenshot newer than the last UI commit', () => {
  const dir = repo();
  blocked(hook(dir, 'git merge --ff-only feat'));
  shot(dir, T - 60);
  blocked(hook(dir, 'git merge feat'));
  shot(dir, T + 60, 'notes.txt');
  blocked(hook(dir, 'git merge feat'));
  shot(dir, T + 60, 'b.PNG');
  passes(hook(dir, 'git merge feat'));
});

test('the merge is found in a chain, after cd, git -C and a switch', () => {
  const dir = repo();
  const other = mkdtempSync(join(tmpdir(), 'ui-check-'));
  blocked(hook(dir, 'git fetch && git merge -m "one; two" feat | cat'));
  blocked(hook(dir, `cd "${dir}" && git merge feat`, { cwd: other }));
  blocked(hook(dir, `git -C ${dir} merge feat`, { cwd: other }));
  git(dir, ['switch', '-q', 'feat']);
  passes(hook(dir, 'git merge feat'));
  blocked(hook(dir, 'git switch main && git merge feat'));
});

test('what is not a merge of UI changes into main passes', () => {
  const dir = repo();
  for (const command of ['git merge --abort', 'git log --merges feat', 'git commit -m "git merge feat"', 'git switch -c next && git merge feat', 'git merge nothing']) passes(hook(dir, command));
  passes(hook(repo({ file: 'src/core.rs' }), 'git merge feat'));
  passes(hook(repo({ file: 'src/ui/a.test.rs' }), 'git merge feat'));
  passes(hook(repo({ harness: { uiPaths: [] } }), 'git merge feat'));
  passes(hook(repo({ harness: { modules: ['core'] } }), 'git merge feat'));
});

test("bringing the official repository's main in needs no screenshots", () => {
  const dir = repo();
  git(dir, ['update-ref', 'refs/remotes/upstream/main', 'feat']);
  passes(hook(dir, 'git merge upstream/main'));
});

// A clone whose git directory is kept apart, so `git worktree list` names that directory, not the folder worked in.
test('screenshots count in a working folder that git worktree list does not name', () => {
  const dir = repo();
  git(dir, ['init', '-q', `--separate-git-dir=${join(mkdtempSync(join(tmpdir(), 'ui-check-')), 'clone.git')}`]);
  git(dir, ['config', 'core.worktree', dir]);
  assert.doesNotMatch(git(dir, ['worktree', 'list', '--porcelain']), new RegExp(`^worktree .*${dir.split('/').pop()}$`, 'm'));
  blocked(hook(dir, 'git merge feat'));
  shot(dir, T + 60);
  passes(hook(dir, 'git merge feat'));
});

test('a rebase keeps the screenshots good, and those of a worktree count', () => {
  const dir = repo();
  git(dir, ['worktree', 'add', '-q', '.claude/worktrees/feat', 'feat']);
  const tree = join(dir, '.claude/worktrees/feat');
  shot(tree, T + 60);
  passes(hook(dir, 'git merge feat'));
  commit(dir, 'README.md', T + 100);
  git(tree, ['rebase', '-q', 'main'], T + 200);
  passes(hook(dir, 'git merge feat'));
  commit(tree, 'src/ui/a.rs', T + 300);
  blocked(hook(dir, 'git merge feat'));
});

test('work done on main itself needs them before the push', () => {
  const dir = repo();
  git(dir, ['update-ref', 'refs/remotes/origin/main', 'main']);
  git(dir, ['merge', '-q', '--ff-only', 'feat']);
  for (const command of ['git push', 'git push origin main', 'git push -u origin HEAD', 'git push origin feat:refs/heads/main', 'git push --all']) blocked(hook(dir, command));
  for (const command of ['git push origin feat', 'git push --dry-run', 'git push origin --delete main', 'git push origin v1', 'git stash push']) passes(hook(dir, command));
  shot(dir, T + 60);
  passes(hook(dir, 'git push'));
  // A UI commit made in the same command is newer than any screenshot.
  put(dir, 'src/ui/a.rs', 'new\n');
  passes(hook(dir, 'git push'));
  const r = hook(dir, 'git commit -am "ui" && git push');
  blocked(r);
  assert.match(r.stderr, /command of its own/);
  git(dir, ['checkout', '-q', '--', 'src/ui/a.rs']);
  git(dir, ['update-ref', 'refs/remotes/origin/main', 'main']);
  shot(dir, T - 60);
  passes(hook(dir, 'git push'));
});

test('gh pr merge checks the head of the pull request it names', () => {
  const dir = repo();
  const bin = mkdtempSync(join(tmpdir(), 'ui-check-bin-'));
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho "$*" >> "$GH_LOG"\n[ -n "$GH_HEAD" ] && echo "$GH_HEAD"\n');
  chmodSync(join(bin, 'gh'), 0o755);
  const env = (head) => ({ PATH: `${bin}:${process.env.PATH}`, GH_LOG: join(bin, 'log'), GH_HEAD: head });
  const head = git(dir, ['rev-parse', 'feat']);
  blocked(hook(dir, 'gh pr merge 7 --squash -R me/app --body "done; ok"', { env: env(head) }));
  assert.match(readFileSync(join(bin, 'log'), 'utf8'), /^pr view 7 -R me\/app --json headRefOid/);
  // gh cannot tell: the named branch, else the current one.
  blocked(hook(dir, 'gh pr merge feat', { env: env('') }));
  passes(hook(dir, 'gh pr merge --squash', { env: env('') }));
  git(dir, ['switch', '-q', 'feat']);
  blocked(hook(dir, 'gh pr merge --squash', { env: env('') }));
  shot(dir, T + 60);
  passes(hook(dir, 'gh pr merge 7', { env: env(head) }));
});

test('a pull request that cannot be looked up is blocked, one of another repository is not', () => {
  const dir = repo();
  const bin = mkdtempSync(join(tmpdir(), 'ui-check-bin-'));
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\n[ -n "$GH_HEAD" ] && echo "$GH_HEAD"\n');
  chmodSync(join(bin, 'gh'), 0o755);
  const run = (command, head = '') => hook(dir, command, { env: { PATH: `${bin}:${process.env.PATH}`, GH_HEAD: head } });
  git(dir, ['remote', 'add', 'fork', 'git@github.com:Me/my.app.git']);
  shot(dir, T + 60);
  const missing = 'a'.repeat(40);
  for (const command of ['gh pr merge 7 --squash', 'gh pr merge 7 -R me/my.app', 'gh pr merge https://github.com/me/my.app/pull/7']) {
    for (const [head, why] of [['', /gh pr view/], [missing, /git fetch/]]) {
      const r = run(command, head);
      assert.equal(r.status, 2, command);
      assert.match(r.stderr, why);
    }
  }
  for (const command of ['gh pr merge 7 -R me/other', 'gh pr merge https://github.com/me/other/pull/7']) {
    for (const head of ['', missing]) passes(run(command, head));
  }
});

// One commit on `feat` that writes `files`; the hook finds the UI files by the stack alone.
function found(stack, files, { before = {} } = {}) {
  const dir = repo({ file: 'notes.md', harness: { uiPaths: undefined, stacks: [stack] } });
  for (const [path, text] of Object.entries(before)) put(dir, path, text);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-qm', 'before', '--allow-empty']);
  git(dir, ['switch', '-qC', 'feat']);
  for (const [path, text] of Object.entries(files)) text === null ? git(dir, ['rm', '-q', path]) : put(dir, path, text);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-qm', 'change']);
  git(dir, ['switch', '-q', 'main']);
  const r = hook(dir, 'git merge feat');
  assert.ok([0, 2].includes(r.status), r.stderr);
  return (r.stderr.match(/^ {2}\S.*$/gm) ?? []).map((line) => line.trim());
}

test('each stack finds its UI files by name or by what the code uses, with no list of screens', () => {
  const rust = { 'crates/a/src/x.rs': 'use gpui::{px, Window};\n', 'src/y.rs': 'fn row() { div().child(1) }\n', 'src/z z.rs': 'use iced_widget::row;\n', 'web/a.css': 'a{}\n' };
  assert.deepEqual(found('rust', { ...rust, 'src/sync.rs': 'use std::fs;\nfn subdiv() {}\n', 'src/x_tests.rs': 'use gpui::px;\n' }), Object.keys(rust).sort());
  const python = { 'app/a.py': 'import os, tkinter as tk\n', 'app/b.py': 'from PySide6.QtWidgets import QLabel\n', 'app/templates/c.jinja': 'x\n' };
  assert.deepEqual(found('python', { ...python, 'app/d.py': 'import kivyish\n# import tkinter\n', 'tests/test_a.py': 'import tkinter\n' }), Object.keys(python).sort());
  for (const stack of ['react', 'nextjs', 'electron']) assert.deepEqual(found(stack, { 'x/a.tsx': '1\n', 'x/a.test.tsx': '1\n', 'x/b.ts': '1\n' }), ['x/a.tsx'], stack);
  assert.deepEqual(found('node', { 'views/a.ejs': '1\n', 'server.js': '1\n' }), ['views/a.ejs']);
});

test('a deleted screen counts, and so does UI code committed in the same command', () => {
  assert.deepEqual(found('rust', { 'src/a.rs': null }, { before: { 'src/a.rs': 'use egui::Ui;\n' } }), ['src/a.rs']);
  const dir = repo({ file: 'notes.md', harness: { uiPaths: undefined, stacks: ['rust'] } });
  put(dir, 'src/core.rs', 'fn a() {}\n');
  passes(hook(dir, 'git add -A && git commit -m x && git push'));
  put(dir, 'src/ui/a.rs', 'use gpui::px;\n');
  blocked(hook(dir, 'git add -A && git commit -m x && git push'));
});

test('every stack says how to know its UI files', () => {
  const { stacks } = JSON.parse(readFileSync(join(import.meta.dirname, '../modules.json'), 'utf8'));
  for (const [id, { ui }] of Object.entries(stacks)) assert.ok(ui?.files.length, id);
});

test('uiPaths is kept only when the user names the files, and goes with the module', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const harness = () => JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));
  const run = (answers) => {
    const r = apply(dir, answers);
    assert.equal(r.status, 0, r.stderr);
  };
  run({ stacks: ['react'], modules: ['core', 'oxlint', 'ui-check'] });
  assert.equal('uiPaths' in harness(), false);
  assert.ok(existsSync(join(dir, '.claude/rules/harness/ui-check.md')));
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /^\/\.claude\/ui-check\/$/m);
  run({ uiPaths: ['web/views/*'] });
  run({});
  assert.deepEqual(harness().uiPaths, ['web/views/*']);
  run({ uiPaths: null });
  assert.equal('uiPaths' in harness(), false);
  run({ uiPaths: ['web/views/*'] });
  run({ modules: ['core', 'oxlint'] });
  assert.equal('uiPaths' in harness(), false);
});

test('local mode takes the module, with the rule for Rust', () => {
  const dir = makeProject({ 'Cargo.toml': '[package]\nname = "smoke"\nversion = "0.1.0"\nedition = "2024"\n' });
  const r = apply(dir, { stacks: ['rust'], modules: ['core', 'clippy', 'local', 'ui-check'], pluginIds: [] }, { HOME: mkdtempSync(join(tmpdir(), 'harness-home-')) });
  assert.equal(r.status, 0, r.stderr);
  for (const name of ['ui-check', 'ui-check-rust']) assert.ok(existsSync(join(dir, `.claude/rules/harness/${name}.md`)), name);
  assert.equal(git(dir, ['status', '--porcelain']), '');
});
