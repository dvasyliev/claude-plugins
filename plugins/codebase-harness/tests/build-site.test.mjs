// tests/build-site.sh of the playwright module on Next.js: builds only when what the build reads changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, makeProject } from './helpers.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules', 'web', 'playwright', 'nextjs', 'tests', 'build-site.sh');

// A project whose `next` logs each command into next.log; `next build` writes BUILD_ID and a fetch cache.
function setup() {
  const dir = makeProject({ 'package.json': '{"name":"smoke","private":true}', 'app/page.tsx': 'export default 1;\n', 'tests/home.spec.ts': 'one\n', '.gitignore': '.next\nnode_modules\nnext.log\n' });
  cpSync(SCRIPT, join(dir, 'tests', 'build-site.sh'));
  const bin = join(dir, 'node_modules', '.bin', 'next');
  mkdirSync(dirname(bin), { recursive: true });
  writeFileSync(bin, '#!/bin/sh\necho "$*" >> next.log\nif [ "$1" = build ]; then mkdir -p .next/cache/fetch-cache && echo id > .next/BUILD_ID; fi\n');
  chmodSync(bin, 0o755);
  return dir;
}

function start(dir, env = {}, ...vars) {
  const r = spawnSync('sh', ['tests/build-site.sh', '3001', ...vars], { cwd: dir, encoding: 'utf8', env: cleanEnv({ PATH: `${join(dir, 'node_modules', '.bin')}:${process.env.PATH}`, ...env }) });
  assert.equal(r.status, 0, r.stderr);
  const log = readFileSync(join(dir, 'next.log'), 'utf8').trim().split('\n');
  return log.filter((l) => l === 'build').length;
}

test('build-site builds once, then reuses the build while only test files change', () => {
  const dir = setup();
  assert.equal(start(dir), 1);
  assert.equal(start(dir), 1);
  writeFileSync(join(dir, 'tests', 'home.spec.ts'), 'two\n');
  writeFileSync(join(dir, 'tests', 'new.spec.ts'), 'three\n');
  assert.equal(start(dir), 1);
  assert.equal(existsSync(join(dir, '.next', 'cache', 'fetch-cache')), false, 'the fetch cache of the last run goes');
  assert.match(readFileSync(join(dir, 'next.log'), 'utf8'), /^start -p 3001$/m);
});

test('build-site builds again when the code, a .env file or a named variable changes', () => {
  const dir = setup();
  assert.equal(start(dir), 1);
  writeFileSync(join(dir, 'app', 'page.tsx'), 'export default 2;\n');
  assert.equal(start(dir), 2);
  writeFileSync(join(dir, '.env.local'), 'A=1\n');
  assert.equal(start(dir), 3);
  assert.equal(start(dir, { API_URL: 'x' }, 'API_URL'), 4);
  assert.equal(start(dir, { API_URL: 'x' }, 'API_URL'), 4);
  assert.equal(start(dir, { API_URL: 'y' }, 'API_URL'), 5);
  assert.equal(start(dir, { NEXT_PUBLIC_A: '1' }), 6);
});
