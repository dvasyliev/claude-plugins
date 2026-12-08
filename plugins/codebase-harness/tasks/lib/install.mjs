import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fail } from "./io.mjs";
import { missingDevDeps } from "./python.mjs";

// Install only what the project does not have yet. A package may name its version (`size-limit@14.3.0`), for packages
// that must match each other. A `workspace` (an add-on stack's package, npm only) gets them at exact versions, and `pkg`
// is its package.json. A `prefix` (a folder app, npm only) installs into that folder.
export function installPackages({ pm, pkg, devDependencies, noInstall, workspace, prefix }) {
  const have = { ...pkg.dependencies, ...pkg.devDependencies };
  const packageName = (p) => p.replace(/(?<=.)@.*$/, "");
  const missing = [...new Set(devDependencies)].filter((p) => !(packageName(p) in have));
  if (missing.length && !noInstall) {
    const install = prefix ? `npm install --save-dev --prefix ${prefix}` : workspace ? `npm install --save-dev --save-exact -w ${workspace}` : pm === "pnpm" ? "pnpm add --save-dev" : "npm install --save-dev";
    try {
      execSync(`${install} ${missing.join(" ")}`, { stdio: "inherit" });
    } catch {
      fail(`${pm} install failed; install these by hand: ${missing.join(" ")}`);
    }
  }
}

// Python dev dependencies go into pyproject.toml's dev group through uv.
export function installPython({ stackIds, catalog, pyDevDependencies, noInstall }) {
  if (stackIds.some((stackId) => catalog.stacks[stackId].language === "python") && !noInstall) {
    try {
      execSync("uv --version", { stdio: "ignore" });
    } catch {
      fail("uv is not installed; the python stack needs it: https://docs.astral.sh/uv/");
    }
    const pyproject = existsSync("pyproject.toml") ? readFileSync("pyproject.toml", "utf8") : "";
    const pyMissing = missingDevDeps(pyproject, [...new Set(pyDevDependencies)]);
    if (pyMissing.length) {
      try {
        execSync(`uv add --dev ${pyMissing.join(" ")}`, { stdio: "inherit" });
      } catch {
        fail(`uv add failed; install these by hand: uv add --dev ${pyMissing.join(" ")}`);
      }
    }
  }
}

// Install commands: each runs when a path it creates is missing (one that creates none, every time), in `cwd`.
export function runInstalls(installs, noInstall, cwd = ".") {
  if (!noInstall) {
    for (const i of installs) {
      if (i.creates?.every((path) => existsSync(resolve(cwd, path)))) continue;
      try {
        execSync(i.command, { stdio: "inherit", cwd });
      } catch {
        fail(`install failed; run by hand: ${i.command}`);
      }
    }
  }
}
