// The rust stack, and local mode: the harness in a repository that is not the user's, with no change git sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply, cleanEnv, makeProject, snapshot } from './helpers.mjs';

const CARGO = { 'Cargo.toml': '[package]\nname = "smoke"\nversion = "0.1.0"\nedition = "2024"\n', 'src/main.rs': 'fn main() {}\n' };
const RUST = ['core', 'feature-workflow', 'rustfmt', 'clippy', 'cargo-test', 'rust-practices'];
const LOCAL = [...RUST, 'shell-practices', 'local'];
// The skills go into the home folder in local mode.
const home = () => ({ HOME: mkdtempSync(join(tmpdir(), 'harness-home-')) });
const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: cleanEnv() });
const json = (dir, path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const ok = (r) => assert.equal(r.status, 0, r.stdout + r.stderr);

test('the rust stack runs cargo as written and needs no package.json', () => {
  const dir = makeProject(CARGO);
  ok(apply(dir, { stacks: ['rust'], modules: [...RUST, 'security', 'dependency-updates', 'libraries', 'releases'], pluginIds: [] }));
  assert.deepEqual(json(dir, '.claude/settings.json').env, { CARGO_BUILD_JOBS: '4' });
  const harness = json(dir, '.claude/harness.json');
  assert.deepEqual(harness.checks.map((c) => c.command), ['cargo fmt --check', 'cargo clippy --all-targets -- -D warnings', 'cargo test']);
  assert.deepEqual(harness.fileChecks.map((c) => [c.command, c.extensions]), [['bash .claude/checks/rustfmt-file.sh', ['rs']]]);
  for (const path of ['package.json', '.claude/rules/harness/libraries.md']) assert.ok(!existsSync(join(dir, path)), path);
  for (const path of ['.githooks/pre-push.d/audit-packages-rust', '.claude/rules/harness/package-audit-rust.md', '.claude/rules/harness/skills-rust.md']) assert.ok(existsSync(join(dir, path)), path);
  assert.deepEqual(readFileSync(join(dir, '.github/dependabot.yml'), 'utf8').match(/package-ecosystem: .*/g), ['package-ecosystem: github-actions', 'package-ecosystem: cargo']);
});

test('local mode: git sees no change, and a second run writes the same', () => {
  const dir = makeProject({
    ...CARGO, '.gitignore': '/target\n', 'package.json': '{"name":"x"}', '.mcp.json': '{}', '.vscode/settings.json': '{}', 'skills-lock.json': '{"skills":{}}',
    '.claude/settings.json': '{"permissions":{}}', '.claude/rules/harness.md': 'Written by the codebase-harness plugin\n', '.claude/harness.md': 'theirs\n', '.claude/rules/harness/hooks.md': 'theirs\n',
  });
  const env = home();
  const r = apply(dir, { stacks: ['rust'], modules: [...LOCAL, 'security', 'editor', 'pre-commit'], pluginIds: [] }, env);
  ok(r);
  assert.match(r.stdout, /leaves out security, editor, pre-commit/);
  assert.match(r.stdout, /hooks\.md: the project has its own in git/);
  assert.equal(git(dir, 'status', '--porcelain'), '');
  assert.equal(spawnSync('git', ['config', 'core.hooksPath'], { cwd: dir, env: cleanEnv() }).status, 1);
  assert.deepEqual(json(dir, '.claude/settings.local.json').attribution, { commit: '', pr: '', sessionUrl: false });
  const harness = json(dir, '.claude/harness.json');
  assert.equal(harness.skillsScope, 'user');
  assert.deepEqual(harness.modules.filter((m) => ['security', 'editor', 'pre-commit'].includes(m)), []);
  assert.ok(harness.paths.every((p) => p.startsWith('.claude/')), harness.paths.join());
  assert.ok(existsSync(join(dir, '.claude/rules/harness/local.md')));
  const first = snapshot(dir);
  const exclude = readFileSync(join(dir, '.git/info/exclude'), 'utf8');
  ok(apply(dir, {}, env));
  assert.deepEqual(snapshot(dir), first);
  assert.equal(readFileSync(join(dir, '.git/info/exclude'), 'utf8'), exclude);
  assert.equal(git(dir, 'status', '--porcelain'), '');
});

test('local mode keeps the settings the user has in settings.local.json', () => {
  const dir = makeProject({ ...CARGO, '.gitignore': '.claude/\n' });
  mkdirSync(join(dir, '.claude'));
  writeFileSync(join(dir, '.claude/settings.local.json'), '{"permissions":{"allow":["Bash(ls)"]}}');
  ok(apply(dir, { stacks: ['rust'], modules: LOCAL, pluginIds: [] }, home()));
  assert.deepEqual(json(dir, '.claude/settings.local.json').permissions, { allow: ['Bash(ls)'] });
});

test('local mode fails before it writes anything where it cannot work', () => {
  const answers = { stacks: ['rust'], modules: LOCAL, pluginIds: [] };
  const fails = (dir, message, passed = answers) => {
    const before = snapshot(dir);
    const r = apply(dir, passed, home());
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, message);
    assert.deepEqual(snapshot(dir), before);
  };
  fails(makeProject({ 'package.json': '{"name":"x"}' }), /does not support the node stack/, { ...answers, stacks: ['node'] });
  const tracked = makeProject({ ...CARGO, '.claude/settings.local.json': '{}' });
  // A developer's global gitignore may name the file.
  git(tracked, 'add', '-f', '.claude/settings.local.json');
  fails(tracked, /settings\.local\.json, which git tracks/);
  const noGit = makeProject(CARGO);
  rmSync(join(noGit, '.git'), { recursive: true });
  fails(noGit, /needs a git repository/);
  const shared = makeProject(CARGO);
  ok(apply(shared, { stacks: ['rust'], modules: RUST, pluginIds: [] }));
  fails(shared, /cannot be turned on/);
  const local = makeProject(CARGO);
  ok(apply(local, answers, home()));
  fails(local, /cannot be turned off/, { modules: RUST });
});

const PATH = `${process.env.PATH}:${join(homedir(), '.cargo/bin')}`;
const noRustfmt = spawnSync('rustfmt', ['--version'], { env: { ...process.env, PATH } }).status !== 0 && 'rustfmt is not installed';
test('rustfmt-file.sh formats only the given file, with the edition and rustfmt.toml of the project', { skip: noRustfmt }, () => {
  const script = join(import.meta.dirname, '../modules/rust/rustfmt/all/.claude/checks/rustfmt-file.sh');
  const dir = makeProject({
    'Cargo.toml': '[workspace]\nmembers = ["app"]\n\n[workspace.package]\nedition = "2024"\n',
    'rustfmt.toml': 'tab_spaces = 2\n',
    'app/Cargo.toml': '[package]\nname = "app"\nedition.workspace = true\n',
    'app/src/main.rs': 'mod other;\nasync fn a( ) { b( ) }\nfn main( ) {\n        a( );\n}\n',
    'app/src/other.rs': 'fn  x( ) {}\n',
    'app/src/broken.rs': 'fn (\n',
  });
  const run = (path) => spawnSync('bash', [script, join(dir, path)], { encoding: 'utf8', env: cleanEnv({ PATH }) });
  ok(run('app/src/main.rs'));
  assert.match(readFileSync(join(dir, 'app/src/main.rs'), 'utf8'), /^async fn a\(\) \{\n {2}b\(\)\n\}/m);
  assert.equal(readFileSync(join(dir, 'app/src/other.rs'), 'utf8'), 'fn  x( ) {}\n');
  assert.notEqual(run('app/src/broken.rs').status, 0);
  assert.equal(readFileSync(join(dir, 'app/src/broken.rs'), 'utf8'), 'fn (\n');
});

test('the swift stack in local mode builds and tests through one script, and leaves the format check out without .swift-format', () => {
  const dir = makeProject({ 'Package.swift': '// swift-tools-version: 6.0\n' });
  ok(apply(dir, { stacks: ['swift'], modules: ['core', 'local', 'ui-check', 'swift-format', 'swift-build', 'swift-test', 'swift-practices', 'ci'], pluginIds: [] }, home()));
  const harness = json(dir, '.claude/harness.json');
  assert.deepEqual(harness.checks.map((c) => c.command), ['bash .claude/checks/swift-check.sh build', 'bash .claude/checks/swift-check.sh test']);
  assert.deepEqual(harness.modules.filter((m) => ['swift-format', 'ci'].includes(m)), []);
  assert.ok(existsSync(join(dir, '.claude/rules/harness/skills-swift.md')));
  assert.equal(git(dir, 'status', '--porcelain', '--', '.claude'), '');
});

test('swift-format comes with the project\'s .swift-format, and its hook lints only the changed files at the end of a turn', () => {
  const dir = makeProject({ 'Package.swift': '// swift-tools-version: 6.0\n', '.swift-format': '{}' });
  ok(apply(dir, { stacks: ['swift'], modules: ['core', 'swift-build'], pluginIds: [] }));
  const harness = json(dir, '.claude/harness.json');
  const format = harness.checks.find((c) => c.name === 'swift-format');
  assert.deepEqual([format.command, format.turnCommand], ['bash .claude/checks/swift-format.sh all', 'bash .claude/checks/swift-format.sh changed']);
  assert.deepEqual(harness.fileChecks.map((c) => c.extensions), [['swift']]);
});

test('the android stack in local mode compiles and tests through gradlew, with ktlint on Kotlin files', () => {
  const dir = makeProject({ 'settings.gradle.kts': '' });
  ok(apply(dir, { stacks: ['android'], modules: ['core', 'local', 'ui-check', 'ktlint', 'android-build', 'android-test', 'android-practices', 'ci'], pluginIds: [] }, home()));
  const harness = JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));
  assert.deepEqual(harness.checks.map((c) => c.command), ['bash .claude/checks/ktlint.sh all', 'bash .claude/checks/android-check.sh build', 'bash .claude/checks/android-check.sh test']);
  assert.deepEqual(harness.modules.filter((m) => m === 'ci'), []);
  assert.deepEqual(harness.fileChecks.map((c) => c.extensions), [['kt', 'kts']]);
  assert.ok(existsSync(join(dir, '.claude/rules/harness/skills-android.md')));
});

test('ci runs a Swift project on macOS and an Android one on Linux, and dependabot names their packages', () => {
  for (const [files, stack, runner, ecosystem] of [[{ 'Package.swift': '// swift-tools-version: 6.0\n' }, 'swift', 'macos-latest', 'swift'], [{ 'settings.gradle.kts': '' }, 'android', 'ubuntu-latest', 'gradle']]) {
    const dir = makeProject(files);
    ok(apply(dir, { stacks: [stack], modules: ['core', `${stack}-build`, 'ci', 'dependency-updates'], pluginIds: [] }, home()));
    assert.match(readFileSync(join(dir, '.github/workflows/ci.yml'), 'utf8'), new RegExp(`runs-on: ${runner}`));
    assert.match(readFileSync(join(dir, '.github/dependabot.yml'), 'utf8'), new RegExp(`package-ecosystem: ${ecosystem}\n`));
  }
});

test('harness.md names the full check in a project without package.json', () => {
  const dir = makeProject({ 'Cargo.toml': '[package]\nname = "a"\nversion = "0.1.0"\n' });
  ok(apply(dir, { stacks: ['rust'], modules: ['core', 'clippy'], pluginIds: [] }));
  assert.match(readFileSync(join(dir, '.claude/rules/harness/harness.md'), 'utf8'), /^bash \.claude\/hooks\/check-all\.sh --force /m);
  assert.ok(existsSync(join(dir, '.claude/rules/harness/stack-rust.md')));
});
