// Freezes what apply.mjs writes with every module for a React, a Next.js, a Node.js with Electron and a
// Next.js with Electron project, so a change that alters the output shows up as a golden diff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_FOLDER, ALL_NEXT, ALL_NEXT_ELECTRON, ALL_NODE_ELECTRON, ALL_REACT, FOLDER_PKG, NEXT_PKG, NODE_PKG, REACT_PKG, apply, golden, makeProject, snapshot } from './helpers.mjs';

for (const [name, stacks, files, modules, stackFolders] of [
  ['react', ['react'], { 'package.json': REACT_PKG }, ALL_REACT],
  ['nextjs', ['nextjs'], { 'package.json': NEXT_PKG }, ALL_NEXT],
  ['node-electron', ['node', 'electron'], { 'package.json': NODE_PKG, 'tsconfig.json': '{"include":["src"]}' }, ALL_NODE_ELECTRON],
  ['nextjs-electron', ['nextjs', 'electron'], { 'package.json': NEXT_PKG }, ALL_NEXT_ELECTRON],
  ['node-python-nextjs-folder', ['node', 'python', 'nextjs'], { 'package.json': NODE_PKG, 'pyproject.toml': '[project]\nname = "smoke"\nversion = "0.0.1"\n', 'apps/reports/package.json': FOLDER_PKG }, ALL_FOLDER, { nextjs: 'apps/reports' }],
]) {
  test(`apply.mjs output for ${name} matches the golden`, () => {
    const dir = makeProject(files);
    const r = apply(dir, { stacks, modules, ...(stackFolders && { stackFolders }) });
    assert.equal(r.status, 0, r.stderr);
    golden(name, snapshot(dir));
  });
}
