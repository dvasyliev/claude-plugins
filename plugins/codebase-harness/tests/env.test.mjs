// env-sync.sh: .env.example, the local env file and the code list the same variables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, makeProject } from './helpers.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/shared/env-sync/all/.claude/checks/env-sync.sh');

function check(files) {
  const dir = makeProject(files);
  const r = spawnSync('bash', [script], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  return { status: r.status, out: r.stdout + r.stderr };
}

const code = 'const { STRIPE_KEY } = process.env;\nfetch(process.env.APP_URL);\nprocess.env.NODE_ENV;\n';

test('env-sync is green when the three agree, with any names and comments', () => {
  const r = check({
    '.env.local': 'STRIPE_KEY=secret\nAPP_URL=https://x\n',
    '.env.example': '# Stripe\nSTRIPE_KEY=\n# The app\nAPP_URL=\n',
    'app/a.ts': code,
  });
  assert.equal(r.status, 0, r.out);
});

test('env-sync names a variable missing from .env.example, never a value', () => {
  const r = check({ '.env.local': 'APP_URL=https://x\nSTRIPE_KEY=secret\n', '.env.example': 'APP_URL=\n', 'app/a.ts': code });
  assert.equal(r.status, 1);
  assert.match(r.out, /\.env\.local has STRIPE_KEY, which \.env\.example lacks/);
  assert.match(r.out, /The code reads STRIPE_KEY/);
  assert.doesNotMatch(r.out, /secret/);
});

test('env-sync fails for a variable .env.example sets but the local file lacks', () => {
  const r = check({ '.env.local': 'APP_URL=x\n', '.env.example': 'APP_URL=\nOLD_KEY=\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /\.env\.example has OLD_KEY, which \.env\.local lacks/);
});

test('env-sync needs no entry for a variable the project sets itself', () => {
  const r = check({
    '.env.local': 'APP_URL=x\n',
    '.env.example': 'APP_URL=\n',
    'package.json': '{"scripts":{"dev:fake":"APP_FAKE=1 next dev"}}',
    'test.config.ts': 'process.env.API_URL = "x";\nexport default { env: { FAKE_PORT: "1" } };\n',
    'tests/t.ts': 'process.env.APP_FAKE; process.env.API_URL; process.env.FAKE_PORT;\n',
  });
  assert.equal(r.status, 0, r.out);
});

test('env-sync fails when the two files list the variables in another order', () => {
  const r = check({ '.env.local': 'B=1\nA=2\n', '.env.example': 'A=\nB=\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /different order: run `bash \.claude\/scripts\/env-align\.sh`/);
});

test('env-sync reads Python code and a plain .env', () => {
  const r = check({ '.env': 'DB_URL=x\n', '.env.example': 'DB_URL=\n', 'app/m.py': 'import os\nos.getenv("DB_URL")\nos.environ["TOKEN"]\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /The code reads TOKEN/);
});

test('env-sync passes a project with no env at all, and asks for .env.example once one is used', () => {
  assert.equal(check({ 'app/a.ts': 'export {};\n' }).status, 0);
  const r = check({ 'app/a.ts': 'process.env.APP_URL;\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /\.env\.example is missing/);
});

const rename = join(dirname(script), '..', 'scripts', 'env-rename.sh');

test('env-rename renames in every env file and prints names, never values', () => {
  const dir = makeProject({ '.env.local': 'OLD_KEY=secret\nOTHER=1\n', '.env.example': '# The key\n# OLD_KEY=\n' });
  const r = spawnSync('bash', [rename, 'OLD_KEY=APP_KEY'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.env.local'), 'utf8'), 'APP_KEY=secret\nOTHER=1\n');
  assert.equal(readFileSync(join(dir, '.env.example'), 'utf8'), '# The key\n# APP_KEY=\n');
  assert.doesNotMatch(r.stdout + r.stderr, /secret/);
});

test('env-rename leaves a variable whose new name is taken', () => {
  const dir = makeProject({ '.env': 'A=1\nB=2\n' });
  const r = spawnSync('bash', [rename, 'A=B'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.match(r.stdout, /B is there already/);
  assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'A=1\nB=2\n');
});

const align = join(dirname(script), '..', 'scripts', 'env-align.sh');

test('env-align orders the local file as .env.example, with its comments and the local values', () => {
  const dir = makeProject({ '.env.local': '# old\nB=two\nA=one\n', '.env.example': '# Group A\nA=\n\n# Group B\nB=\n' });
  const r = spawnSync('bash', [align], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.env.local'), 'utf8'), '# Group A\nA=one\n\n# Group B\nB=two\n');
  assert.doesNotMatch(r.stdout + r.stderr, /one|two/);
});

test('env-align refuses when the files set different variables, and changes nothing', () => {
  const dir = makeProject({ '.env.local': 'A=one\nC=three\n', '.env.example': 'A=\n' });
  const r = spawnSync('bash', [align], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /\.env\.example lacks C/);
  assert.equal(readFileSync(join(dir, '.env.local'), 'utf8'), 'A=one\nC=three\n');
});

const remove = join(dirname(script), '..', 'scripts', 'env-remove.sh');

test('env-remove removes a variable from every env file, commented or not, and prints no value', () => {
  const dir = makeProject({ '.env.local': 'OLD=secret\nKEEP=1\n', '.env.example': '# Group\n# OLD=\nKEEP=\n' });
  const r = spawnSync('bash', [remove, 'OLD'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.env.local'), 'utf8'), 'KEEP=1\n');
  assert.equal(readFileSync(join(dir, '.env.example'), 'utf8'), '# Group\nKEEP=\n');
  assert.doesNotMatch(r.stdout + r.stderr, /secret/);
});

const toHost = join(dirname(script), '..', 'scripts', 'env-to-host.sh');

test('env-to-host sends the local value on stdin and never prints it', () => {
  const dir = makeProject({ '.env.local': 'TOKEN="s3cret"\n' });
  const r = spawnSync('bash', [toHost, 'TOKEN', '--', 'bash', '-c', 'cat > got'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, 'got'), 'utf8'), 's3cret');
  assert.doesNotMatch(r.stdout + r.stderr, /s3cret/);
  const missing = spawnSync('bash', [toHost, 'NOPE', '--', 'true'], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  assert.equal(missing.status, 1);
});
