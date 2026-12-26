// verify.sh: a second run in the same worktree waits for the first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv } from './helpers.mjs';

const VERIFY = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/web/playwright/all/.githooks/verify.sh');

// A repo whose fake `npx playwright test` logs its start and end.
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'verify-lock-'));
  spawnSync('git', ['init', '-q'], { cwd: dir, env: cleanEnv() });
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'npx'), '#!/bin/sh\necho start >> run.log\nsleep 1\necho end >> run.log\n');
  chmodSync(join(dir, 'bin', 'npx'), 0o755);
  return dir;
}
const env = (dir) => cleanEnv({ PATH: `${join(dir, 'bin')}:${process.env.PATH}` });
const run = (dir) => new Promise((resolve) => spawn('sh', [VERIFY, 'x'], { cwd: dir, env: env(dir) }).on('close', resolve));
const log = (dir) => readFileSync(join(dir, 'run.log'), 'utf8');

test('a second run waits for the first, and the lock is released', async () => {
  const dir = setup();
  assert.deepEqual(await Promise.all([run(dir), run(dir)]), [0, 0]);
  assert.equal(log(dir), 'start\nend\nstart\nend\n');
  assert.equal(existsSync(join(dir, '.git', 'e2e-lock')), false);
});

test('a lock left by a dead run is taken over', async () => {
  const dir = setup();
  mkdirSync(join(dir, '.git', 'e2e-lock'));
  writeFileSync(join(dir, '.git', 'e2e-lock', 'pid'), '999999999\n');
  assert.equal(await run(dir), 0);
  assert.equal(log(dir), 'start\nend\n');
});
