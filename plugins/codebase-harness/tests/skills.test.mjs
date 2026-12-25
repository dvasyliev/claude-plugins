// Other authors' skills: the skills rule each stack gets, and the feature skill naming none of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptedAudits, auditSkill, auditedSkills, chosenSkills, failedAudits, projectSkills, skillCommand, skillDir } from '../tasks/lib/skills.mjs';
import { NODE_PKG, REACT_PKG, apply, makeProject } from './helpers.mjs';

const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
// With an HTTP client, so python-resilience comes too.
const PYPROJECT = '[project]\nname = "app"\nversion = "0.1.0"\ndependencies = ["requests>=2"]\n';

test('each practices module writes its skills rule on its stacks', () => {
  const py = makeProject({ 'pyproject.toml': PYPROJECT });
  let r = apply(py, { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(py, '.claude/rules/harness/skills-python.md'), /^---\npaths:\n {2}- "\*\*\/\*\.py"\n---\n/);
  assert.match(read(py, '.claude/rules/harness/skills-python.md'), /`python-resilience`/);
  assert.doesNotMatch(read(py, '.claude/rules/harness/skills-python.md'), /python-error-handling|python-anti-patterns|python-project-structure/);

  const web = makeProject({ 'package.json': REACT_PKG });
  r = apply(web, { stacks: ['react'], modules: ['core', 'oxlint', 'react-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(web, '.claude/rules/harness/skills-react.md'), /^---\npaths:\n(?: {2}- ".+"\n)*? {2}- "src\/\*\*"\n(?: {2}- ".+"\n)*---\n/);
  assert.match(read(web, '.claude/rules/harness/skills-react.md'), /`frontend-design`/);
  assert.equal(existsSync(join(web, '.claude/rules/harness/browser-check.md')), false);

  const desk = makeProject({ 'package.json': NODE_PKG, 'tsconfig.json': '{"include":["src"]}' });
  r = apply(desk, { stacks: ['node', 'electron'], modules: ['core', 'tsc', 'prettier', 'oxlint', 'node-practices', 'react-practices'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(desk, '.claude/rules/harness/skills-node.md'), /^---\npaths:\n {2}- "\*\*\/\*\.\{js,mjs,cjs,ts,mts,cts\}"\n---\n/);
  assert.match(read(desk, '.claude/rules/harness/skills-electron.md'), /^---\npaths:\n {2}- "desktop\/\*\*"\n---\n/);
  assert.match(read(desk, '.claude/rules/harness/skills-electron.md'), /agent-browser@0\.43\.0/);
  assert.equal(read(desk, '.claude/rules/harness/skills-react.md'), read(web, '.claude/rules/harness/skills-react.md'));
});

test('playwright writes the browser-check rule with the screenshot steps', () => {
  const web = makeProject({ 'package.json': REACT_PKG });
  const r = apply(web, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(read(web, '.claude/rules/harness/browser-check.md'), /npx playwright-cli -s=<feature> open/);
  assert.match(read(web, '.claude/rules/harness/browser-check.md'), /## Screenshots/);
});

test("the feature skill names no stack and no other author's skill", () => {
  const text = ['skills/feature/SKILL.md', 'skills/feature/references/deep-spec.md']
    .map((file) => read(plugin, file)).join('\n').replaceAll('react-practices', '').replaceAll('electron-app', '');
  for (const word of ['react', 'next\\.?js', 'electron', 'python', 'node', 'playwright-cli', 'frontend-design', 'shadcn', 'vercel-', 'web-design-guidelines', 'agent-browser'])
    assert.doesNotMatch(text, new RegExp(`\\b${word}`, 'i'), word);
});

test('a skill entry gives its install command and folder in each scope', () => {
  const entry = { repo: 'wshobson/agents', skill: 'python-code-style' };
  assert.equal(skillCommand(entry, 'project'), 'npx -y skills@1.8.1 add wshobson/agents --skill python-code-style -a claude-code --copy -y');
  assert.equal(skillCommand(entry, 'user'), 'npx -y skills@1.8.1 add wshobson/agents --skill python-code-style -a claude-code --copy -y -g');
  assert.equal(skillDir('x', 'project', '/h'), '.claude/skills/x');
  assert.equal(skillDir('x', 'user', '/h'), '/h/.claude/skills/x');
});

test('chosenSkills drops an unmatched when, a skipped name and a duplicate', () => {
  const entries = [
    { repo: 'a/b', skill: 'one' },
    { repo: 'a/b', skill: 'two', when: { files: ['x'] } },
    { repo: 'a/b', skill: 'three' },
    { repo: 'a/b', skill: 'one' },
  ];
  assert.deepEqual(chosenSkills(entries, () => false, ['three']).map((e) => e.skill), ['one']);
  assert.deepEqual(chosenSkills(entries, () => true, []).map((e) => e.skill), ['one', 'two', 'three']);
});

const PY_SKILLS = ['python-code-style', 'python-resilience', 'python-testing-patterns'];
const PY_USER = { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'], skillsScope: 'user' };
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const tmpHome = (files = {}) => {
  const home = mkdtempSync(join(tmpdir(), 'harness-home-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), text);
  }
  return home;
};
const owned = (home) => json(join(home, '.claude/codebase-harness/skills.json')).owned;
const overrides = (path) => (existsSync(path) ? json(path).skillOverrides : undefined);

test('user scope owns new skills and turns them off for the user, on for the project', () => {
  const home = tmpHome();
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  const r = apply(dir, PY_USER, { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(owned(home), [...PY_SKILLS].sort());
  assert.deepEqual(overrides(join(home, '.claude/settings.json')), Object.fromEntries(PY_SKILLS.map((s) => [s, 'off'])));
  assert.deepEqual(overrides(join(dir, '.claude/settings.json')), Object.fromEntries(PY_SKILLS.map((s) => [s, 'on'])));
  assert.equal(existsSync(join(dir, '.claude/skills')), false);
  const harness = json(join(dir, '.claude/harness.json'));
  assert.equal(harness.skillsScope, 'user');
  assert.ok(!harness.paths.some((p) => p.includes('.claude/skills/') || p.startsWith(home)), harness.paths.join('\n'));
});

test("user scope keeps the user's settings", () => {
  const home = tmpHome({
    '.claude/settings.json': JSON.stringify({ model: 'opus', skillOverrides: { 'python-code-style': 'name-only' } }),
    '.claude/skills/python-resilience/SKILL.md': 'mine',
  });
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  const r = apply(dir, PY_USER, { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  const settings = json(join(home, '.claude/settings.json'));
  assert.equal(settings.model, 'opus');
  assert.equal(settings.skillOverrides['python-code-style'], 'name-only');
  assert.equal('python-resilience' in settings.skillOverrides, false);
  assert.equal(owned(home).includes('python-resilience'), false);
  assert.ok(r.stdout.includes('python-resilience: you installed it in ~/.claude/skills; the harness uses your copy'), r.stdout);
});

test('user scope is idempotent', () => {
  const home = tmpHome({ '.claude/skills/python-resilience/SKILL.md': 'mine' });
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  const state = () => [owned(home), readFileSync(join(home, '.claude/settings.json'), 'utf8'), readFileSync(join(dir, '.claude/settings.json'), 'utf8')];
  assert.match(apply(dir, PY_USER, { HOME: home }).stdout, /python-resilience: you installed it/);
  const first = state();
  const r = apply(dir, PY_USER, { HOME: home });
  assert.deepEqual(state(), first);
  assert.doesNotMatch(r.stdout, /you installed it/, 'the note comes once, on the run that chose the skill');
});

test('user scope skips a skill whose when does not match', () => {
  const home = tmpHome();
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'react-practices'], skillsScope: 'user' }, { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(owned(home).includes('shadcn'), false);
  assert.equal('shadcn' in overrides(join(home, '.claude/settings.json')), false);
  assert.equal('shadcn' in overrides(join(dir, '.claude/settings.json')), false);
  assert.ok(owned(home).includes('frontend-design'));
});

test("switching back to project scope keeps the on lines and the project's own", () => {
  const home = tmpHome();
  const dir = makeProject({ 'pyproject.toml': PYPROJECT, '.claude/settings.json': JSON.stringify({ skillOverrides: { mine: 'off' } }) });
  assert.equal(apply(dir, PY_USER, { HOME: home }).status, 0);
  const homeSettings = readFileSync(join(home, '.claude/settings.json'), 'utf8');
  const r = apply(dir, { skillsScope: 'project' }, { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(overrides(join(dir, '.claude/settings.json')), { mine: 'off', ...Object.fromEntries(PY_SKILLS.map((s) => [s, 'on'])) });
  assert.equal(readFileSync(join(home, '.claude/settings.json'), 'utf8'), homeSettings);
  assert.deepEqual(owned(home), [...PY_SKILLS].sort());
  assert.ok(r.stdout.includes(`machine skills the harness owns: ${[...PY_SKILLS].sort().join(', ')}; setup offers to remove them`), r.stdout);
});

test('a project copy of a chosen skill is noted once in user scope', () => {
  const home = tmpHome();
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  assert.equal(apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] }, { HOME: home }).status, 0);
  mkdirSync(join(dir, '.claude/skills/python-code-style'), { recursive: true });
  writeFileSync(join(dir, '.claude/skills/python-code-style/SKILL.md'), 'x');
  const r = apply(dir, { skillsScope: 'user' }, { HOME: home });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes('.claude/skills/python-code-style: the copy in ~/.claude/skills wins; setup asks whether to delete this one'), r.stdout);
  assert.doesNotMatch(r.stdout, /python-code-style: no module needs it/);
  assert.equal(existsSync(join(dir, '.claude/skills/python-code-style/SKILL.md')), true);
});

test('skipSkills leaves a skill out in both scopes', () => {
  for (const skillsScope of ['project', 'user']) {
    const home = tmpHome();
    const dir = makeProject({ 'pyproject.toml': PYPROJECT });
    const r = apply(dir, { ...PY_USER, skillsScope, skipSkills: ['python-resilience'] }, { HOME: home });
    assert.equal(r.status, 0, r.stderr);
    const harness = json(join(dir, '.claude/harness.json'));
    assert.equal(harness.skills.includes('python-resilience'), false, skillsScope);
    assert.deepEqual(harness.skipSkills, ['python-resilience']);
    if (skillsScope === 'user') {
      assert.equal(owned(home).includes('python-resilience'), false);
      assert.equal('python-resilience' in overrides(join(dir, '.claude/settings.json')), false);
    }
  }
});

test('project scope turns its chosen skills on, so an off for the whole machine does not hide them', () => {
  const dir = makeProject({ 'pyproject.toml': PYPROJECT });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] }, { HOME: tmpHome() });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(overrides(join(dir, '.claude/settings.json')), Object.fromEntries(PY_SKILLS.map((s) => [s, 'on'])));
});

test('failedAudits finds a failed audit or a high risk, not a warning', () => {
  assert.deepEqual(failedAudits([{ status: 'pass', riskLevel: 'LOW' }, { status: 'warn', riskLevel: 'MEDIUM' }, { status: 'pass' }]), []);
  assert.equal(failedAudits([{ status: 'fail' }, { status: 'warn', riskLevel: 'HIGH' }, { status: 'pass', riskLevel: 'CRITICAL' }]).length, 3);
});

test('auditedSkills drops a skill an audit fails, keeps an installed one unchecked, and notes what it could not check', async () => {
  const urls = [];
  const audits = async (url) => {
    urls.push(url);
    if (url.endsWith('/bad')) return [{ provider: 'Snyk', status: 'fail', riskLevel: 'HIGH' }];
    if (url.endsWith('/unknown')) return null;
    if (url.endsWith('/offline')) throw new Error('fetch failed');
    return [{ provider: 'Socket', status: 'pass' }];
  };
  const notes = [];
  const skills = ['good', 'bad', 'unknown', 'offline', 'present'].map((skill) => ({ repo: 'owner/repo@v1.2.3', skill }));
  const kept = await auditedSkills(skills, { installed: (e) => e.skill === 'present', notes, audits });
  assert.deepEqual(kept.map((e) => e.skill), ['good', 'unknown', 'offline', 'present']);
  assert.ok(urls.every((u) => u.startsWith('https://skills.sh/api/v1/skills/audit/owner/repo/')), urls.join());
  assert.ok(!urls.some((u) => u.endsWith('/present')));
  assert.equal(notes.length, 3);
  assert.match(notes.find((n) => n.startsWith('bad:')), /not installed.*Snyk: fail, HIGH/);
});

test('auditSkill gives failed, passed, unaudited or unknown', async () => {
  const entry = { repo: 'owner/repo', skill: 'x' };
  assert.deepEqual(await auditSkill(entry, async () => [{ provider: 'Socket', status: 'fail' }]), { verdict: 'failed', why: 'Socket: fail' });
  assert.deepEqual(await auditSkill(entry, async () => [{ provider: 'Snyk', status: 'warn', riskLevel: 'MEDIUM' }]), { verdict: 'passed' });
  assert.deepEqual(await auditSkill(entry, async () => null), { verdict: 'unaudited' });
  assert.deepEqual(await auditSkill(entry, async () => { throw new Error('offline'); }), { verdict: 'unknown', why: 'offline' });
});

test('auditSkill accepts a failure the catalog entry accepts at that provider and risk level, and fails it at any other', async () => {
  const entry = { repo: 'owner/repo', skill: 'x', accepted: [{ provider: 'Snyk', riskLevel: 'HIGH', why: 'reads cookies by design' }] };
  const snyk = (riskLevel) => async () => [{ provider: 'Snyk', status: 'fail', riskLevel }, { provider: 'Socket', status: 'pass' }];
  assert.deepEqual(await auditSkill(entry, snyk('HIGH')), { verdict: 'accepted', why: 'Snyk: fail, HIGH (accepted: reads cookies by design)' });
  assert.deepEqual(await auditSkill(entry, snyk('CRITICAL')), { verdict: 'failed', why: 'Snyk: fail, CRITICAL' });
  assert.deepEqual(await auditSkill(entry, async () => [{ provider: 'Snyk', status: 'fail', riskLevel: 'HIGH' }, { provider: 'Runlayer', status: 'fail', riskLevel: 'HIGH' }]), { verdict: 'failed', why: 'Runlayer: fail, HIGH' });
  const notes = [];
  const kept = await auditedSkills([entry], { installed: () => false, notes, audits: snyk('HIGH') });
  assert.deepEqual(kept, [entry]);
  assert.deepEqual(notes, []);
});

test('acceptedAudits maps each catalog skill to the audit failures it accepts', () => {
  const dir = makeProject({ 'modules.json': JSON.stringify({ modules: { a: { skills: [{ repo: 'o/r', skill: 'x', accepted: [{ provider: 'Snyk', riskLevel: 'HIGH', why: 'w' }] }, { repo: 'o/r', skill: 'y' }] } } }) });
  assert.deepEqual(acceptedAudits(join(dir, 'modules.json')), { x: [{ provider: 'Snyk', riskLevel: 'HIGH', why: 'w' }] });
});

test("projectSkills lists the project's skills, installed before the harness too, and in user scope only the machine skills the project turns on", () => {
  const lock = (skills) => JSON.stringify({ skills: Object.fromEntries(skills.map(([name, source, type = 'github']) => [name, { source, sourceType: type }])) });
  const dir = makeProject({
    'skills-lock.json': lock([['from-lock', 'owner/one'], ['local-path', './skills', 'local']]),
    '.claude/skills/from-lock/SKILL.md': '',
    '.claude/skills/by-hand/SKILL.md': '',
    '.claude/harness.json': JSON.stringify({ skillsScope: 'user', skills: ['machine', 'missing'] }),
  });
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(home, '.agents'));
  writeFileSync(join(home, '.agents/.skill-lock.json'), lock([['machine', 'owner/two'], ['other', 'owner/three']]));
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    assert.deepEqual(projectSkills(home), [
      { skill: 'from-lock', repo: 'owner/one', scope: 'project', harness: false },
      { skill: 'local-path', repo: undefined, scope: 'project', harness: false },
      { skill: 'by-hand', repo: undefined, scope: 'project', harness: false },
      { skill: 'machine', repo: 'owner/two', scope: 'user', harness: true },
      { skill: 'missing', repo: undefined, scope: 'user', harness: true },
    ]);
    writeFileSync('.claude/harness.json', JSON.stringify({ skillsScope: 'project', skills: ['from-lock'] }));
    assert.deepEqual(projectSkills(home).map((e) => [e.skill, e.harness]), [['from-lock', true], ['local-path', false], ['by-hand', false]]);
  } finally {
    process.chdir(cwd);
  }
});
