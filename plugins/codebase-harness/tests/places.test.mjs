// places: pure path helpers for a stack placed in a folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePath, prefixRulePaths, folderIgnore, folderChecks, rootIgnores } from '../tasks/lib/places.mjs';

const F = 'apps/reports';

test('placePath', () => {
  assert.equal(placePath('app/page.tsx', '', 'nextjs'), 'app/page.tsx');
  assert.equal(placePath('app/page.tsx', F, 'nextjs'), 'apps/reports/app/page.tsx');
  assert.equal(placePath('.claude/rules/harness/tests-unit.md', F, 'nextjs'), '.claude/rules/harness/nextjs/tests-unit.md');
  assert.equal(placePath('.githooks/pre-push.d/full-tests', F, 'nextjs'), '.githooks/pre-push.d/full-tests');
  assert.equal(placePath('.githooks/pre-commit', F, 'nextjs'), '.githooks/pre-commit');
  assert.equal(placePath('.githooks/verify.sh', F, 'nextjs'), 'apps/reports/.githooks/verify.sh');
});

test('prefixRulePaths rewrites only the paths list', () => {
  const rule = '---\nname: x\npaths:\n  - "app/**"\n---\n\nBody "app/**"\n';
  assert.equal(prefixRulePaths(rule, F), '---\nname: x\npaths:\n  - "apps/reports/app/**"\n---\n\nBody "app/**"\n');
  assert.equal(prefixRulePaths('# Rule\n\nText\n', F), '---\npaths:\n  - "apps/reports/**"\n---\n# Rule\n\nText\n');
  assert.equal(prefixRulePaths('---\nname: x\n---\nText\n', F), '---\nname: x\npaths:\n  - "apps/reports/**"\n---\nText\n');
});

test('folderIgnore', () => {
  assert.equal(folderIgnore('/.next/', F), '/apps/reports/.next/');
  assert.equal(folderIgnore('!x', F), '!apps/reports/x');
  assert.equal(folderIgnore('node_modules', F), 'apps/reports/node_modules');
  assert.equal(folderIgnore('', F), '');
  assert.equal(folderIgnore('# c', F), '# c');
});

test('folderChecks', () => {
  assert.deepEqual(folderChecks([{ name: 'lint', script: 'lint' }], 'nextjs', F)[0], { name: 'lint-nextjs', command: 'npm --prefix apps/reports run -s lint' });
  const [c] = folderChecks([{ name: 'unit', script: 'test', turnScript: 'test:changed' }], 'nextjs', F);
  assert.equal(c.turnCommand, 'npm --prefix apps/reports run -s test:changed');
  const [f] = folderChecks([{ name: 'format', script: 'format:file', extensions: ['.ts'], blocking: true }], 'nextjs', F);
  assert.deepEqual(f, { name: 'format-nextjs', command: 'npm --prefix apps/reports run -s format:file', extensions: ['.ts'], blocking: true, paths: ['apps/reports/'] });
});

test('rootIgnores', () => {
  const oxlint = '{"ignorePatterns":["node_modules","dist","desktop"]}';
  assert.deepEqual(JSON.parse(rootIgnores('.oxlintrc.json', oxlint, [F])).ignorePatterns, ['node_modules', 'dist', 'desktop', F]);
  assert.equal(rootIgnores('.oxlintrc.json', oxlint, []), oxlint);
  assert.deepEqual(JSON.parse(rootIgnores('knip.json', '{"ignore":["a"]}', [F])).ignore, ['a', 'apps/reports/**']);
  assert.deepEqual(JSON.parse(rootIgnores('knip.json', '{}', [F])).ignore, ['apps/reports/**']);
  const vt = 'export default {\n  test: {\n    exclude: ["node_modules", "e2e"],\n  },\n};\n';
  assert.match(rootIgnores('vitest.config.mts', vt, [F]), /exclude: \["node_modules", "e2e", "apps\/reports"\]/);
  assert.equal(rootIgnores('.prettierignore', 'dist\n', [F]), 'dist\napps/reports/.next\napps/reports/next-env.d.ts\n');
  assert.equal(rootIgnores('README.md', 'x', [F]), 'x');
  for (const [p, t] of [['.oxlintrc.json', oxlint], ['knip.json', '{"ignore":["a"]}'], ['vitest.config.mts', vt], ['.prettierignore', 'dist\n']]) {
    const once = rootIgnores(p, t, [F]);
    assert.equal(rootIgnores(p, once, [F]), once);
  }
});
