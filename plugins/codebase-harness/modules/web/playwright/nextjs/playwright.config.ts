import { existsSync, readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The tests run on a production build of their own, never on the dev server,
// which compiles each page on its first visit: the parallel tests run into that
// as timeouts, and the built site loads its pages several times faster.
// `next build` writes .next and `next dev` writes .next/dev, so both can run at
// once. The site listens on the port after the dev server's (PORT if set, else
// the `port` in .claude/harness.json).
const { port } = JSON.parse(readFileSync(".claude/harness.json", "utf8")) as {
  port: number;
};
const sitePort = Number(process.env.PORT ?? port) + 1;
const baseURL = `http://localhost:${sitePort}`;
const run = existsSync("pnpm-lock.yaml") ? "pnpm exec" : "npx";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  // The tests never retry, so a trace is kept for every failure instead.
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Built fresh for every run, so it always has the code as it is now.
  webServer: {
    command: `${run} next build && ${run} next start -p ${sitePort}`,
    url: baseURL,
    reuseExistingServer: false,
    // The build comes first.
    timeout: 300_000,
  },
});
