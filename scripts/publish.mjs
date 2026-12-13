#!/usr/bin/env node
// Publishes the private dev repo (remote `origin`) to the public one (remote `public`) as one commit:
// the tree of origin/main on top of public/main, dated today 06:00, plus a lightweight tag for each
// plugin whose version changed. Never rewrites public history. `.github/workflows/publish.yml` runs it every morning.
// Usage: node scripts/publish.mjs
import { execFileSync } from "node:child_process";

const git = (args, env) => execFileSync("git", args, { encoding: "utf8", env: { ...process.env, ...env } }).trim();

git(["fetch", "-q", "origin", "main"]);
git(["fetch", "-q", "--no-tags", "public", "main"]);
const tree = git(["rev-parse", "origin/main^{tree}"]);
if (tree === git(["rev-parse", "public/main^{tree}"])) process.exit(0);

// Plugin versions in a tree: { name: version }.
const versions = (rev) => {
  const out = {};
  for (const dir of git(["ls-tree", "--name-only", `${rev}:plugins`]).split("\n").filter(Boolean)) {
    try {
      out[dir] = JSON.parse(git(["show", `${rev}:plugins/${dir}/.claude-plugin/plugin.json`])).version;
    } catch {}
  }
  return out;
};
const before = versions("public/main");
const released = Object.entries(versions("origin/main")).filter(([name, v]) => before[name] !== v);

const now = new Date();
const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const date = `${day}T06:00:00`;
const body = released.length ? released.map(([name, v]) => `- ${name} v${v}`).join("\n") : "- no new versions";
const commit = git(["commit-tree", tree, "-p", "public/main", "-m", `chore(release): ${day}`, "-m", body], {
  GIT_AUTHOR_DATE: date,
  GIT_COMMITTER_DATE: date,
});

git(["push", "-q", "--no-verify", "public", `${commit}:refs/heads/main`]);
// One push per tag: GitHub starts no workflow for a push of more than three tags.
for (const [name, v] of released) git(["push", "-q", "--no-verify", "public", `${commit}:refs/tags/${name}-v${v}`]);
console.log(`published ${commit.slice(0, 7)}: ${released.map(([n, v]) => `${n} v${v}`).join(", ") || "no new versions"}`);
