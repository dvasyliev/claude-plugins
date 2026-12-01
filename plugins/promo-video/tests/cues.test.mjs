import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { toCues } from "../template/scripts/cues.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, "..", "template");
const cache = join(homedir(), ".cache", "puppeteer");
const hasChrome = ["chrome-headless-shell", "chrome"].some((d) => existsSync(join(cache, d)) && readdirSync(join(cache, d)).length > 0);

test("rounds cue times to milliseconds", () => {
  assert.deepEqual(toCues(10, 9.5, [["click", 1.23456]]), { length: 10, cues: [["click", 1.235]] });
});

test("refuses scenes that end past data-duration", () => {
  assert.throws(() => toCues(10, 11, []), /Scenes end at 11s, past data-duration 10s: raise OUT and LEN/);
});

test("writes sound/cues.json from the composition", { skip: !hasChrome }, () => {
  const dir = mkdtempSync(join(tmpdir(), "promo-cues-"));
  cpSync(template, dir, { recursive: true });
  cpSync(join(here, "fixtures", "cues.html"), join(dir, "index.html"));
  mkdirSync(join(dir, "sound"), { recursive: true });
  const r = spawnSync("node", ["scripts/cues.mjs"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "sound", "cues.json"), "utf8")), {
    length: 4,
    cues: [["click", 0.5], ["pop", 1.235]],
  });
});
