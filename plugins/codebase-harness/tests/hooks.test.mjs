// The hooks run the commands that .claude/harness.json lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, makeProject } from './helpers.mjs';

const runner = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks/run.sh');

function project(harness, files = {}) {
  return makeProject({ '.claude/harness.json': JSON.stringify(harness), ...files });
}

function run(dir, hook, args, input = '', env = {}) {
  // Through the plugin's dispatcher, as the hooks run.
  const r = spawnSync('bash', [runner, hook.replace(/\.sh$/, ''), ...args], {
    cwd: dir,
    input,
    encoding: 'utf8',
    env: cleanEnv({ CLAUDE_PROJECT_DIR: dir, ...env }),
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('check-all.sh --force reports a failing command with its output', () => {
  const dir = project({ checks: [{ name: 'ok', command: 'true' }, { name: 'bad', command: 'echo boom; false' }], fileChecks: [] });
  const r = run(dir, 'check-all.sh', ['--force']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /== bad failed ==/);
  assert.match(r.stderr, /boom/);
});

test('check-all.sh --force is green when every command passes', () => {
  const dir = project({ checks: [{ name: 'ok', command: 'true' }], fileChecks: [] });
  const r = run(dir, 'check-all.sh', ['--force']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /All checks green\./);
});

function fileCheck(blocking, content) {
  const dir = project(
    { checks: [], fileChecks: [{ name: 'lint', command: 'grep -q ok', extensions: ['ts'], blocking }] },
    {},
  );
  const path = join(dir, 'a b.ts');
  writeFileSync(path, content);
  return run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: path } }));
}

test('format-lint-file.sh passes a file the command accepts, a path with a space included', () => {
  assert.equal(fileCheck(true, 'ok').status, 0);
});

test('format-lint-file.sh blocks on a failing blocking check', () => {
  const r = fileCheck(true, 'bad');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /lint failed on/);
});

test('format-lint-file.sh ignores a failing non-blocking check', () => {
  assert.equal(fileCheck(false, 'bad').status, 0);
});

function skillEdit(content, { file = '.claude/skills/demo/SKILL.md', added, removed = [], response } = {}) {
  const dir = project({ checks: [], fileChecks: [] });
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  const lines = [...removed.map((l) => `-${l}`), ...(added ?? content.split('\n')).map((l) => `+${l}`)];
  const tool_response = response ?? { structuredPatch: [{ lines }] };
  return run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: path, content }, tool_response }));
}
const LONG = 'word '.repeat(110).trim();
const HALF = 'word '.repeat(60).trim();

test('format-lint-file.sh blocks an instruction over 500 characters in a skill or an agent', () => {
  for (const file of ['.claude/skills/demo/SKILL.md', '.claude/skills/demo/steps/a.md', '.claude/agents/a.md']) {
    const r = skillEdit(`# A\n\n1. ${LONG}\n`, { file });
    assert.equal(r.status, 2, file);
    assert.match(r.stderr, /line 3: 5\d\d characters/);
  }
  assert.equal(skillEdit(`# A\n\n${LONG}\n`, { file: 'docs/a.md' }).status, 0);
  assert.equal(skillEdit('# A\n\n1. Do it.\n').status, 0);
});

test('format-lint-file.sh checks only the instructions the edit touched', () => {
  assert.equal(skillEdit(`- ${LONG}\n- short\n`, { added: ['- short'] }).status, 0);
  assert.equal(skillEdit(`- ${LONG}\n- short\n`, { added: [`- ${LONG}`] }).status, 2);
});

test('format-lint-file.sh checks a new skill file, which comes without a patch', () => {
  assert.equal(skillEdit(`- ${LONG}\n`, { response: { type: 'create', structuredPatch: [] } }).status, 2);
  assert.equal(skillEdit(`- ${LONG}\n`, { response: { type: 'create' } }).status, 2);
});

test('format-lint-file.sh counts a wrapped instruction as one and its neighbours apart', () => {
  assert.equal(skillEdit(`- ${HALF}\n  ${HALF}\n`).status, 2);
  assert.equal(skillEdit(`- ${HALF}\n- ${HALF}\n\n${HALF}\n\n${HALF}\n`).status, 0);
});

test('format-lint-file.sh leaves out frontmatter, code blocks and link targets, and counts a table by its cells', () => {
  assert.equal(skillEdit(`---\ndescription: ${LONG}\n---\n\n# A\n`).status, 0);
  assert.equal(skillEdit(`\`\`\`bash\n${LONG}\n\`\`\`\n`).status, 0);
  assert.equal(skillEdit(`- [a](https://x.test/${'a'.repeat(600)})\n`).status, 0);
  assert.equal(skillEdit(`| ${HALF} | ${HALF} |\n`).status, 0);
  assert.equal(skillEdit(`| a | ${LONG} |\n`).status, 2);
});

test('format-lint-file.sh asks to split a skill file over 20000 characters only when the edit made it longer', () => {
  const big = '- Do one thing.\n'.repeat(1300);
  const grown = skillEdit(big, { added: ['- Do one thing.'] });
  assert.equal(grown.status, 2);
  assert.match(grown.stderr, /the limit is 20000/);
  assert.equal(skillEdit(big, { added: ['- Do one thing.'], removed: ['- Do one more thing.'] }).status, 0);
});

test('format-lint-file.sh runs a py file check on a .py file and not on a .ts one', () => {
  const dir = project({ checks: [], fileChecks: [{ name: 'ruff', command: 'grep -q ok', extensions: ['py'], blocking: true }] });
  const edit = (name, content) => {
    writeFileSync(join(dir, name), content);
    return run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: join(dir, name) } }));
  };
  assert.equal(edit('a.py', 'bad').status, 2);
  assert.equal(edit('a.py', 'ok').status, 0);
  assert.equal(edit('a.ts', 'bad').status, 0);
});

test('check-all.sh runs a command with a backslash and a newline unchanged', () => {
  const dir = project({ checks: [{ name: 'raw', command: "printf '%s\\n' 'a\\d'\necho two; false" }], fileChecks: [] });
  const r = run(dir, 'check-all.sh', ['--force']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^a\\d\ntwo$/m);
});

test('format-lint-file.sh runs a command with a backslash unchanged', () => {
  const dir = project({ checks: [], fileChecks: [{ name: 'lint', command: "grep -qF 'a\\d'", extensions: ['ts'], blocking: true }] });
  const path = join(dir, 'a.ts');
  writeFileSync(path, 'a\\d\n');
  const r = run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: path } }));
  assert.equal(r.status, 0, r.stderr);
});

test('format-lint-file.sh runs a file check with paths only on files under them', () => {
  const dir = project({ checks: [], fileChecks: [{ name: 'lint-desktop', command: 'false', extensions: ['ts'], blocking: true, paths: ['desktop/'] }] });
  const edit = (name) => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), 'x\n');
    return run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: join(dir, name) } }));
  };
  assert.equal(edit('src/a.ts').status, 0);
  assert.equal(edit('desktop/src/a.ts').status, 2);
});

test('format-lint-file.sh runs a file check without paths on every file', () => {
  const dir = project({ checks: [], fileChecks: [{ name: 'lint', command: 'false', extensions: ['ts'], blocking: true }] });
  mkdirSync(join(dir, 'desktop/src'), { recursive: true });
  writeFileSync(join(dir, 'desktop/src/a.ts'), 'x\n');
  const r = run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: join(dir, 'desktop/src/a.ts') } }));
  assert.equal(r.status, 2);
});

// A Claude worktree of the project at .claude/worktrees/wt, with one changed file in it.
function worktree(harness) {
  const dir = project(harness, { '.gitignore': '/.claude/worktrees/\n' });
  const wt = join(dir, '.claude/worktrees/wt');
  const r = spawnSync('git', ['worktree', 'add', '-q', '-b', 'worktree-wt', wt], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(wt, 'a.ts'), 'x\n');
  return { dir, wt };
}

test('check-all.sh runs the checks in the worktree Claude works in, not in the main checkout', () => {
  const { dir, wt } = worktree({ checks: [{ name: 'where', command: 'pwd; false' }], fileChecks: [] });
  const r = run(dir, 'check-all.sh', [], JSON.stringify({ cwd: join(wt, '.claude') }));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /\.claude\/worktrees\/wt/);
});

test('check-all.sh stays in the project when Claude is in a folder outside it', () => {
  const { dir } = worktree({ checks: [{ name: 'where', command: 'pwd; false' }], fileChecks: [] });
  writeFileSync(join(dir, 'b.ts'), 'x\n');
  const other = project({ checks: [], fileChecks: [] });
  const r = run(dir, 'check-all.sh', [], JSON.stringify({ cwd: other }));
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stderr, /worktrees/);
  assert.match(r.stderr, new RegExp(dir));
});

test('check-all.sh blocks once per set of failing checks, and blocks again when the set changes', () => {
  const harness = (checks) => JSON.stringify({ checks, fileChecks: [] });
  const dir = project({ checks: [{ name: 'a', command: 'false' }], fileChecks: [] });
  const turn = (text) => {
    writeFileSync(join(dir, 'a.ts'), text);
    return run(dir, 'check-all.sh', [], '{}');
  };
  assert.equal(turn('1').status, 2);
  const again = turn('2');
  assert.equal(again.status, 0, again.stderr);
  assert.match(JSON.parse(again.stdout).systemMessage, /still red \(a\)/);
  writeFileSync(join(dir, '.claude/harness.json'), harness([{ name: 'a', command: 'false' }, { name: 'b', command: 'false' }]));
  assert.equal(turn('3').status, 2);
  writeFileSync(join(dir, '.claude/harness.json'), harness([{ name: 'a', command: 'true' }]));
  assert.equal(turn('4').status, 0);
  writeFileSync(join(dir, '.claude/harness.json'), harness([{ name: 'a', command: 'false' }]));
  assert.equal(turn('5').status, 2, 'green clears the last red set');
});

test('check-all.sh runs turnCommand at the end of a turn and command with --force', () => {
  const dir = project({ checks: [{ name: 't', command: 'echo full; false', turnCommand: 'echo changed; false' }], fileChecks: [] });
  writeFileSync(join(dir, 'a.ts'), 'x\n');
  assert.match(run(dir, 'check-all.sh', [], '{}').stderr, /^changed$/m);
  assert.match(run(dir, 'check-all.sh', ['--force']).stderr, /^full$/m);
});

test('check-all.sh runs the checks in parallel and reports the failing ones in catalog order', () => {
  const dir = project({
    checks: [
      { name: 'slow-bad', command: 'sleep 1; echo first; false' },
      { name: 'ok', command: 'sleep 1' },
      { name: 'fast-bad', command: 'echo second; false' },
    ],
    fileChecks: [],
  });
  const started = Date.now();
  const r = run(dir, 'check-all.sh', ['--force']);
  assert.equal(r.status, 2);
  assert.ok(Date.now() - started < 1900, 'the two one-second checks overlap');
  assert.ok(r.stderr.indexOf('== slow-bad failed ==') < r.stderr.indexOf('== fast-bad failed =='));
  assert.match(r.stderr, /first/);
  assert.match(r.stderr, /second/);
  assert.deepEqual(r.stdout.match(/^== .*$/gm), ['== slow-bad', '== ok', '== fast-bad']);
  assert.equal(existsSync(join(dir, '.git/checks-green')), false);
});

test('check-all.sh runs at most 4 checks at a time, at low priority, with 4 Vitest workers', () => {
  // Each check notes how many run beside it.
  const command = 'touch "run.$$"; ls run.* | wc -l >>seen; sleep 0.5; rm "run.$$"; echo $(ps -o ni= -p $$) $VITEST_MAX_WORKERS >>limits';
  const dir = project({ checks: Array.from({ length: 9 }, (_, i) => ({ name: `c${i}`, command })), fileChecks: [] });
  const r = run(dir, 'check-all.sh', ['--force'], '', { VITEST_MAX_WORKERS: '' });
  assert.equal(r.status, 0, r.stderr);
  const seen = readFileSync(join(dir, 'seen'), 'utf8').trim().split('\n').map(Number);
  assert.equal(seen.length, 9);
  assert.equal(Math.max(...seen), 4);
  const limits = readFileSync(join(dir, 'limits'), 'utf8').trim().split('\n');
  for (const line of limits) assert.match(line, /^[1-9]\d* 4$/);
});

test('check-all.sh writes the green stamp after parallel checks all pass, and leaves no temp files', () => {
  const dir = project({ checks: [{ name: 'a', command: 'sleep 0.2' }, { name: 'b', command: 'true' }], fileChecks: [] });
  const tmp = mkdtempSync(join(tmpdir(), 'tmpdir-'));
  const r = run(dir, 'check-all.sh', ['--force'], '', { TMPDIR: tmp });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, '.git/checks-green')));
  assert.deepEqual(readdirSync(tmp), []);
});

// The changed-files helper that the `format:changed` and `basedpyright-changed` scripts run (each module brings a copy).
const modules = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules');
const onChanged = join(modules, 'js/prettier/all/.claude/hooks/on-changed.sh');
const onChangedPython = join(modules, 'python/basedpyright/all/.claude/hooks/on-changed.sh');

test('on-changed.sh passes the changed and untracked files, spaces included, and skips deleted and ignored ones', () => {
  const dir = project({}, { '.gitignore': 'ignored.py\n', 'old.py': 'x\n', 'kept.py': 'x\n', 'a b.py': 'x\n' });
  writeFileSync(join(dir, 'a b.py'), 'y\n');
  writeFileSync(join(dir, 'new file.py'), 'y\n');
  writeFileSync(join(dir, 'ignored.py'), 'y\n');
  writeFileSync(join(dir, 'note.md'), 'y\n');
  unlinkSync(join(dir, 'old.py'));
  const go = (glob) => spawnSync('bash', [onChanged, glob, 'printf', '[%s]'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  const r = go('*.py');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split(/(?<=\])(?=\[)/).sort(), ['[a b.py]', '[new file.py]']);
  assert.match(go('*').stdout, /\[note\.md\]/);
  assert.equal(readFileSync(onChanged, 'utf8'), readFileSync(onChangedPython, 'utf8'));
});

test('on-changed.sh succeeds without running the command when nothing changed', () => {
  const dir = project({});
  const r = spawnSync('bash', [onChanged, '*.py', 'false'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0);
});

test('check-all.sh --force always reports red', () => {
  const dir = project({ checks: [{ name: 'a', command: 'false' }], fileChecks: [] });
  assert.equal(run(dir, 'check-all.sh', ['--force']).status, 2);
  assert.equal(run(dir, 'check-all.sh', ['--force']).status, 2);
});

test('format-lint-file.sh runs the file checks from the worktree the edited file is in', () => {
  const { dir, wt } = worktree({ checks: [], fileChecks: [{ name: 'lint', command: 'pwd >&2; false', extensions: ['ts'], blocking: true }] });
  const input = { cwd: wt, tool_input: { file_path: join(wt, 'a.ts') } };
  const r = run(dir, 'format-lint-file.sh', [], JSON.stringify(input));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /\.claude\/worktrees\/wt\n/);
});

test('check-all.sh does nothing in a session that a test started, but --force still runs', () => {
  const dir = project({ checks: [{ name: 'a', command: 'false' }], fileChecks: [] });
  writeFileSync(join(dir, 'a.ts'), 'x\n');
  for (const name of ['PYTEST_CURRENT_TEST', 'PYTEST_VERSION', 'VITEST']) {
    assert.equal(run(dir, 'check-all.sh', [], '{}', { [name]: '1' }).status, 0, name);
  }
  assert.equal(run(dir, 'check-all.sh', ['--force'], '', { PYTEST_VERSION: '9' }).status, 2);
});

test('check-all.sh does not start while another run is going in the same worktree', async () => {
  const dir = project({ checks: [{ name: 'a', command: 'echo x >>.git/ran; sleep 2' }], fileChecks: [] });
  writeFileSync(join(dir, 'a.ts'), 'x\n');
  const first = spawn('bash', [runner, 'check-all', '--force'], { cwd: dir, stdio: 'ignore', env: cleanEnv({ CLAUDE_PROJECT_DIR: dir }) });
  const done = new Promise((resolve) => first.on('exit', resolve));
  while (!existsSync(join(dir, '.git/ran'))) await new Promise((resolve) => setTimeout(resolve, 20));
  const turn = run(dir, 'check-all.sh', [], '{}');
  assert.equal(turn.status, 0, turn.stderr);
  assert.match(JSON.parse(turn.stdout).systemMessage, /already running/);
  const forced = run(dir, 'check-all.sh', ['--force']);
  assert.equal(forced.status, 1);
  assert.match(forced.stderr, /already running/);
  assert.equal(await done, 0);
  assert.equal(readFileSync(join(dir, '.git/ran'), 'utf8'), 'x\n');
  assert.equal(run(dir, 'check-all.sh', ['--force']).status, 0, 'the lock is gone after the run');
});

test('check-all.sh takes over the lock of a run that was killed', () => {
  const dir = project({ checks: [{ name: 'a', command: 'true' }], fileChecks: [] });
  // The pid of a live process that is not a check run: the number was reused.
  symlinkSync(String(process.pid), join(dir, '.git/checks-running'));
  assert.equal(run(dir, 'check-all.sh', ['--force']).status, 0);
  assert.deepEqual(readdirSync(join(dir, '.git')).filter((f) => f === 'checks-running'), []);
});

// A main checkout with the gitignored files a worktree lacks, and a worktree in `folder` of it.
function freshWorktree(folder, worktreeFiles = {}) {
  const dir = project({ checks: [], fileChecks: [] }, {
    '.gitignore': `/${folder}/\nnode_modules/\n.env.local\n.testmondata\n.venv/\n`,
    'package.json': '{}',
    'package-lock.json': '{"lockfileVersion":3}',
    'uv.lock': 'version = 1\n',
  });
  writeFileSync(join(dir, '.env.local'), 'A=1\n');
  mkdirSync(join(dir, '.venv'));
  mkdirSync(join(dir, 'node_modules/pkg'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/pkg/index.js'), 'x\n');
  assert.equal(spawnSync('sqlite3', [join(dir, '.testmondata'), 'create table t(a); insert into t values (7)']).status, 0);
  const wt = join(dir, folder, 'wt');
  const r = spawnSync('git', ['worktree', 'add', '-q', '-b', 'wt', wt], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  for (const [path, text] of Object.entries(worktreeFiles)) writeFileSync(join(wt, path), text);
  return { dir, wt };
}

test('session-start.sh gives a new worktree the gitignored files of the main checkout, but not .venv', { skip: spawnSync('sqlite3', ['-version']).status !== 0 }, () => {
  // A tool may make the worktree the project folder; Claude Code may keep the main checkout there and name the worktree in cwd.
  for (const folder of ['.tool/worktrees', '.claude/worktrees']) {
    const { dir, wt } = freshWorktree(folder);
    const r = run(folder.startsWith('.tool') ? wt : dir, 'session-start.sh', [], JSON.stringify({ cwd: wt }));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Copied from the main checkout: \.env\.local, node_modules, \.testmondata\./);
    assert.equal(readFileSync(join(wt, '.env.local'), 'utf8'), 'A=1\n');
    assert.equal(readFileSync(join(wt, 'node_modules/pkg/index.js'), 'utf8'), 'x\n');
    assert.equal(spawnSync('sqlite3', [join(wt, '.testmondata'), 'select a from t'], { encoding: 'utf8' }).stdout, '7\n');
    assert.equal(existsSync(join(wt, '.venv')), false);
    assert.doesNotMatch(run(wt, 'session-start.sh', [], '{}').stdout, /Copied/);
  }
});

const HIDDEN = '/.claude/\n/CLAUDE.local.md\n/docs/superpowers/\n/.tool/\n';

// A project whose harness git does not see (local mode), in the main checkout only.
function hidden() {
  const dir = makeProject({ 'a.txt': '1\n', '.claude/own.md': 'tracked\n' });
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  writeFileSync(join(dir, '.git/info/exclude'), HIDDEN);
  const files = {
    '.claude/harness.json': JSON.stringify({ modules: ['core', 'local'], checks: [{ name: 'where', command: 'pwd; false' }], fileChecks: [] }),
    '.claude/settings.local.json': '{}',
    '.claude/rules/harness/local.md': 'rule\n',
    '.claude/ui-check/a.png': 'x',
    'CLAUDE.local.md': 'mine\n',
    'docs/superpowers/specs/a.md': 'spec\n',
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return { dir, git };
}

test('a worktree gets links to the harness git hides in the main checkout, and git does not see them', () => {
  const { dir, git } = hidden();
  const clone = join(dir, '.tool/worktrees/id/app');
  const inside = join(dir, '.tool/plain');
  const outside = join(mkdtempSync(join(tmpdir(), 'harness-wt-')), 'app');
  // A clone has git data of its own, without the main checkout's info/exclude.
  git(dir, 'clone', '-q', dir, clone);
  git(dir, 'worktree', 'add', '-q', '-b', 'in', inside);
  git(dir, 'worktree', 'add', '-q', '-b', 'out', outside);
  for (const wt of [clone, inside, outside]) {
    assert.equal(run(wt, 'check-all.sh', ['--force']).status, 0, 'off before the first session');
    const r = run(wt, 'session-start.sh', [], '{}');
    assert.match(r.stdout, /Harness: linked from the main checkout/);
    assert.match(r.stdout, /Project state at session start:/);
    assert.equal(readFileSync(join(wt, '.claude/rules/harness/local.md'), 'utf8'), 'rule\n');
    assert.equal(readFileSync(join(wt, 'docs/superpowers/specs/a.md'), 'utf8'), 'spec\n');
    assert.ok(existsSync(join(wt, '.claude/settings.local.json')));
    assert.equal(existsSync(join(wt, '.claude/ui-check')), false);
    assert.equal(existsSync(join(wt, 'CLAUDE.local.md')), wt === outside);
    assert.equal(git(wt, 'status', '--porcelain'), '');
    // The checks run on the worktree's code.
    const checks = run(wt, 'check-all.sh', ['--force']);
    assert.equal(checks.status, 2);
    assert.ok(checks.stderr.includes(wt.slice(wt.lastIndexOf('/harness') + 1)), checks.stderr);
    // A later session adds only what is new.
    assert.doesNotMatch(run(wt, 'session-start.sh', [], '{}').stdout, /linked/);
    writeFileSync(join(dir, '.claude/rules/harness/new.md'), 'new\n');
    assert.match(run(wt, 'session-start.sh', [], '{}').stdout, /linked/);
    assert.ok(existsSync(join(wt, '.claude/rules/harness/new.md')));
    unlinkSync(join(dir, '.claude/rules/harness/new.md'));
  }
});

test('the first session of a worktree is told where to read the plugins it started without', () => {
  const { dir, git } = hidden();
  const home = mkdtempSync(join(tmpdir(), 'harness home-'));
  const plugin = (name) => {
    mkdirSync(join(home, '.claude/cache', name, 'skills'), { recursive: true });
    return [{ installPath: join(home, '.claude/cache', name) }];
  };
  mkdirSync(join(home, '.claude/plugins'), { recursive: true });
  const plugins = { 'new@m': plugin('new'), 'everywhere@m': plugin('everywhere'), 'off@m': plugin('off') };
  writeFileSync(join(home, '.claude/plugins/installed_plugins.json'), JSON.stringify({ plugins }));
  writeFileSync(join(home, '.claude/settings.json'), JSON.stringify({ enabledPlugins: { 'everywhere@m': true, 'new@m': false } }));
  const enabledPlugins = { 'new@m': true, 'everywhere@m': true, 'off@m': false, 'missing@m': true };
  writeFileSync(join(dir, '.claude/settings.local.json'), JSON.stringify({ enabledPlugins }));
  const wt = join(dir, '.tool/first');
  git(dir, 'worktree', 'add', '-q', '-b', 'first', wt);
  const env = { HOME: home, CLAUDE_CONFIG_DIR: '' };
  const first = run(wt, 'session-start.sh', [], '{}', env).stdout;
  assert.ok(first.includes(`new: ${join(home, '.claude/cache/new/skills')}/<skill>/SKILL.md`), first);
  assert.doesNotMatch(first, /everywhere|off:|missing/);
  assert.doesNotMatch(run(wt, 'session-start.sh', [], '{}', env).stdout, /SKILL\.md/);
});

test('no links for a main checkout, a project without the harness, a tracked harness or a worktree with its own', () => {
  const quiet = (dir) => assert.doesNotMatch(run(dir, 'session-start.sh', [], '{}').stdout, /linked/);
  const { dir, git } = hidden();
  quiet(dir);
  // Another repository inside the project is not a clone of it.
  const other = join(dir, '.tool/other');
  mkdirSync(other, { recursive: true });
  git(other, 'init', '-q');
  git(other, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'other');
  quiet(other);
  assert.equal(existsSync(join(other, '.claude')), false);
  const own = join(dir, '.tool/own');
  git(dir, 'worktree', 'add', '-q', '-b', 'own', own);
  writeFileSync(join(own, '.claude/harness.json'), '{}');
  quiet(own);
  assert.equal(existsSync(join(own, '.claude/rules')), false);

  const old = join(dir, '.tool/old');
  git(dir, 'worktree', 'add', '-q', '-b', 'old', old);
  git(dir, 'add', '-f', '.claude/harness.json');
  quiet(old);
  assert.equal(existsSync(join(old, '.claude/harness.json')), false);

  const bare = makeProject({ 'a.txt': '1\n' });
  const wt = join(bare, 'wt');
  git(bare, 'worktree', 'add', '-q', '-b', 'x', wt);
  quiet(wt);
  assert.equal(existsSync(join(wt, '.claude')), false);
});

test('session-start.sh copies no packages or test data when the lock files differ, and never replaces a file', () => {
  const { wt } = freshWorktree('.tool/worktrees', { 'package-lock.json': '{}', 'uv.lock': 'version = 2\n', '.env.local': 'B=2\n' });
  const r = run(wt, 'session-start.sh', [], '{}');
  assert.doesNotMatch(r.stdout, /Copied/);
  assert.equal(readFileSync(join(wt, '.env.local'), 'utf8'), 'B=2\n');
  assert.equal(existsSync(join(wt, 'node_modules')), false);
  assert.equal(existsSync(join(wt, '.testmondata')), false);
});

test('session-start.sh asks for uv sync in a Python project without .venv, and names no port without one', () => {
  const dir = project({ checks: [], fileChecks: [] }, { 'pyproject.toml': '[project]\nname = "app"\n' });
  const r = run(dir, 'session-start.sh', []);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Python dependencies are not installed \(uv sync\)/);
  assert.doesNotMatch(r.stdout, /port/);
});

// session-start.sh with a fake `node --version` first in PATH.
function nodeLine(files, nodeVersion) {
  const dir = project({ checks: [], fileChecks: [] }, files);
  const bin = mkdtempSync(join(tmpdir(), 'fake-node-'));
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'node'), `#!/bin/sh\necho ${nodeVersion}\n`);
  chmodSync(join(bin, 'node'), 0o755);
  // Empty nvm and fnm folders, so the Node versions installed on this machine do not count.
  const r = run(dir, 'session-start.sh', [], '', { PATH: `${bin}:${process.env.PATH}`, NVM_DIR: bin, FNM_DIR: bin });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\n').filter((l) => /node/i.test(l));
}

test('session-start.sh names a Node that differs from .nvmrc', () => {
  assert.deepEqual(nodeLine({ '.nvmrc': '24\n' }, 'v25.8.2'), [
    '- WARNING: node on PATH is v25.8.2, the project asks for 24 (.nvmrc), which nvm or fnm does not have. Hooks and checks run on v25.8.2.',
  ]);
});

test('session-start.sh is quiet when node matches .nvmrc or .node-version', () => {
  assert.deepEqual(nodeLine({ '.nvmrc': 'v24.18\n' }, 'v24.18.1'), []);
  assert.deepEqual(nodeLine({ '.node-version': '24.18.1\n' }, 'v24.18.1'), []);
  assert.deepEqual(nodeLine({ '.nvmrc': '24\r\n' }, 'v24.1.0'), []);
});

test('session-start.sh warns from .node-version, and matches whole parts only', () => {
  assert.match(nodeLine({ '.node-version': '22\n' }, 'v24.1.0')[0], /asks for 22 \(\.node-version\)/);
  assert.match(nodeLine({ '.nvmrc': '2\n' }, 'v24.1.0')[0], /asks for 2 \(\.nvmrc\)/);
});

test('session-start.sh says nothing about node without a version file or with an alias or range', () => {
  assert.deepEqual(nodeLine({}, 'v24.1.0'), []);
  for (const v of ['lts/*', 'lts/iron', 'node', '22.x', '^22', '>=22']) {
    assert.deepEqual(nodeLine({ '.nvmrc': `${v}\n` }, 'v24.1.0'), [], v);
  }
});

test('guard.sh blocks signing keys, and lets the debug keystore and Java package names through', () => {
  const dir = project({ checks: [], fileChecks: [] });
  const guard = (tool_input) => run(dir, 'guard.sh', [], JSON.stringify({ tool_input })).status;
  for (const blocked of [{ file_path: '/p/release.jks' }, { file_path: '/p/keystore.properties' }, { command: 'cat app/upload.keystore' }, { command: 'base64 -i certs/dist.p12' }, { command: 'cat AuthKey_ABC.p8' }, { file_path: '/p/app.mobileprovision' }, { command: 'cat app/*.p8' }, { command: 'ls *.p12' }, { glob: '*.{kt,jks}' }, { command: 'cat key*.properties' }]) assert.equal(guard(blocked), 2, JSON.stringify(blocked));
  for (const allowed of [{ command: 'keytool -list -keystore ~/.android/debug.keystore' }, { command: 'grep -rn android.security.keystore app/src' }, { file_path: '/p/KeyStore.kt' }, { file_path: '/p/local.properties' }, { glob: '*.{kt,swift,properties}' }, { command: 'cat *.properties' }]) assert.equal(guard(allowed), 0, JSON.stringify(allowed));
});

test('guard.sh blocks force push, skipped git hooks, discarding the whole tree, secret env files and invisible characters, and lets the rest through', () => {
  const dir = project({ checks: [], fileChecks: [] });
  const guard = (tool_input) => run(dir, 'guard.sh', [], JSON.stringify({ tool_input })).status;
  const E = '.' + 'env';
  const zw = String.fromCodePoint(0x200b);
  const rlo = String.fromCodePoint(0x202e);
  const tag = String.fromCodePoint(0xe0041);
  const zwj = String.fromCodePoint(0x200d);
  for (const blocked of [
    { command: 'git push --force origin main' },
    { command: 'git commit -m x --no-verify' },
    { command: `cat ${E}.local` },
    { command: `perl -ni -e 1 ${E} ${E}.*` },
    { command: `node --env-file=${E}.local -e 1` },
    { file_path: join(dir, E) },
    { file_path: join(dir, `${E}.production`) },
    { path: dir, glob: `${E}*` },
    { path: dir, glob: '.e*' },
    { command: 'cat .en?' },
    { command: 'git push origin +main' },
    { command: 'git push -fu origin main' },
    { command: 'git commit -nm x' },
    { command: 'HUSKY=0 git commit -m x' },
    { command: 'git -c core.hooksPath=/dev/null commit -m x' },
    { command: `python - <<'EOF'\nopen('${E}')\nEOF` },
    { command: 'git reset --hard' },
    { command: 'git -C app reset --hard HEAD~1' },
    { command: 'git clean -fdx' },
    { command: 'npm test && git clean --force' },
    { command: 'git checkout -- .' },
    { command: 'git checkout .' },
    { command: 'git restore .' },
    { command: 'git restore --staged --worktree .' },
    { file_path: join(dir, 'a.md'), content: `ok${zw}` },
    { file_path: join(dir, 'a.ts'), old_string: 'a', new_string: `if (admin ${rlo}) {` },
    { file_path: join(dir, 'a.md'), edits: [{ old_string: 'a', new_string: `x${tag}` }] },
    { command: `echo hi${zw} > a.md` },
    { command: `cat ${E.toUpperCase()}` },
    { file_path: join(dir, '.Env.Local') },
    { command: 'cat .?nv' },
    { command: 'cat .*nv' },
    { command: 'cat .[e]nv' },
    { command: 'cat .E*' },
    { command: 'cat .e""nv' },
    { command: 'cat .e\\nv' },
    { path: dir, glob: `*.ts ${E}` },
    { path: dir, glob: `${E},${E}.local` },
    { path: dir, glob: '.e[n]v' },
    { path: dir, glob: '{.env}' },
    { path: dir, glob: '*env' },
    { path: dir, glob: '.?nv' },
    { command: `git commit -m "$(cat ${E})"` },
    { command: `gh pr create --body "\`cat ${E}\`"` },
    { command: `cat <<X\n$(cat ${E})\nX` },
    { command: `dash <<'X'\ncat ${E}\nX` },
  ]) assert.equal(guard(blocked), 2, JSON.stringify(blocked));
  for (const allowed of [
    { command: 'git push origin main' },
    { command: 'git commit -F .githooks/pre-push' },
    { command: `cp ${E}.example /tmp/x` },
    { file_path: join(dir, `${E}.example`) },
    { file_path: join(dir, `${E}.local.example`) },
    { command: 'bash .claude/checks/env-sync.sh' },
    { file_path: join(dir, 'src/app.ts') },
    { command: `echo see ${E}.example.` },
    { command: `git commit -m "never read ${E}, never use --no-verify"` },
    { command: `git commit -F - <<'EOF'\nfix: mention ${E} and git push -f\nEOF` },
    { command: `gh pr create --title "x" --body "about ${E}"` },
    { command: 'git push origin feature-f' },
    { command: 'git config core.hooksPath .githooks' },
    { command: 'cat src/.envrc foo.env' },
    { command: 'git reset --soft HEAD~1' },
    { command: 'git clean -n' },
    { command: 'git checkout -- src/app.ts' },
    { command: 'git checkout main' },
    { command: 'git restore --staged .' },
    { command: 'git restore src/app.ts' },
    { command: 'git commit -m "never git reset --hard"' },
    { file_path: join(dir, 'a.md'), content: `family ${zwj} emoji, Привіт` },
    { path: dir, glob: '*.{ts,tsx}' },
    { path: dir, glob: `!${E}` },
    { command: "sed 's/.*//' a.txt" },
    { command: "grep -E '.*foo' src/a.ts" },
    { command: `git commit -m "use \\\`${E}\\\` in docs"` },
    { command: `git commit -m "$(cat <<'X'\nfix: mention ${E}\nX\n)"` },
    { file_path: join(dir, `${E.toUpperCase()}.example`) },
  ]) assert.equal(guard(allowed), 0, JSON.stringify(allowed));
});

test('session-start.sh names harness skills missing on this machine in user scope only', () => {
  const home = mkdtempSync(join(tmpdir(), 'harness-home-'));
  mkdirSync(join(home, '.claude/skills/a'), { recursive: true });
  let r = run(project({ skillsScope: 'user', skills: ['a', 'b', 'c'] }), 'session-start.sh', [], '', { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /- WARNING: harness skills missing on this machine: b, c; run \/codebase-harness:update\./);
  r = run(project({ skillsScope: 'project', skills: ['a', 'b'] }), 'session-start.sh', [], '', { HOME: home });
  assert.doesNotMatch(r.stdout, /missing on this machine/);
});

// The plugin's hooks.json and its dispatcher, hooks/run.sh.
const forcePush = JSON.stringify({ tool_input: { command: 'git push --force' } });
const own = (name) => ({
  [`.claude/hooks/${name}.sh`]: '#!/bin/sh\nexit 0\n',
  '.claude/settings.json': JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: `bash "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}.sh"` }] }] } }),
});

test('every hook does nothing in a project without .claude/harness.json', () => {
  const dir = makeProject({});
  for (const [name, input] of [['guard', forcePush], ['session-start', ''], ['format-lint-file', JSON.stringify({ tool_input: { file_path: join(dir, 'a.ts') } })], ['check-all', '{}'], ['context-size', '{}'], ['dupes', '{}'], ['ui-check', '{}']]) {
    const r = run(dir, name, [], input);
    assert.deepEqual([name, r.status, r.stdout, r.stderr], [name, 0, '', '']);
  }
});

test('every hook does nothing when CLAUDE_PROJECT_DIR is not set', () => {
  const dir = project({ checks: [{ name: 'bad', command: 'false' }], fileChecks: [] });
  const r = spawnSync('bash', [runner, 'guard'], { cwd: dir, input: forcePush, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0);
});

test('guard blocks a force push in a project with harness.json', () => {
  assert.equal(run(project({ checks: [], fileChecks: [] }), 'guard', [], forcePush).status, 2);
});

test('context-size runs only when harness.json lists the context-size module', () => {
  const transcript = join(mkdtempSync(join(tmpdir(), 'harness-transcript-')), 't.jsonl');
  writeFileSync(transcript, JSON.stringify({ message: { usage: { input_tokens: 300000 } } }) + '\n');
  const input = JSON.stringify({ transcript_path: transcript });
  assert.match(run(project({ modules: ['core', 'context-size'] }), 'context-size', [], input).stdout, /Session at 300K tokens/);
  assert.equal(run(project({ modules: ['core'] }), 'context-size', [], input).stdout, '');
});

test('the plugin hook stays off while the project registers its own copy, and runs when that copy is gone', () => {
  const dir = project({ checks: [], fileChecks: [] }, own('guard'));
  assert.equal(run(dir, 'guard', [], forcePush).status, 0);
  // Registered in the settings but the script is missing: nothing else would run, so the plugin's does.
  assert.equal(run(project({ checks: [], fileChecks: [] }, { '.claude/settings.json': own('guard')['.claude/settings.json'] }), 'guard', [], forcePush).status, 2);
  // A copy of another hook does not switch this one off.
  assert.equal(run(project({ checks: [], fileChecks: [] }, own('format-lint-file')), 'guard', [], forcePush).status, 2);
});

test('hooks.json registers each hook through run.sh, and every name it passes is a script', () => {
  const root = join(dirname(runner), '..');
  const { hooks } = JSON.parse(readFileSync(join(root, 'hooks/hooks.json'), 'utf8'));
  assert.deepEqual(Object.keys(hooks).sort(), ['PostToolUse', 'PreToolUse', 'SessionStart', 'Stop', 'UserPromptSubmit']);
  const names = Object.values(hooks).flat().flatMap((e) => e.hooks.map((h) => h.command.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/run\.sh" (\S+)/)?.[1]));
  assert.deepEqual(names.sort(), ['check-all', 'context-size', 'dupes', 'format-lint-file', 'guard', 'session-start', 'ui-check']);
  for (const name of names) assert.ok(existsSync(join(root, 'hooks', `${name}.sh`)) || existsSync(join(root, 'modules/shared/core/all/.claude/hooks', `${name}.sh`)), name);
});

test('the root lint file check skips a folder file', () => {
  const dir = project({
    checks: [],
    fileChecks: [
      { name: 'lint', command: 'echo root >> ran.log; true', extensions: ['ts', 'tsx'], blocking: true, exclude: ['apps/reports/'] },
      { name: 'lint-nextjs', command: 'echo folder >> ran.log; true', extensions: ['ts', 'tsx'], blocking: true, paths: ['apps/reports/'] },
    ],
  });
  const edit = (name) => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), 'x\n');
    writeFileSync(join(dir, 'ran.log'), '');
    const r = run(dir, 'format-lint-file.sh', [], JSON.stringify({ tool_input: { file_path: join(dir, name) } }));
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(join(dir, 'ran.log'), 'utf8').trim();
  };
  assert.equal(edit('apps/reports/app/page.tsx'), 'folder');
  assert.equal(edit('src/a.ts'), 'root');
});

test('session start reports the folder port', () => {
  const dir = project({ checks: [], fileChecks: [], port: 3000, stackFolders: { nextjs: 'apps/reports' }, stackPorts: { nextjs: 4123 } });
  const r = run(dir, 'session-start.sh', []);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /nextjs dev server \(apps\/reports\): port 4123, not running/);
  assert.match(r.stdout, /port 3000/);
  const over = run(dir, 'session-start.sh', [], '', { PORT: '3999' });
  assert.match(over.stdout, /port 3999/);
  assert.match(over.stdout, /port 4123/);
});

test('session-start.sh says "Dependencies: installed." only for a project with a package file, and gives a worktree local.properties', () => {
  const dir = project({ checks: [], fileChecks: [] }, { 'Cargo.toml': '', '.gitignore': '/.claude/worktrees/\nlocal.properties\n' });
  assert.doesNotMatch(run(dir, 'session-start.sh', [], '{}').stdout, /Dependencies/);
  writeFileSync(join(dir, 'local.properties'), 'sdk.dir=/sdk\n');
  const wt = join(dir, '.claude/worktrees/wt');
  const r = spawnSync('git', ['worktree', 'add', '-q', '-b', 'wt', wt], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.match(run(wt, 'session-start.sh', [], JSON.stringify({ cwd: wt })).stdout, /Copied from the main checkout: local\.properties\./);
  assert.equal(readFileSync(join(wt, 'local.properties'), 'utf8'), 'sdk.dir=/sdk\n');
});
