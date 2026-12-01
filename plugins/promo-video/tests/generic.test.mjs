import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BANNED = /movieguide|dzhura|tmdb|#f97316|\/Users\//i;
const BINARY = new Set([".mp3", ".mp4", ".png", ".jpg", ".woff2"]);

function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (!BINARY.has(extname(p))) yield p;
  }
}

test("the plugin carries nothing of the product it came from", () => {
  for (const f of files(root)) {
    const text = readFileSync(f, "utf8");
    assert.ok(!BANNED.test(text) || f.endsWith("generic.test.mjs"), `${f} mentions a banned name`);
  }
});
