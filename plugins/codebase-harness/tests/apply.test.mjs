// apply.mjs answers: stacks in place of one framework, and the checks on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { moduleFiles } from '../tasks/lib/files.mjs';
import { pluginPlan } from '../tasks/lib/plugins.mjs';
import { renameModules } from '../tasks/lib/stacks.mjs';
import { ALL_REACT, NEXT_PKG, REACT_PKG, apply, applyFrom, makeProject, snapshot } from './helpers.mjs';

const harnessJson = (dir) => JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8'));

test('a second run with no answers changes nothing, libraries defaults included', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'libraries', 'react-practices'] }).status, 0);
  const first = snapshot(dir);
  assert.equal(apply(dir, {}).status, 0);
  assert.deepEqual(snapshot(dir), first);
});

test('next-docs gives the next-devtools tools to the next-debugger agent only, and an update takes its server back', () => {
  const answers = { stacks: ['nextjs'], modules: ['core', 'eslint', 'next-docs'] };
  const dir = makeProject({ 'package.json': NEXT_PKG, 'node_modules/next/dist/docs/index.md': '# docs\n' });
  const old = join(mkdtempSync(join(tmpdir(), 'harness-old-')), 'plugin');
  cpSync(join(dirname(fileURLToPath(import.meta.url)), '..'), old, { recursive: true });
  const catalog = JSON.parse(readFileSync(join(old, 'modules.json'), 'utf8'));
  catalog.modules['next-docs'].mcpServers = { 'next-devtools': { command: 'npx', args: ['-y', 'next-devtools-mcp@0.4.0'] } };
  writeFileSync(join(old, 'modules.json'), JSON.stringify(catalog));
  assert.equal(applyFrom(join(old, 'tasks', 'apply.mjs'), dir, answers).status, 0);
  assert.ok(readFileSync(join(dir, '.mcp.json'), 'utf8').includes('next-devtools'));

  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(dir, '.mcp.json')), false);
  assert.match(readFileSync(join(dir, '.claude/agents/next-debugger.md'), 'utf8'), /^---\nname: next-debugger\n[\s\S]*mcpServers:\n {2}- next-devtools:/);
});

test('an old harness.json with framework becomes stacks', () => {
  const old = { framework: 'react', modules: ['core', 'oxlint'] };
  const dir = makeProject({ 'package.json': REACT_PKG, '.claude/harness.json': JSON.stringify(old) });
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  const json = harnessJson(dir);
  assert.deepEqual(json.stacks, ['react']);
  assert.deepEqual(json.srcDirs, { react: ['src'] });
  assert.equal('framework' in json, false);
});

test('stacks that exclude each other fail', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react', 'nextjs'], modules: ['core', 'oxlint'] });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /excludes/);
});

test('a stack without a linter fails', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core'] });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /one linter for react/);
});

test('old module names become their new ones, and the split core modules are added', () => {
  const old = { stacks: ['react'], modules: ['core', 'oxlint', 'unused', 'jscpd'] };
  const dir = makeProject({ 'package.json': REACT_PKG, '.claude/harness.json': JSON.stringify(old) });
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  const json = harnessJson(dir);
  for (const id of ['knip', 'dupes', 'prettier', 'tsc']) assert.ok(json.modules.includes(id), id);
  for (const id of ['unused', 'jscpd', 'vulture', 'deptry']) assert.ok(!json.modules.includes(id), id);
  const names = json.checks.map((c) => c.name);
  for (const name of ['knip', 'dupes', 'types', 'format']) assert.ok(names.includes(name), name);
});

test('passed answers with old module names are renamed too', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'unused', 'jscpd', 'e2e'] });
  assert.equal(r.status, 0, r.stderr);
  const json = harnessJson(dir);
  for (const id of ['knip', 'dupes', 'playwright']) assert.ok(json.modules.includes(id), id);
  for (const id of ['unused', 'jscpd', 'e2e']) assert.ok(!json.modules.includes(id), id);
});

test('a react + python project with the old modules updates to the new ones that apply, and again changes nothing', () => {
  const old = {
    stacks: ['react', 'python'],
    srcDirs: { python: ['app'] },
    modules: ['core', 'oxlint', 'ruff', 'types', 'unused', 'unit', 'best-practices', 'resilience', 'e2e', 'imports'],
  };
  const dir = makeProject({
    'package.json': REACT_PKG,
    'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n',
    '.claude/harness.json': JSON.stringify(old),
  });
  assert.equal(apply(dir, {}).status, 0);
  const json = harnessJson(dir);
  const expected = ['core', 'oxlint', 'ruff', 'file-size', 'prettier', 'tsc', 'basedpyright', 'knip', 'vulture', 'deptry', 'vitest', 'pytest',
    'react-practices', 'python-practices', 'playwright', 'import-linter'];
  assert.deepEqual([...json.modules].sort(), [...expected].sort());
  // The same checks and commands the old combined modules gave, the Python ones on the Python folders only.
  const commands = Object.fromEntries(json.checks.map((c) => [c.name, c.command]));
  assert.deepEqual(
    {
      types: commands.types, knip: commands.knip, test: commands.test,
      basedpyright: commands.basedpyright, vulture: commands.vulture, deptry: commands.deptry,
      imports: commands.imports, pytest: commands.pytest, 'file-size': commands['file-size'],
    },
    {
      types: 'npm run -s typecheck', knip: 'npm run -s knip', test: 'npm run -s test',
      basedpyright: 'uv run basedpyright', vulture: 'uv run vulture app --min-confidence 80',
      deptry: 'uv run deptry . --experimental-namespace-package', imports: 'uv run lint-imports',
      pytest: 'uv run pytest -n 4 || [ $? -eq 5 ]', 'file-size': 'bash .claude/checks/file-size.sh app',
    },
  );
  const files = (d) => Object.fromEntries(readdirSync(d, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.parentPath.includes('.git/') && !e.parentPath.endsWith('.git'))
    .map((e) => [join(e.parentPath, e.name), readFileSync(join(e.parentPath, e.name), 'utf8')]));
  const before = files(dir);
  const again = apply(dir, {});
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(files(dir), before);
});

test('an old python project with core and ruff keeps the file-size check after an update', () => {
  const old = { stacks: ['python'], srcDirs: { python: ['app'] }, modules: ['core', 'ruff'] };
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n', '.claude/harness.json': JSON.stringify(old) });
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  const json = harnessJson(dir);
  assert.ok(json.modules.includes('file-size'));
  assert.equal(json.checks.find((c) => c.name === 'file-size')?.command, 'bash .claude/checks/file-size.sh app');
});

test('a module whose group covers none of the chosen stacks is not written, even when passed', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'vulture', 'node-practices', 'next-docs'] });
  assert.equal(r.status, 0, r.stderr);
  const json = harnessJson(dir);
  for (const id of ['vulture', 'node-practices', 'next-docs']) assert.ok(!json.modules.includes(id), id);
  assert.ok(!json.checks.some((c) => c.name === 'vulture'));
});

test('every module is in a group, its files are in modules/<group>/<module>/, and every folder there is a module', () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(readFileSync(join(plugin, 'modules.json'), 'utf8'));
  for (const [id, m] of Object.entries(catalog.modules)) {
    assert.ok(m.group in catalog.groups, `${id}: group ${m.group}`);
    for (const group of Object.keys(catalog.groups))
      if (group !== m.group) assert.ok(!existsSync(join(plugin, 'modules', group, id)), `${id} is in modules/${group}/`);
  }
  for (const group of readdirSync(join(plugin, 'modules'))) {
    assert.ok(group in catalog.groups, `modules/${group}/ is no group`);
    for (const id of readdirSync(join(plugin, 'modules', group)))
      assert.equal(catalog.modules[id]?.group, group, `modules/${group}/${id}/ belongs to no module`);
  }
  for (const [old, next] of Object.entries(catalog.renamed))
    for (const id of [next].flat()) assert.ok(id in catalog.modules || id in catalog.renamed, `${old} -> ${id}`);
});

test('no renamed name is also a module, and every renamed name resolves to modules only', () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(readFileSync(join(plugin, 'modules.json'), 'utf8'));
  for (const old of Object.keys(catalog.renamed)) {
    assert.ok(!(old in catalog.modules), `${old} is renamed and a module`);
    for (const id of renameModules([old], catalog.renamed)) assert.ok(id in catalog.modules, `${old} -> ${id}`);
  }
});

// A fake `npm` on PATH logs its arguments instead of installing.
function fakeNpm() {
  const bin = mkdtempSync(join(tmpdir(), 'harness-bin-'));
  symlinkSync(process.execPath, join(bin, 'node'));
  const log = join(bin, 'npm.log');
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho "$@" >> "${log}"\n`);
  chmodSync(join(bin, 'npm'), 0o755);
  return { PATH: `${bin}:/usr/bin:/bin`, log };
}

test('size-limit and its file plugin install as one pinned pair, and not again once the project has them', () => {
  const answers = { stacks: ['react'], modules: ['core', 'oxlint', 'page-speed'] };
  const dir = makeProject({ 'package.json': REACT_PKG });
  const npm = fakeNpm();
  const r = apply(dir, answers, { PATH: npm.PATH, HARNESS_NO_INSTALL: '' });
  assert.equal(r.status, 0, r.stderr);
  const install = readFileSync(npm.log, 'utf8');
  assert.match(install, / size-limit@14\.3\.0\b/);
  assert.match(install, / @size-limit\/file@14\.3\.0\b/);
  const pkg = JSON.parse(REACT_PKG);
  pkg.devDependencies = { ...pkg.devDependencies, 'size-limit': '^14.3.0', '@size-limit/file': '^14.3.0' };
  const has = makeProject({ 'package.json': JSON.stringify(pkg) });
  const again = fakeNpm();
  assert.equal(apply(has, answers, { PATH: again.PATH, HARNESS_NO_INSTALL: '' }).status, 0);
  const second = existsSync(again.log) ? readFileSync(again.log, 'utf8') : '';
  assert.doesNotMatch(second, /size-limit/);
});

test('every npx -y in the catalog and the module files names an exact version', () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  const files = [join(plugin, 'modules.json'), ...readdirSync(join(plugin, 'modules'), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name))];
  const pinned = /^(@[^/\s]+\/)?[^@\s]+@\d+\.\d+\.\d+$/;
  let seen = 0;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    // `npx -y <pkg>`, `npx -y -p <pkg> -p <pkg>`, and an MCP server's "args": ["-y", "<pkg>"].
    for (const [, flags] of text.matchAll(/npx -y((?: -p \S+)+| [^\s<"`]+)/g)) {
      for (const pkg of flags.trim().split(/\s+/).filter((w) => w !== '-p')) {
        seen++;
        assert.match(pkg, pinned, `${file}: npx -y ${pkg}`);
      }
    }
    for (const [, pkg] of text.matchAll(/\["-y", "([^"]+)"/g)) {
      seen++;
      assert.match(pkg, pinned, `${file}: args -y ${pkg}`);
    }
  }
  assert.ok(seen > 5, `only ${seen} npx calls found`);
});

test('the old frontend-harness .gitignore header is replaced in place by the new one', () => {
  const dir = makeProject({
    'package.json': REACT_PKG,
    '.gitignore': '# Added by the frontend-harness plugin\n/test-results/\n',
  });
  const r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'e2e'] });
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(join(dir, '.gitignore'), 'utf8');
  assert.equal(text.split('# Added by the codebase-harness plugin').length, 2);
  assert.ok(!text.includes('frontend-harness'));
  assert.equal(text.split('/test-results/').length, 2);
});

test('a project script under another extension is not the harness file; a config under another extension is', () => {
  const dir = makeProject({
    'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n',
    '.claude/hooks/check-all.py': 'print("project hook")\n',
    'commitlint.config.js': 'module.exports = {};\n',
  });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'commitlint'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, '.claude/hooks/check-all.sh')));
  assert.equal(readFileSync(join(dir, '.claude/hooks/check-all.py'), 'utf8'), 'print("project hook")\n');
  assert.doesNotMatch(r.stdout, /check-all/);
  assert.equal(existsSync(join(dir, 'commitlint.config.mjs')), false);
  assert.match(r.stdout, /commitlint\.config\.mjs: the project has it as commitlint\.config\.js/);
});

test('only the hooks the harness writes are made executable, not the project files next to them', () => {
  const dir = makeProject({
    'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n',
    '.claude/hooks/guard.py': 'print("project hook")\n',
    '.githooks/notes.txt': 'project notes\n',
  });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'commitlint'] });
  assert.equal(r.status, 0, r.stderr);
  const mode = (path) => statSync(join(dir, path)).mode & 0o777;
  assert.equal(mode('.claude/hooks/guard.py'), 0o644);
  assert.equal(mode('.githooks/notes.txt'), 0o644);
  assert.equal(mode('.claude/hooks/check-all.sh'), 0o755);
  assert.equal(mode('.githooks/commit-msg'), 0o755);
});

test('MCP args the harness added last time are replaced whole, in the harness order', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'page-speed'] }).status, 0);
  // An earlier version added the server with @latest.
  const latest = ['-y', 'chrome-devtools-mcp@latest', '--isolated'];
  const json = harnessJson(dir);
  json.merged['.mcp.json'].mcpServers['chrome-devtools'].args = latest;
  writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify(json));
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  mcp.mcpServers['chrome-devtools'].args = latest;
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify(mcp));
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  const args = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers['chrome-devtools'].args;
  assert.deepEqual(args, ['-y', 'chrome-devtools-mcp@1.12.0', '--isolated']);
});

test('an MCP server the project runs its own way stays as it is, on this update and the next', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'page-speed'] }).status, 0);
  const own = { 'chrome-devtools': { command: 'sh', args: ['-c', 'exec ./proxy.sh'] } };
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: own }));
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\.mcp\.json: the project's own chrome-devtools server stays/);
  assert.deepEqual(mcpServers(dir), own);
  assert.equal(apply(dir, {}).status, 0);
  assert.deepEqual(mcpServers(dir), own);
  assert.equal(apply(dir, { modules: ['core', 'oxlint'] }).status, 0);
  assert.deepEqual(mcpServers(dir), own);
});

test('an agent the project moved to a subfolder is updated there, with no second copy, and goes with its module', () => {
  const dir = makeProject({ 'package.json': NEXT_PKG, 'node_modules/next/dist/docs/index.md': '# docs\n' });
  assert.equal(apply(dir, { stacks: ['nextjs'], modules: ['core', 'eslint', 'next-docs'] }).status, 0);
  const [from, to] = ['.claude/agents/next-debugger.md', '.claude/agents/common/next-debugger.md'].map((path) => join(dir, path));
  const text = readFileSync(from, 'utf8');
  mkdirSync(dirname(to));
  // An earlier version wrote another last line.
  const old = text.replace('Nothing else.', 'Only that.');
  writeFileSync(to, old);
  rmSync(from);
  const json = harnessJson(dir);
  json.base['.claude/agents/next-debugger.md'] = old;
  writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify(json));
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(from), false);
  assert.equal(readFileSync(to, 'utf8'), text);
  // The module is on by itself while Next.js ships its docs.
  rmSync(join(dir, 'node_modules/next/dist/docs'), { recursive: true });
  assert.equal(apply(dir, { modules: ['core', 'eslint'] }).status, 0);
  assert.equal(existsSync(to), false);
});

test('every raw.githubusercontent.com download in the catalog names a tag or commit, not a branch', () => {
  const catalog = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'modules.json'), 'utf8');
  const urls = catalog.match(/https:\/\/raw\.githubusercontent\.com\/[^\s"]+/g) ?? [];
  for (const url of urls) assert.doesNotMatch(url.split('/')[5], /^(master|main|HEAD)$/, url);
});

test('every raw.githubusercontent.com URL, docker image and npx -y in skills/ names a tag, commit or exact version', () => {
  const skills = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills');
  const files = readdirSync(skills, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name));
  let urls = 0;
  let images = 0;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const [url] of text.matchAll(/https:\/\/raw\.githubusercontent\.com\/[^\s"'`)]+/g)) {
      urls++;
      assert.match(url.split('/')[5], /^(v?\d+(\.\d+)*|[0-9a-f]{40})$/, `${file}: ${url}`);
    }
    for (const [, flags] of text.matchAll(/npx -y((?: -p \S+)+| [^\s<"`]+)/g)) {
      for (const pkg of flags.trim().split(/\s+/).filter((w) => w !== '-p')) {
        assert.match(pkg, /^(@[^/\s]+\/)?[^@\s]+@\d+\.\d+\.\d+$/, `${file}: npx -y ${pkg}`);
      }
    }
    for (const [image] of text.matchAll(/docker run [^\n`]*/g)) {
      images++;
      assert.match(image, / [\w./-]+:v?\d+\.\d+\.\d+ /, `${file}: ${image}`);
    }
  }
  assert.ok(urls > 0 && images > 0, `found ${urls} raw URLs and ${images} docker images in skills/`);
});

test('ci writes the workflow; dependency-updates lists only the package managers of the chosen stacks', () => {
  const ecosystems = (dir) => [...readFileSync(join(dir, '.github/dependabot.yml'), 'utf8').matchAll(/package-ecosystem: (\S+)/g)].map((m) => m[1]);
  const pyproject = '[project]\nname = "app"\n';
  const both = makeProject({ 'package.json': REACT_PKG, 'pyproject.toml': pyproject });
  let r = apply(both, { stacks: ['react', 'python'], modules: ['core', 'oxlint', 'ruff', 'ci', 'dependency-updates'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(both, '.github/workflows/ci.yml')));
  assert.deepEqual(ecosystems(both), ['github-actions', 'npm', 'uv']);
  assert.equal(readFileSync(join(both, '.github/dependabot.yml'), 'utf8').match(/default-days: 3/g).length, 3, 'each ecosystem waits 3 days');
  const python = makeProject({ 'pyproject.toml': pyproject });
  r = apply(python, { stacks: ['python'], modules: ['core', 'ruff', 'dependency-updates'] });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(ecosystems(python), ['github-actions', 'uv']);
  r = apply(python, { modules: ['core', 'ruff'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(join(python, '.github')), 'the file and its folders go with the module');
});

test('modules that bring the same path must bring the same text', () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  const modules = join(plugin, 'modules');
  const catalog = JSON.parse(readFileSync(join(plugin, 'modules.json'), 'utf8'));
  // The stacks a module applies to (its own `stacks` may name languages), the ones a file in its <folder>/ is written on
  // (an add-on stack takes only its own folder), and whether two files can be in one project: some stack of each, the same
  // or two that do not exclude each other.
  const stacksOf = (id) => {
    const m = catalog.modules[id];
    const names = m.stacks ?? catalog.groups[m.group].stacks ?? Object.keys(catalog.stacks);
    return Object.keys(catalog.stacks).filter((s) => names.includes(s) || names.includes(catalog.stacks[s].language));
  };
  const excludes = (a, b) => catalog.stacks[a].excludes?.includes(b) || catalog.stacks[b].excludes?.includes(a);
  const fileStacks = (id, folder) =>
    stacksOf(id).filter((s) => (catalog.stacks[s].addon ? folder === s : ['all', catalog.stacks[s].language, s].includes(folder)));
  const together = (a, b) => a.some((x) => b.some((y) => !excludes(x, y)));
  const sources = {};
  for (const group of readdirSync(modules)) {
    for (const id of readdirSync(join(modules, group))) {
      const root = join(modules, group, id);
      for (const d of readdirSync(root, { recursive: true, withFileTypes: true })) {
        if (!d.isFile() || d.name === '.DS_Store') continue;
        const file = join(d.parentPath, d.name);
        const [folder, ...rest] = relative(root, file).split(sep);
        // Only <module>/all|<language>|<stack>/ folders bring project files.
        if (!['all', 'js', 'python', ...Object.keys(catalog.stacks)].includes(folder)) continue;
        const from = ((sources[rest.join('/')] ??= {})[id] ??= { files: [], stacks: [] });
        from.files.push(file);
        from.stacks.push(...fileStacks(id, folder));
      }
    }
  }
  for (const [path, byModule] of Object.entries(sources)) {
    const ids = Object.keys(byModule);
    for (const [i, a] of ids.entries()) {
      for (const b of ids.slice(i + 1)) {
        if (!together(byModule[a].stacks, byModule[b].stacks)) continue;
        const texts = new Set([...byModule[a].files, ...byModule[b].files].map((f) => readFileSync(f, 'utf8')));
        assert.equal(texts.size, 1, `${path} comes from both ${a} and ${b} with different text`);
      }
    }
  }
});

test('playwright keeps e2eOn: push by default, the answer survives an update, and goes with the module', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  let r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(harnessJson(dir).e2eOn, 'push');
  r = apply(dir, { e2eOn: 'ci' });
  assert.equal(r.status, 0, r.stderr);
  r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(harnessJson(dir).e2eOn, 'ci', 'the answer survives an update');
  r = apply(dir, { modules: ['core', 'oxlint'] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal('e2eOn' in harnessJson(dir), false);
});

test('e2eOn ci-weekly adds the weekly run to ci.yml, and another answer takes it back', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const ci = () => readFileSync(join(dir, '.github/workflows/ci.yml'), 'utf8');
  const run = (answers) => {
    const r = apply(dir, answers);
    assert.equal(r.status, 0, r.stderr);
  };
  run({ stacks: ['react'], modules: ['core', 'oxlint', 'ci', 'playwright'], e2eOn: 'ci' });
  const plain = ci();
  assert.doesNotMatch(plain, /schedule:|workflow_dispatch:/);
  run({ e2eOn: 'ci-weekly' });
  assert.match(ci(), /\n  pull_request:\n  schedule:\n    - cron: "0 4 \* \* 1".*\n  workflow_dispatch:\n\npermissions:/);
  const weekly = ci();
  run({});
  assert.equal(ci(), weekly, 'an update changes nothing');
  run({ e2eOn: 'ci' });
  assert.equal(ci(), plain);
});

test('releases applies the script, the step and the release script; releaseOn defaults to push', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  let r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'releases'] });
  assert.equal(r.status, 0, r.stderr);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.release, 'node .githooks/release.mjs');
  assert.equal(pkg.scripts.prepare, 'git config core.hooksPath .githooks');
  for (const path of ['.githooks/pre-push', '.githooks/pre-push.d/releases', '.githooks/release.mjs']) {
    assert.ok(statSync(join(dir, path)).mode & 0o100, `${path} is executable`);
  }
  assert.equal(harnessJson(dir).releaseOn, 'push');
  r = apply(dir, { releaseOn: 'manual' });
  assert.equal(r.status, 0, r.stderr);
  r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(harnessJson(dir).releaseOn, 'manual', 'the answer survives an update');
  r = apply(dir, { modules: ['core', 'oxlint'] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal('releaseOn' in harnessJson(dir), false);
});

test('removing releases keeps the dispatcher while playwright stays, and removes it with both gone', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  let r = apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'playwright', 'releases'] });
  assert.equal(r.status, 0, r.stderr);
  r = apply(dir, { modules: ['core', 'oxlint', 'playwright'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, '.githooks/pre-push')));
  assert.ok(!existsSync(join(dir, '.githooks/pre-push.d/releases')));
  assert.ok(!existsSync(join(dir, '.githooks/release.mjs')));
  r = apply(dir, { modules: ['core', 'oxlint'] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(join(dir, '.githooks/pre-push')));
});

test("an edited structure.md keeps the project's line after the rewrite", () => {
  const copy = mkdtempSync(join(tmpdir(), 'harness-plugin-'));
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const name of ['modules', 'modules.json', 'tasks', '.claude-plugin']) cpSync(join(plugin, name), join(copy, name), { recursive: true });
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  const rule = join(dir, '.claude', 'rules', 'harness', 'structure.md');
  // Not at the end: two edits at the same spot would conflict.
  writeFileSync(rule, readFileSync(rule, 'utf8').replace('# Structure\n', '# Structure\n\n- Project line.\n'));
  appendFileSync(join(copy, 'modules', 'shared', 'core', 'all', '.claude', 'rules', 'harness', 'structure.md'), '\n## Growing\n');
  const r = applyFrom(join(copy, 'tasks', 'apply.mjs'), dir, answers);
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(rule, 'utf8');
  assert.ok(text.includes('- Project line.'));
  assert.ok(text.includes('## Growing'));
  assert.ok(!text.includes('<<<<<<<'));
});

// A copy of the plugin whose template files a test may change.
const pluginCopy = () => {
  const copy = mkdtempSync(join(tmpdir(), 'harness-plugin-'));
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const name of ['modules', 'modules.json', 'tasks', '.claude-plugin']) cpSync(join(plugin, name), join(copy, name), { recursive: true });
  return copy;
};

test('a JSON file the project reformatted and extended takes the harness change by key, without a conflict', () => {
  const copy = pluginCopy();
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  const path = join(dir, '.oxlintrc.json');
  const project = JSON.parse(readFileSync(path, 'utf8'));
  project.ignorePatterns.push('generated');
  project.rules.eqeqeq = 'error';
  writeFileSync(path, JSON.stringify(project, null, 4));
  const template = join(copy, 'modules', 'js', 'oxlint', 'all', '.oxlintrc.json');
  const harness = JSON.parse(readFileSync(template, 'utf8'));
  harness.ignorePatterns.push('build');
  writeFileSync(template, JSON.stringify(harness));
  const r = applyFrom(join(copy, 'tasks', 'apply.mjs'), dir, answers);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /merge conflicts/);
  const merged = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(merged.ignorePatterns, [...harness.ignorePatterns.slice(0, -1), 'generated', 'build']);
  assert.equal(merged.rules.eqeqeq, 'error');
});

test('a JSON file whose merge changes nothing keeps the project formatting', () => {
  const copy = pluginCopy();
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  const path = join(dir, '.oxlintrc.json');
  const project = JSON.parse(readFileSync(path, 'utf8'));
  project.rules.eqeqeq = 'error';
  const text = JSON.stringify(project, null, 4);
  writeFileSync(path, text);
  const template = join(copy, 'modules', 'js', 'oxlint', 'all', '.oxlintrc.json');
  writeFileSync(template, JSON.stringify(JSON.parse(readFileSync(template, 'utf8'))));
  const r = applyFrom(join(copy, 'tasks', 'apply.mjs'), dir, answers);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(path, 'utf8'), text);
});

test('an ignore file keeps the lines both the project and the harness added at its end', () => {
  const copy = pluginCopy();
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint', 'prettier'] };
  assert.equal(apply(dir, answers).status, 0);
  appendFileSync(join(dir, '.prettierignore'), 'generated\n');
  appendFileSync(join(copy, 'modules', 'js', 'prettier', 'react', '.prettierignore'), 'build\n');
  const r = applyFrom(join(copy, 'tasks', 'apply.mjs'), dir, answers);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /merge conflicts/);
  const text = readFileSync(join(dir, '.prettierignore'), 'utf8');
  assert.match(text, /^generated$/m);
  assert.match(text, /^build$/m);
  assert.ok(!text.includes('<<<<<<<'));
});

test('javascript.md is written on react, nextjs and node, and not on python alone', () => {
  const next = '{"name":"smoke","private":true,"dependencies":{"next":"16.0.0","react":"19.2.0","react-dom":"19.2.0"}}';
  const cases = [
    [{ 'package.json': REACT_PKG }, { stacks: ['react'], modules: ['core', 'oxlint'] }, true],
    [{ 'package.json': next }, { stacks: ['nextjs'], modules: ['core', 'eslint'] }, true],
    [{ 'package.json': '{}' }, { stacks: ['node'], modules: ['core', 'oxlint'] }, true],
    [{ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n' }, { stacks: ['python'], modules: ['core', 'ruff'] }, false],
  ];
  for (const [files, answers, expected] of cases) {
    const dir = makeProject(files);
    const r = apply(dir, answers);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(existsSync(join(dir, '.claude/rules/harness/javascript.md')), expected, answers.stacks[0]);
  }
});

test('ruff.toml selects the security rules and BLE001, and lets tests assert', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, '..', 'modules', 'python', 'ruff', 'all', 'ruff.toml'), 'utf8');
  const select = text.match(/^select = \[(.*)\]$/m)[1];
  for (const code of ['S', 'BLE001']) assert.ok(select.includes(`"${code}"`), code);
  assert.match(text, /^"\*\*\/\{tests,test\}\/\*\*" = \["S101"\]$/m);
});

test('a Next.js project with src/app gets src as its folder, one without gets the root folders', () => {
  const inSrc = makeProject({ 'package.json': NEXT_PKG, 'src/app/page.tsx': '' });
  assert.equal(apply(inSrc, { stacks: ['nextjs'], modules: ['core', 'eslint'] }).status, 0);
  assert.deepEqual(harnessJson(inSrc).srcDirs, { nextjs: ['src'] });
  const atRoot = makeProject({ 'package.json': NEXT_PKG, 'app/page.tsx': '' });
  assert.equal(apply(atRoot, { stacks: ['nextjs'], modules: ['core', 'eslint'] }).status, 0);
  assert.deepEqual(harnessJson(atRoot).srcDirs, { nextjs: ['app', 'components', 'lib'] });
});

test('an update moves the old default Next.js folders to the new ones and keeps folders the user chose', () => {
  const old = makeProject({ 'package.json': NEXT_PKG, '.claude/harness.json': JSON.stringify({ stacks: ['nextjs'], srcDirs: { nextjs: ['app', 'lib'] }, modules: ['core', 'eslint'] }) });
  assert.equal(apply(old, {}).status, 0);
  assert.deepEqual(harnessJson(old).srcDirs, { nextjs: ['app', 'components', 'lib'] });
  const own = makeProject({ 'package.json': NEXT_PKG, '.claude/harness.json': JSON.stringify({ stacks: ['nextjs'], srcDirs: { nextjs: ['web'] }, modules: ['core', 'eslint'] }) });
  assert.equal(apply(own, {}).status, 0);
  assert.deepEqual(harnessJson(own).srcDirs, { nextjs: ['web'] });
});

test('i18n comes with next-intl: its rule, its check and the eslint block, and stays out without it', () => {
  const pkg = JSON.parse(NEXT_PKG);
  pkg.dependencies['next-intl'] = '4.0.0';
  const dir = makeProject({ 'package.json': JSON.stringify(pkg), 'app/page.tsx': '' });
  assert.equal(apply(dir, { stacks: ['nextjs'], modules: ['core', 'eslint'] }).status, 0);
  const json = harnessJson(dir);
  assert.ok(json.modules.includes('i18n'));
  assert.ok(json.checks.some((c) => c.name === 'i18n'));
  assert.match(readFileSync(join(dir, '.claude/rules/harness/i18n.md'), 'utf8'), /createNavigation/);
  assert.match(readFileSync(join(dir, '.eloqnt/config.ts'), 'utf8'), /srcPath/);
  assert.match(readFileSync(join(dir, 'eslint.config.mjs'), 'utf8'), /i18next\/no-literal-string/);
  const plain = makeProject({ 'package.json': NEXT_PKG, 'app/page.tsx': '' });
  assert.equal(apply(plain, { stacks: ['nextjs'], modules: ['core', 'eslint'] }).status, 0);
  assert.ok(!harnessJson(plain).modules.includes('i18n'));
});

test('an add-on stack writes only its own module files', () => {
  const copy = mkdtempSync(join(tmpdir(), 'harness-plugin-'));
  const plugin = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const name of ['modules', 'modules.json', 'tasks', '.claude-plugin']) cpSync(join(plugin, name), join(copy, name), { recursive: true });
  const catalog = JSON.parse(readFileSync(join(copy, 'modules.json'), 'utf8'));
  catalog.stacks.extra = { description: 'test add-on', language: 'js', addon: true, package: 'desktop', srcDirs: ['desktop/src'] };
  catalog.modules.x = { description: 'test', group: 'shared', category: 'core', required: true };
  writeFileSync(join(copy, 'modules.json'), JSON.stringify(catalog, null, 2));
  for (const [path, text] of [['all/x-all.txt', 'all'], ['js/x-js.txt', 'js'], ['extra/desktop/x.txt', 'extra']]) {
    mkdirSync(dirname(join(copy, 'modules/shared/x', path)), { recursive: true });
    writeFileSync(join(copy, 'modules/shared/x', path), text);
  }
  const dir = makeProject({ 'package.json': '{"name":"bot","private":true}' });
  const r = applyFrom(join(copy, 'tasks', 'apply.mjs'), dir, { stacks: ['node', 'extra'], modules: ['core', 'prettier', 'oxlint'] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, 'desktop/x.txt'), 'utf8'), 'extra');
  assert.equal(readFileSync(join(dir, 'x-all.txt'), 'utf8'), 'all');
  assert.equal(readFileSync(join(dir, 'x-js.txt'), 'utf8'), 'js');
  assert.ok(JSON.parse(readFileSync(join(dir, '.claude/harness.json'), 'utf8')).paths.includes('desktop/x.txt'));
  // Where the module applies only to the add-on, the all/ and js/ files stay out.
  const files = moduleFiles(copy, catalog, [['x', catalog.modules.x]], { x: ['extra'] });
  assert.deepEqual(Object.keys(files), ['desktop/x.txt']);
});

test('an update removes the old plugin skill copies the project did not edit, and keeps an edited one', () => {
  const fw = '.claude/skills/feature-workflow/SKILL.md';
  const ih = '.claude/skills/improve-harness/SKILL.md';
  const old = { stacks: ['react'], modules: ALL_REACT, paths: [fw, ih], base: { [fw]: 'old', [ih]: 'old' } };
  const dir = makeProject({ 'package.json': REACT_PKG, [fw]: 'old', [ih]: 'edited', '.claude/harness.json': JSON.stringify(old) });
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(dir, '.claude/skills/feature-workflow')), false);
  assert.equal(existsSync(join(dir, ih)), true);
  assert.ok(r.stdout.includes(`${ih}: no module needs it any more, but the project edited it, so it stays`), r.stdout);
});

test('no install command in the catalog installs a skill', () => {
  const catalog = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'modules.json'), 'utf8'));
  const commands = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) k === 'install' ? x.forEach((i) => commands.push(i.command)) : walk(x);
  };
  walk(catalog.modules);
  assert.ok(commands.length > 0);
  for (const c of commands) assert.doesNotMatch(c, /skills@|\.claude\/skills/, c);
});

test('install-made skill folders are kept and noted', () => {
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n' });
  assert.equal(apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'python-practices'] }).status, 0);
  mkdirSync(join(dir, '.claude/skills/python-code-style'), { recursive: true });
  writeFileSync(join(dir, '.claude/skills/python-code-style/SKILL.md'), 'x');
  const r = apply(dir, { modules: ['core', 'ruff'] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(dir, '.claude/skills/python-code-style/SKILL.md')), true);
  assert.ok(r.stdout.includes('.claude/skills/python-code-style: no module needs it here any more; setup asks whether to delete it'), r.stdout);
});

test('harness.json lists the chosen skills', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'react-practices'] }).status, 0);
  assert.deepEqual(harnessJson(dir).skills, ['vercel-react-best-practices', 'vercel-composition-patterns', 'web-design-guidelines', 'frontend-design']);
});

const projectSettings = (dir) => JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
const mcpServers = (dir) => (existsSync(join(dir, '.mcp.json')) ? JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers : {});
const PLUGIN_MODULES = ['core', 'oxlint', 'feature-workflow', 'context7'];
const CONTEXT7_RULE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../modules/shared/context7/all/.claude/rules/harness/context7.md'), 'utf8');

test('the catalog plugins are installed for the user and enabled in the project', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const r = apply(dir, { stacks: ['react'], modules: PLUGIN_MODULES });
  assert.equal(r.status, 0, r.stderr);
  const enabled = projectSettings(dir).enabledPlugins;
  assert.equal(enabled['superpowers@claude-plugins-official'], true);
  assert.equal(enabled['context7@claude-plugins-official'], true);
  assert.equal('context7' in mcpServers(dir), false);
  assert.equal(readFileSync(join(dir, '.claude/rules/harness/context7.md'), 'utf8'), CONTEXT7_RULE);
});

test('pluginPlan installs only the catalog ids and enables the chosen ones', () => {
  const ids = ['superpowers@claude-plugins-official', 'context7@claude-plugins-official'];
  assert.deepEqual(pluginPlan(ids, {}), {
    enabled: { 'superpowers@claude-plugins-official': true, 'context7@claude-plugins-official': true },
    commands: ['claude plugin install superpowers@claude-plugins-official --scope user', 'claude plugin install context7@claude-plugins-official --scope user'],
  });
  assert.deepEqual(pluginPlan(ids, { superpowers: 'superpowers@obra', context7: false }), { enabled: { 'superpowers@obra': true }, commands: [] });
  assert.deepEqual(pluginPlan(ids, {}, new Set([ids[1]])).commands, [`claude plugin install ${ids[0]} --scope user`]);
});

test('a plugin the user already has from another marketplace is enabled instead', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: PLUGIN_MODULES, pluginIds: { superpowers: 'superpowers@obra' } }).status, 0);
  const enabled = projectSettings(dir).enabledPlugins;
  assert.equal(enabled['superpowers@obra'], true);
  assert.equal('superpowers@claude-plugins-official' in enabled, false);
});

test('context7 false keeps the rule and adds no plugin', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: PLUGIN_MODULES, pluginIds: { context7: false } }).status, 0);
  assert.equal('context7@claude-plugins-official' in projectSettings(dir).enabledPlugins, false);
  assert.equal(readFileSync(join(dir, '.claude/rules/harness/context7.md'), 'utf8'), CONTEXT7_RULE);
});

test('an old ctx7 project keeps its context7-mcp skill folder for setup to ask about', () => {
  const dir = makeProject({
    'package.json': REACT_PKG,
    '.claude/rules/context7.md': 'old ctx7 rule',
    '.claude/skills/context7-mcp/SKILL.md': 'old ctx7 skill',
    '.mcp.json': JSON.stringify({ mcpServers: { context7: { url: 'https://mcp.context7.com/mcp' } } }),
    '.claude/harness.json': JSON.stringify({ stacks: ['react'], modules: PLUGIN_MODULES, mcp: ['context7'], paths: ['.claude/rules/context7.md', '.claude/skills/context7-mcp'] }),
  });
  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(dir, '.claude/skills/context7-mcp/SKILL.md')), true);
  assert.ok(r.stdout.includes('.claude/skills/context7-mcp: no module needs it here any more; setup asks whether to delete it'), r.stdout);
  assert.equal(readFileSync(join(dir, '.claude/rules/harness/context7.md'), 'utf8'), CONTEXT7_RULE);
  assert.equal('context7' in mcpServers(dir), false);
});

const OLD_HOOKS = { 'session-start': 'SessionStart', guard: 'PreToolUse', 'format-lint-file': 'PostToolUse', 'check-all': 'Stop', 'context-size': 'UserPromptSubmit' };
const oldEntry = (name) => ({ hooks: [{ type: 'command', command: `bash "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}.sh"` }] });
const hookCommands = (dir) => Object.values(projectSettings(dir).hooks ?? {}).flat().flatMap((e) => e.hooks.map((h) => h.command));

test('the Claude Code hooks come from the plugin: apply writes no hook script or hook setting for them', () => {
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n' });
  const r = apply(dir, { stacks: ['python'], modules: ['core', 'ruff', 'context-size'] });
  assert.equal(r.status, 0, r.stderr);
  for (const name of ['session-start', 'guard', 'format-lint-file', 'context-size']) assert.equal(existsSync(join(dir, `.claude/hooks/${name}.sh`)), false, name);
  // The check script and CI run these two.
  for (const name of ['check-all', 'node-version']) assert.ok(existsSync(join(dir, `.claude/hooks/${name}.sh`)), name);
  assert.deepEqual(hookCommands(dir), []);
});

test('an update from copied hooks removes the unedited copies and their settings, and keeps an edited one with its entry', () => {
  const dir = makeProject({ 'pyproject.toml': '[project]\nname = "app"\nversion = "0.1.0"\n' });
  const answers = { stacks: ['python'], modules: ['core', 'ruff', 'context-size'] };
  assert.equal(apply(dir, answers).status, 0);
  // The state an earlier version left: the five scripts, their settings entries, and the records of both.
  const json = harnessJson(dir);
  const settings = { hooks: {} };
  const copies = ['session-start', 'guard', 'format-lint-file', 'context-size'];
  for (const name of copies) {
    const path = `.claude/hooks/${name}.sh`;
    const text = `#!/bin/sh\n# old ${name}\n`;
    writeFileSync(join(dir, path), text);
    json.paths.push(path);
    json.base[path] = text;
  }
  for (const [name, event] of Object.entries(OLD_HOOKS)) (settings.hooks[event] ??= []).push(oldEntry(name));
  json.merged['.claude/settings.json'] = { hooks: structuredClone(settings.hooks) };
  writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify(json));
  writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ ...settings, permissions: { allow: ['Bash(ls)'] } }));
  appendFileSync(join(dir, '.claude/hooks/format-lint-file.sh'), '# the project edited this\n');

  const r = apply(dir, {});
  assert.equal(r.status, 0, r.stderr);
  for (const name of ['session-start', 'guard', 'context-size']) assert.equal(existsSync(join(dir, `.claude/hooks/${name}.sh`)), false, name);
  assert.ok(existsSync(join(dir, '.claude/hooks/format-lint-file.sh')));
  assert.deepEqual(hookCommands(dir), ['bash "$CLAUDE_PROJECT_DIR/.claude/hooks/format-lint-file.sh"']);
  assert.deepEqual(projectSettings(dir).permissions, { allow: ['Bash(ls)'] });
  assert.match(r.stdout, /format-lint-file\.sh: no module needs it any more, but the project edited it, so it stays/);
  assert.match(r.stdout, /its entry for \.claude\/hooks\/format-lint-file\.sh stays/);
  // The edited copy is the project's now: a later update leaves it and its entry alone.
  assert.equal(apply(dir, {}).status, 0);
  assert.ok(existsSync(join(dir, '.claude/hooks/format-lint-file.sh')));
  assert.deepEqual(hookCommands(dir), ['bash "$CLAUDE_PROJECT_DIR/.claude/hooks/format-lint-file.sh"']);
});

const RULES_COMMENT = /^<!-- Written by the codebase-harness plugin/m;
const ruleFiles = (dir, sub = '') => readdirSync(join(dir, '.claude/rules', sub), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);

// The earlier layout: the rules in .claude/rules/ (no comment line), their bases keyed there, and the old harness.md.
function toOldRulesLayout(dir) {
  const json = harnessJson(dir);
  const strip = (text) => text.replace(/^<!-- Written by the codebase-harness plugin\..*-->\n\n?/m, '');
  for (const path of json.paths.filter((p) => p.startsWith('.claude/rules/harness/'))) {
    const old = path.replace('rules/harness/', 'rules/');
    writeFileSync(join(dir, old), strip(readFileSync(join(dir, path), 'utf8')));
    rmSync(join(dir, path));
    json.base[old] = strip(json.base[path]);
    delete json.base[path];
    json.paths[json.paths.indexOf(path)] = old;
  }
  writeFileSync(join(dir, '.claude/rules/harness.md'), '# Harness\n\nWritten by the codebase-harness plugin from `.claude/harness.json`; do not edit by hand.\n');
  rmSync(join(dir, '.claude/rules/harness/harness.md'));
  writeFileSync(join(dir, '.claude/harness.json'), JSON.stringify(json));
}

test('a fresh install writes every harness rule into .claude/rules/harness/ with the plugin comment', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  assert.equal(apply(dir, { stacks: ['react'], modules: ['core', 'oxlint', 'libraries'] }).status, 0);
  assert.deepEqual(ruleFiles(dir), []);
  assert.ok(ruleFiles(dir, 'harness').includes('harness.md'));
  assert.ok(ruleFiles(dir, 'harness').includes('libraries.md'));
  for (const name of ruleFiles(dir, 'harness')) assert.match(readFileSync(join(dir, '.claude/rules/harness', name), 'utf8'), RULES_COMMENT, name);
  assert.match(readFileSync(join(dir, '.claude/rules/harness/libraries.md'), 'utf8'), /^---\npaths:\n(?: {2}- ".+"\n)+---\n\n<!-- Written/);
});

test('an update moves the old .claude/rules/<name>.md files into harness/ and drops the old harness.md', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  const fresh = readFileSync(join(dir, '.claude/rules/harness/structure.md'), 'utf8');
  toOldRulesLayout(dir);
  const r = apply(dir, answers);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.claude/rules/harness/structure.md'), 'utf8'), fresh);
  assert.deepEqual(ruleFiles(dir), []);
  assert.match(readFileSync(join(dir, '.claude/rules/harness/harness.md'), 'utf8'), RULES_COMMENT);
  assert.ok(r.stdout.includes('.claude/rules/structure.md: moved to .claude/rules/harness/structure.md'), r.stdout);
  const json = harnessJson(dir);
  assert.ok(json.paths.includes('.claude/rules/harness/structure.md') && !json.paths.includes('.claude/rules/structure.md'));
  assert.ok('.claude/rules/harness/structure.md' in json.base && !('.claude/rules/structure.md' in json.base));
});

test("an update keeps the project's edit of a rule it moves and merges the plugin's new text into it", () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  toOldRulesLayout(dir);
  const old = join(dir, '.claude/rules/structure.md');
  writeFileSync(old, readFileSync(old, 'utf8').replace('# Structure\n', '# Structure\n\n- Project line.\n'));
  const r = apply(dir, answers);
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(join(dir, '.claude/rules/harness/structure.md'), 'utf8');
  assert.ok(text.includes('- Project line.'));
  assert.match(text, RULES_COMMENT);
  assert.ok(!text.includes('<<<<<<<'));
  assert.equal(existsSync(old), false);
});

test('an update with both the old and the new rule file keeps both and says so', () => {
  const dir = makeProject({ 'package.json': REACT_PKG });
  const answers = { stacks: ['react'], modules: ['core', 'oxlint'] };
  assert.equal(apply(dir, answers).status, 0);
  const fresh = readFileSync(join(dir, '.claude/rules/harness/structure.md'), 'utf8');
  toOldRulesLayout(dir);
  writeFileSync(join(dir, '.claude/rules/harness/structure.md'), fresh);
  writeFileSync(join(dir, '.claude/rules/structure.md'), 'old copy\n');
  const r = apply(dir, answers);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, '.claude/rules/structure.md'), 'utf8'), 'old copy\n');
  assert.equal(readFileSync(join(dir, '.claude/rules/harness/structure.md'), 'utf8'), fresh);
  assert.ok(r.stdout.includes('.claude/rules/structure.md: the harness rule is now .claude/rules/harness/structure.md, which exists too'), r.stdout);
});

test('pnpm with a folder app fails', () => {
  const dir = makeProject({ 'package.json': '{"name":"x","private":true}', 'pnpm-lock.yaml': '', 'apps/reports/package.json': NEXT_PKG });
  const r = apply(dir, { stacks: ['node', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: ['core'] });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /pnpm is not supported/);
  assert.equal(existsSync(join(dir, '.claude/harness.json')), false);
});

test('a folder without package.json fails', () => {
  const dir = makeProject({ 'package.json': '{"name":"x","private":true}' });
  const r = apply(dir, { stacks: ['node', 'nextjs'], stackFolders: { nextjs: 'apps/reports' }, modules: ['core'] });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /apps\/reports\/package\.json not found/);
  assert.equal(existsSync(join(dir, '.claude/harness.json')), false);
});
