// env-sync.sh: .env.example, the local env file and the code list the same variables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, makeProject } from './helpers.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/shared/env-sync/all/.claude/checks/env-sync.sh');

function check(files) {
  const dir = makeProject(files);
  const r = spawnSync('bash', [script], { cwd: dir, encoding: 'utf8', env: cleanEnv() });
  return { status: r.status, out: r.stdout + r.stderr };
}

const code = 'const { STRIPE_KEY } = process.env;\nfetch(process.env.APP_URL);\nprocess.env.NODE_ENV;\nprocess.env.VITEST;\n';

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

test('env-sync ignores the order of the variables', () => {
  assert.equal(check({ '.env.local': 'B=1\nA=2\n', '.env.example': 'A=\nB=\n' }).status, 0);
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

test('env-sync reads the code only in the srcDirs of harness.json, but still sees what the project sets elsewhere', () => {
  const r = check({
    '.claude/harness.json': JSON.stringify({ srcDirs: { python: ['src'], node: ['lib'] } }),
    '.env.example': 'APP_URL=\n',
    'src/deep/m.py': 'import os\nos.getenv("APP_URL")\nos.getenv("FAKE_PORT")\n',
    'lib/a.ts': 'process.env.LIB_KEY;\n',
    'test.config.ts': 'export default { env: { FAKE_PORT: "1" } };\n',
    'scripts/tool.py': 'import os\nos.getenv("TOOL_ONLY")\n',
  });
  assert.equal(r.status, 1);
  assert.match(r.out, /The code reads LIB_KEY/);
  assert.doesNotMatch(r.out, /TOOL_ONLY|FAKE_PORT/);
});

test('env-sync skips the paths in .harness-env-sync-ignore', () => {
  const r = check({
    '.harness-env-sync-ignore': '# vendored skills\n.claude/skills/vendor*\n\n',
    '.env.example': 'APP_URL=\n',
    'app/a.ts': 'process.env.APP_URL;\n',
    '.claude/skills/vendor-x/s.mjs': 'process.env.VENDOR_KEY;\n',
    '.claude/skills/own/s.mjs': 'process.env.OWN_KEY;\n',
  });
  assert.equal(r.status, 1);
  assert.match(r.out, /The code reads OWN_KEY/);
  assert.doesNotMatch(r.out, /VENDOR_KEY/);
});

test('env-sync does not ask for the variables Claude Code or the system sets', () => {
  const r = check({
    '.env.example': 'APP_URL=\n',
    'app/a.ts': 'process.env.APP_URL; process.env.CLAUDE_PROJECT_DIR; process.env.USER; process.env.TMPDIR;\n',
  });
  assert.equal(r.status, 0, r.out);
});

test('env-sync needs no entry for a $NAME in .harness-env-sync-ignore, even with no .env.example', () => {
  const r = check({
    '.harness-env-sync-ignore': '$APP_TEST_FLAG  # set by the tests\n',
    'app/a.py': 'import os\nos.environ.get("APP_TEST_FLAG")\n',
  });
  assert.equal(r.status, 0, r.out);
  const missing = check({
    '.harness-env-sync-ignore': '$APP_TEST_FLAG\n',
    '.env.example': 'APP_URL=\n',
    'app/a.py': 'import os\nos.getenv("APP_TEST_FLAG")\nos.getenv("APP_OTHER")\n',
  });
  assert.equal(missing.status, 1);
  assert.match(missing.out, /The code reads APP_OTHER/);
  assert.doesNotMatch(missing.out, /APP_TEST_FLAG/);
});
