import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The tests run on a production build of their own, never on the dev server,
// which compiles each page on its first visit: the parallel tests run into that
// as timeouts, and the built site loads its pages several times faster.
// `next build` writes .next and `next dev` writes .next/dev, so both can run at
// once. The site listens on the port after the dev server's (PORT if set, else
// this app's port in .claude/harness.json at the repository root, found with git).
// PORT wins, so the harness file is read only without it.
const harnessPort = () => {
  const root = execSync("git rev-parse --show-toplevel", { encoding: "utf8" }).trim();
  const harness = JSON.parse(readFileSync(`${root}/.claude/harness.json`, "utf8")) as {
    stackPorts?: { nextjs?: number };
  };
  return harness.stackPorts?.nextjs;
};
const sitePort = Number(process.env.PORT ?? harnessPort()) + 1;
const baseURL = `http://localhost:${sitePort}`;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  // Locally a quarter of the cores, so the computer stays usable while the tests
  // run; CI keeps Playwright's default (half of them). --workers overrides both.
  workers: process.env.CI ? undefined : "25%",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  // The tests never retry, so a trace is kept for every failure instead.
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Built for every run that changes what the build reads: tests/build-site.sh
  // skips the build when only test files changed since the last one.
  webServer: {
    command: `sh tests/build-site.sh ${sitePort}`,
    url: baseURL,
    reuseExistingServer: false,
    // The build comes first.
    timeout: 300_000,
  },
});
