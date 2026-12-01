import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const template = join(dirname(fileURLToPath(import.meta.url)), "..", "template");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

function setup(musicSeconds) {
  const dir = mkdtempSync(join(tmpdir(), "promo-mix-"));
  cpSync(template, dir, { recursive: true });
  const ff = (...args) => spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { cwd: dir });
  ff("-f", "lavfi", "-i", "color=c=black:s=1920x1080:d=3:r=30", "-pix_fmt", "yuv420p", "silent.mp4");
  ff("-f", "lavfi", "-i", `sine=frequency=440:duration=${musicSeconds}`, "sound/music.mp3");
  const cues = { length: 3, cues: [["click", 0.5], ["pop", 1], ["swish", 2]] };
  writeFileSync(join(dir, "sound", "cues.json"), JSON.stringify(cues));
  return dir;
}

const mix = (dir) => spawnSync("python3", ["sound/mix.py", "silent.mp4", "out.mp4"], { cwd: dir, encoding: "utf8" });

test("mixes the soundtrack into the video", { skip: !hasFfmpeg }, () => {
  const dir = setup(5);
  const r = mix(dir);
  assert.equal(r.status, 0, r.stderr);
  const probe = (...a) => spawnSync("ffprobe", ["-v", "error", ...a, join(dir, "out.mp4")], { encoding: "utf8" }).stdout.trim();
  assert.ok(Math.abs(Number(probe("-show_entries", "format=duration", "-of", "csv=p=0")) - 3) <= 0.05);
  const audio = probe("-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0");
  assert.equal(audio.split("\n").length, 1);
});

test("stops when the music is shorter than the video", { skip: !hasFfmpeg }, () => {
  const r = mix(setup(2));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /music is 2/);
});
