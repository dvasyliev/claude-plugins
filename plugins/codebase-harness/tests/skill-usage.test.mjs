// tasks/skill-usage.mjs: which harness skills no session invoked in the last 30 days, from fixture transcripts in a temp HOME.
// And that a skill removed as unused (`removedSkills`) stays removed on the next apply.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, apply, makeProject } from './helpers.mjs';
import { skillUsage } from '../tasks/skill-usage.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tasks', 'skill-usage.mjs');
const NOW = Date.parse('2026-12-11T12:00:00Z');
const ago = (days, now = NOW) => new Date(now - days * 864e5).toISOString();
const SKILLS = ['old-used', 'old-unused', 'old-slash', 'old-subagent', 'young-unused', 'unknown-date'];

// A project whose harness.json (committed with the given dates) lists the skills.
function project(dates, now = NOW) {
  const dir = realpathSync(makeProject({ 'README.md': 'x' }));
  const git = (date, ...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: cleanEnv({ GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e.x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e.x' }) });
  mkdirSync(join(dir, '.claude'), { recursive: true });
  const listed = [];
  for (const [skill, days] of dates) {
    listed.push(skill);
    writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify({ skills: listed }));
    git(ago(days, now), 'add', '.claude/harness.json');
    git(ago(days, now), 'commit', '-q', '-m', `add ${skill}`);
  }
  return dir;
}

const toolUse = (skill, days, now) => JSON.stringify({ type: 'assistant', timestamp: ago(days, now), message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } });
const slash = (skill, days, now) => JSON.stringify({ type: 'user', timestamp: ago(days, now), message: { content: `<command-message>${skill}</command-message>\n<command-name>/${skill}</command-name>` } });

function transcripts(home, dir, files) {
  const folder = join(home, '.claude/projects', dir.replace(/[^A-Za-z0-9]/g, '-'));
  for (const [name, lines] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), lines.join('\n') + '\n');
  }
}

const DATES = [['old-used', 90], ['old-unused', 80], ['old-slash', 70], ['old-subagent', 60], ['young-unused', 10]];

test('counts Skill calls, slash commands and subagent files; skips young and unknown-date skills', async () => {
  const home = mkdtempSync(join(tmpdir(), 'usage-home-'));
  const dir = project(DATES);
  // unknown-date: in harness.json but never committed.
  writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify({ skills: SKILLS }));
  transcripts(home, dir, {
    'a.jsonl': [toolUse('plugin:old-used', 2), 'not json {{ "Skill"', slash('old-slash', 3), toolUse('old-unused', 45)],
    'a/subagents/agent-1.jsonl': [toolUse('old-subagent', 5)],
  });
  const r = await skillUsage(dir, { home, now: NOW });
  assert.equal(r.transcripts, true);
  assert.deepEqual(r.unused.map((u) => u.skill), ['old-unused'], 'a call 45 days ago does not count; young and unknown skills are skipped');
  assert.match(r.unused[0].installed, /^2026-09-2\d$/);
  assert.deepEqual(r.used, ['old-used', 'old-slash', 'old-subagent']);
});

test('no transcripts folder: no output', async () => {
  const home = mkdtempSync(join(tmpdir(), 'usage-home-'));
  const dir = project(DATES);
  const r = await skillUsage(dir, { home, now: NOW });
  assert.equal(r.transcripts, false);
  const cli = spawnSync('node', [SCRIPT, dir], { encoding: 'utf8', env: cleanEnv({ HOME: home }) });
  assert.equal(cli.status, 0);
  assert.equal(cli.stdout, '');
});

test('prints one line, or all skills used, or JSON', () => {
  const home = mkdtempSync(join(tmpdir(), 'usage-home-'));
  // The CLI uses the real clock, so the dates are relative to it.
  const now = Date.now();
  const dir = project([['old-used', 90], ['old-unused', 80]], now);
  const run = (...args) => spawnSync('node', [SCRIPT, dir, ...args], { encoding: 'utf8', env: cleanEnv({ HOME: home }) }).stdout.trim();
  transcripts(home, dir, { 'a.jsonl': [toolUse('old-used', 1, now)] });
  assert.match(run(), /^unused 30 days: old-unused \(installed \d{4}-\d\d-\d\d\)$/);
  assert.deepEqual(JSON.parse(run('--json')).unused.map((u) => u.skill), ['old-unused']);
  transcripts(home, dir, { 'b.jsonl': [slash('old-unused', 2, now)] });
  assert.equal(run(), 'all skills used');
});

test('a skill removed as unused stays removed on the next apply', () => {
  const dir = makeProject({ 'package.json': '{"name":"app","private":true,"type":"module"}' });
  const answers = { stacks: ['node'], modules: ['core', 'oxlint', 'node-practices'] };
  const run = (extra) => {
    const r = apply(dir, { ...answers, ...extra });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));
  };
  assert.ok(run({}).skills.includes('modern-javascript-patterns'));
  const removed = run({ removedSkills: ['modern-javascript-patterns'] });
  assert.equal(removed.skills.includes('modern-javascript-patterns'), false);
  assert.deepEqual(removed.removedSkills, ['modern-javascript-patterns']);
  const again = run({});
  assert.equal(again.skills.includes('modern-javascript-patterns'), false, 'an update with no answer keeps it removed');
  assert.deepEqual(again.removedSkills, ['modern-javascript-patterns']);
  const back = run({ removedSkills: [] });
  assert.ok(back.skills.includes('modern-javascript-patterns'), 'dropping it from the answer brings it back');
  assert.equal('removedSkills' in back, false);
});
