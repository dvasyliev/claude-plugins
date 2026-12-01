import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { musicRequest } from "../template/scripts/music.mjs";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "template", "scripts", "music.mjs");

test("builds the compose request with length in ms and instrumental on", () => {
  const { url, body } = musicRequest("x", 90);
  assert.match(url, /^https:\/\/api\.elevenlabs\.io\/v1\/music\?/);
  assert.deepEqual(body, { prompt: "x", music_length_ms: 90000, force_instrumental: true });
});

test("rounds a fractional length to whole milliseconds", () => {
  assert.equal(musicRequest("x", 12.3456).body.music_length_ms, 12346);
});

test("exits 1 without ELEVENLABS_API_KEY and prints nothing else", () => {
  const env = { ...process.env };
  delete env.ELEVENLABS_API_KEY;
  const r = spawnSync("node", [script], { cwd: mkdtempSync(join(tmpdir(), "promo-music-")), env, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, "");
  assert.equal(r.stderr.trim(), "ELEVENLABS_API_KEY is not set");
});
