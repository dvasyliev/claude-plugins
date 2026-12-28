import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chooseModules } from '../tasks/lib/choose.mjs';
import { applies, checkPaths, checkStacks, combine, effective, mergeBy, renameModules } from '../tasks/lib/stacks.mjs';
import { ECOSYSTEMS } from '../tasks/lib/dependabot.mjs';

const cat = {
  stacks: {
    react: { language: 'js', srcDirs: ['src'] },
    nextjs: { language: 'js', excludes: ['react'], srcDirs: ['app'] },
    python: { language: 'python', srcDirs: ['app'] },
    node: { language: 'js', excludes: ['react', 'nextjs'], srcDirs: [] },
    electron: { language: 'js', addon: true, package: 'desktop', srcDirs: ['desktop/src'] },
  },
  groups: {
    shared: { stacks: null },
    js: { stacks: ['react', 'nextjs', 'node'] },
    web: { stacks: ['react', 'nextjs'] },
    python: { stacks: ['python'] },
  },
};

test('checkStacks', () => {
  assert.throws(() => checkStacks(cat, ['react', 'nextjs']), /excludes/);
  checkStacks(cat, ['nextjs', 'python']);
  assert.throws(() => checkStacks(cat, ['vue']), /unknown stack/);
  assert.throws(() => checkStacks(cat, []));
});

test('checkStacks allows node with a folder nextjs', () => {
  assert.doesNotThrow(() => checkStacks(cat, ['node', 'python', 'nextjs'], { nextjs: 'apps/reports' }));
});

test('checkStacks still refuses node and nextjs at the root', () => {
  assert.throws(() => checkStacks(cat, ['node', 'nextjs']), /stack "node" excludes "nextjs"/);
});

test('stackFolders on another stack fails', () => {
  assert.throws(() => checkStacks(cat, ['node', 'nextjs'], { node: 'x' }), /only nextjs may have a folder, not "node"/);
});

test('stackFolders on a stack that is not chosen fails', () => {
  assert.throws(() => checkStacks(cat, ['node'], { nextjs: 'apps/r' }), /"nextjs" is not a chosen stack/);
});

test('a bad folder path fails', () => {
  for (const folder of ['./apps/r', 'apps/r/', '/abs', 'a/../b', '.', 'a//b', 'apps/./x'])
    assert.throws(() => checkStacks(cat, ['node', 'nextjs'], { nextjs: folder }), /must be a path inside the repo/);
});

test('a folder app needs a js stack at the root', () => {
  assert.throws(() => checkStacks(cat, ['python', 'nextjs'], { nextjs: 'apps/r' }), /a folder app needs node at the root/);
});

test('electron with a folder app fails', () => {
  assert.throws(() => checkStacks(cat, ['node', 'nextjs', 'electron'], { nextjs: 'apps/r' }), /electron cannot be used with a folder app/);
});

test('applies', () => {
  assert.equal(applies({ stacks: ['js'] }, 'python', cat, () => false, {}), false);
  assert.equal(applies({ stacks: ['js'] }, 'react', cat, () => false, {}), true);
  assert.equal(applies({ stacks: ['python'] }, 'python', cat, () => false, {}), true);
  assert.equal(applies({}, 'python', cat, () => false, {}), true);
  const m = { by: { python: { detect: { files: ['tsconfig.json'] } } } };
  assert.equal(applies(m, 'python', cat, () => false, {}), false);
  assert.equal(applies(m, 'python', cat, (p) => p === 'tsconfig.json', {}), true);
  const d = { by: { react: { detect: { dependencies: ['x'] } } } };
  assert.equal(applies(d, 'react', cat, () => false, { dependencies: { x: '1' } }), true);
  assert.equal(applies(d, 'react', cat, () => false, {}), false);
});

test('applies: a module applies to its group\'s stacks unless it names its own', () => {
  const no = () => false;
  assert.equal(applies({ group: 'python' }, 'react', cat, no, {}), false);
  assert.equal(applies({ group: 'js' }, 'node', cat, no, {}), true);
  assert.equal(applies({ group: 'shared' }, 'python', cat, no, {}), true);
  assert.equal(applies({ group: 'web' }, 'node', cat, no, {}), false);
  assert.equal(applies({ group: 'js', stacks: ['react'] }, 'node', cat, no, {}), false);
  const tsc = { group: 'js', by: { node: { detect: { files: ['tsconfig.json'] } } } };
  assert.equal(applies(tsc, 'node', cat, no, {}), false);
  assert.equal(applies(tsc, 'react', cat, no, {}), true);
});

test('checkStacks: an add-on stack needs a stack of its language', () => {
  assert.throws(() => checkStacks(cat, ['electron']), /needs a js stack/);
  assert.throws(() => checkStacks(cat, ['python', 'electron']), /needs a js stack/);
  checkStacks(cat, ['node', 'electron']);
  checkStacks(cat, ['nextjs', 'electron']);
});

test('effective: on an add-on stack only by.<stack> fields are brought', () => {
  const m = { group: 'shared', required: true, scripts: { check: { command: 'x' } }, audit: ['a.md'],
    by: { js: { scripts: { lint: { command: 'y' } } }, electron: { gitignore: ['desktop/out/'] } } };
  const r = effective(m, 'electron', cat, { electron: ['desktop/src'] });
  assert.deepEqual(r, { group: 'shared', required: true, gitignore: ['desktop/out/'] });
});

test('applies: a language detect does not limit an add-on stack', () => {
  const m = { by: { js: { detect: { files: ['tsconfig.json'] } } } };
  assert.equal(applies(m, 'electron', cat, () => false, {}), true);
});

test('renameModules follows every rename, once each, and ends on a loop', () => {
  const renamed = { types: ['tsc', 'basedpyright'], old: 'types', jscpd: 'dupes', a: 'b', b: ['a', 'c'] };
  assert.deepEqual(renameModules(['core', 'old', 'types', 'jscpd'], renamed), ['core', 'tsc', 'basedpyright', 'dupes']);
  assert.deepEqual(renameModules(['a'], renamed), ['a', 'c']);
  assert.deepEqual(renameModules(['x'], undefined), ['x']);
});

test('effective', () => {
  const m = {
    stacks: ['js', 'python'],
    scripts: { d: { command: 'jscpd {srcDirs}' } },
    by: { python: { detect: {}, scripts: { v: { command: 'vulture {srcDirs}' } } } },
  };
  const r = effective(m, 'python', cat, { react: ['src'], python: ['app', 'tools'] });
  assert.equal(r.scripts.d.command, 'jscpd src app tools');
  assert.equal(r.scripts.v.command, 'vulture app tools');
  assert.deepEqual(Object.keys(r), ['scripts']);
  assert.equal(effective({ x: '{srcDirs}' }, 'react', cat, { react: [] }).x, '.');
});

test('mergeBy', () => {
  assert.deepEqual(
    mergeBy({ checks: [{ name: 'a', x: 1 }] }, { checks: [{ name: 'a', x: 2 }, { name: 'b' }] }).checks,
    [{ name: 'a', x: 2 }, { name: 'b' }],
  );
  assert.deepEqual(mergeBy({ l: ['a'], o: { p: 1 } }, { l: ['a', 'b'], o: { q: 2 } }), { l: ['a', 'b'], o: { p: 1, q: 2 } });
});

test('combine', () => {
  assert.throws(() => combine([{ scripts: { t: { command: 'tsc' } } }, { scripts: { t: { command: 'pyright' } } }]), /script "t" differs/);
  assert.throws(() => combine([{ checks: [{ name: 'c', command: 'a' }] }, { checks: [{ name: 'c', command: 'b' }] }]), /check "c" differs/);
  assert.deepEqual(combine([{ checks: [{ name: 'c' }] }, { checks: [{ name: 'c' }, { name: 'd' }] }]).checks, [{ name: 'c' }, { name: 'd' }]);
});

const real = JSON.parse(readFileSync(new URL('../modules.json', import.meta.url), 'utf8'));

test('a root module in the folder brings only its nextjs layer', () => {
  const r = effective(real.modules.core, 'nextjs', real, { nextjs: ['app'] }, { onlyStack: true });
  assert.deepEqual(r.audit, ['.claude/rules/harness/structure-nextjs.md']);
  assert.equal(r.checks, undefined);
  assert.equal(r.scripts, undefined);
});

test('chooseModules in a folder detects next-docs from the folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'harness-folder-'));
  mkdirSync(join(dir, 'apps/reports/node_modules/next/dist/docs'), { recursive: true });
  const has = (name) => existsSync(join(dir, 'apps/reports', name));
  const { modules } = chooseModules({ catalog: real, answers: { modules: ['oxlint'] }, stackIds: ['nextjs'],
    srcDirs: { nextjs: ['app'] }, pkg: {}, has, folder: 'apps/reports' });
  assert.ok(modules.some(([id]) => id === 'next-docs'));
});

test('dupes at the root covers the folder dirs', () => {
  const { modules } = chooseModules({ catalog: real, answers: { modules: ['dupes', 'oxlint'] }, stackIds: ['node'],
    srcDirs: { node: ['src'] }, pkg: {}, extraDirs: ['apps/reports/app'] });
  const dupes = modules.find(([id]) => id === 'dupes')[1];
  assert.match(dupes.scripts.dupes.command, /apps\/reports\/app/);
});

test('prettier is not a folder module', () => {
  const { modules } = chooseModules({ catalog: real, answers: { modules: ['prettier', 'oxlint'] }, stackIds: ['nextjs'],
    srcDirs: { nextjs: ['app'] }, pkg: {}, has: () => false, folder: 'apps/reports' });
  const prettier = modules.find(([id]) => id === 'prettier')[1];
  assert.equal(prettier.scripts, undefined);
  assert.equal(prettier.checks, undefined);
  assert.equal(prettier.devDependencies, undefined);
});

test('a folder name the shell would read is refused', () => {
  assert.doesNotThrow(() => checkPaths('srcDirs', ['.', 'src', 'apps/reports/app', '@scope/x', 'код']));
  for (const bad of ['a;b', 'a b', '$(id)', 'a`id`', "a'b", 'a|b', 'a&b']) assert.throws(() => checkPaths('srcDirs', [bad]), /may hold only/, bad);
});

test('each stack has a stack-*.md in core, with the same labels', () => {
  const core = new URL('../modules/shared/core/', import.meta.url);
  const filesOf = (layer) => {
    const rules = new URL(`${layer}/.claude/rules/harness/`, core);
    return existsSync(rules) ? readdirSync(rules).filter((f) => f.startsWith('stack-')).map((f) => new URL(f, rules)) : [];
  };
  for (const [id, { language }] of Object.entries(real.stacks)) {
    const files = [...filesOf(id), ...filesOf(language)];
    assert.ok(files.length > 0, `${id} has no stack-*.md`);
    for (const file of files)
      for (const label of ['Install', 'One test', 'Lint rules', 'Version', 'License'])
        assert.match(readFileSync(file, 'utf8'), new RegExp(`^- \\*\\*${label}:\\*\\* \\S`, 'm'), `${file.pathname} lacks ${label}`);
  }
});

test('the shared skills and rules name no stack\'s tools', () => {
  const rules = 'modules/shared/feature-workflow/all/.claude/rules/harness';
  const files = [
    ...['feature', 'audit', 'libraries', 'self-improve'].map((skill) => `skills/${skill}/SKILL.md`),
    `${rules}/feature-workflow.md`,
    `${rules}/plan-execution.md`,
    'modules/shared/core/all/.claude/rules/harness/structure.md',
  ];
  const tools = /\b(npm|npx|pnpm|uv|cargo|pytest|vitest|gradlew|xcodebuild|ruff|eslint|oxlint|package\.json|pyproject\.toml)\b/i;
  for (const file of files)
    for (const line of readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').split('\n')) assert.doesNotMatch(line, tools, file);
});

test('each language has its editor lists and its Dependabot package manager', () => {
  for (const { language } of Object.values(real.stacks)) {
    assert.ok(real.modules.editor.by[language]?.editor, `editor.by ${language}`);
    assert.ok(ECOSYSTEMS[language], `ECOSYSTEMS ${language}`);
  }
});
