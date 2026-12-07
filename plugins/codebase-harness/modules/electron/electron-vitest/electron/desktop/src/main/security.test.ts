// The window settings and the Content-Security-Policy that .claude/rules/harness/electron.md asks for,
// read from the source, so a change that weakens them fails the tests. Fix the code, not this test.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const src = join(import.meta.dirname, "..");
const html = join(src, "renderer", "index.html");

// Settings that turn off Electron's protection of the window.
const unsafe = [
  /\bnodeIntegration(InWorker|InSubFrames)?\s*:\s*true\b/,
  /\bcontextIsolation\s*:\s*false\b/,
  /\bsandbox\s*:\s*false\b/,
  /\bwebSecurity\s*:\s*false\b/,
  /\ballowRunningInsecureContent\s*:\s*true\b/,
  /\bexperimentalFeatures\s*:\s*true\b/,
  /\benableBlinkFeatures\s*:/,
  /\bwebviewTag\s*:\s*true\b/,
  /\bbypassCSP\s*:\s*true\b/,
];

function codeFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx|js|mjs|cjs)$/.test(f) && !/\.test\./.test(f))
    .map((f) => join(dir, f));
}

describe("desktop security", () => {
  test("main and preload keep the window's protection on", () => {
    const found = ["main", "preload"]
      .flatMap((process) => codeFiles(join(src, process)))
      .flatMap((file) =>
        unsafe
          .filter((pattern) => pattern.test(readFileSync(file, "utf8")))
          .map((pattern) => `${file}: ${pattern.source}`),
      );
    expect(found).toEqual([]);
  });

  test.skipIf(!existsSync(html))(
    "the window's page allows only its own scripts",
    () => {
      const meta =
        /<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/i.exec(
          readFileSync(html, "utf8"),
        );
      expect(meta, "index.html sets a Content-Security-Policy").not.toBeNull();
      const policy = /content=(["'])(.*?)\1/i.exec(meta?.[0] ?? "")?.[2] ?? "";
      const directives = new Map(
        policy
          .split(";")
          .map((d) => d.trim().split(/\s+/))
          .filter((d) => d[0])
          .map(([name, ...values]) => [name.toLowerCase(), values]),
      );
      const scripts =
        directives.get("script-src") ?? directives.get("default-src") ?? [];
      expect(scripts).toContain("'self'");
      expect(scripts).not.toContain("'unsafe-inline'");
      expect(scripts).not.toContain("'unsafe-eval'");
      expect(scripts).not.toContain("*");
    },
  );
});
