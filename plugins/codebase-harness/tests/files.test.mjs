// moduleFiles: the <stack>-folder/ layer, read only for a stack placed in a folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { moduleFiles } from '../tasks/lib/files.mjs';

test('moduleFiles reads the <stack>-folder layer only in the folder place', () => {
  const root = mkdtempSync(join(tmpdir(), 'files-'));
  for (const dir of ['nextjs', 'nextjs-folder']) {
    mkdirSync(join(root, 'modules/web/m', dir), { recursive: true });
    writeFileSync(join(root, 'modules/web/m', dir, 'a.txt'), dir);
  }
  mkdirSync(dirname(join(root, 'modules/web/m/nextjs-folder/only.txt')), { recursive: true });
  writeFileSync(join(root, 'modules/web/m/nextjs-folder/only.txt'), 'only');
  const catalog = { stacks: { nextjs: { language: 'js' } } };
  const call = (place) => moduleFiles(root, catalog, [['m', { group: 'web' }]], { m: ['nextjs'] }, place);
  const root_ = call();
  assert.ok(root_['a.txt'].endsWith('nextjs/a.txt'));
  assert.equal('only.txt' in root_, false);
  const folder = call({ folder: 'apps/reports', stackId: 'nextjs' });
  assert.ok(folder['a.txt'].endsWith('nextjs-folder/a.txt'));
  assert.ok(folder['only.txt'].endsWith('nextjs-folder/only.txt'));
  // Another stack in the folder place keeps the plain layers.
  const other = moduleFiles(root, { stacks: { nextjs: { language: 'js' }, node: { language: 'js' } } }, [['m', { group: 'web' }]], { m: ['nextjs'] }, { folder: 'apps/x', stackId: 'node' });
  assert.ok(other['a.txt'].endsWith('nextjs/a.txt'));
});
