// Writes sound/cues.json from the composition: opens index.html in the Chrome that
// HyperFrames downloaded, waits for window.__end and reads window.__sfx.
// Run from the video folder: node scripts/cues.mjs
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// puppeteer-core 25.18.0 is checked to launch the cached chrome-headless-shell 131.
// The product may have no node_modules, so it is installed once into ~/.cache/promo-video.
const PUPPETEER = "puppeteer-core@25.18.0";

export function toCues(duration, end, sfx) {
  if (end > duration) throw new Error(`Scenes end at ${end}s, past data-duration ${duration}s: raise OUT and LEN`);
  return { length: duration, cues: sfx.map(([kind, t]) => [kind, Math.round(t * 1000) / 1000]) };
}

function loadPuppeteer() {
  const dir = join(homedir(), ".cache", "promo-video");
  const req = createRequire(join(dir, "x.js"));
  try {
    return req("puppeteer-core");
  } catch {
    mkdirSync(dir, { recursive: true });
    const r = spawnSync("npm", ["install", "--no-audit", "--no-fund", "--prefix", dir, PUPPETEER], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`Could not install ${PUPPETEER} into ${dir}`);
    return req("puppeteer-core");
  }
}

function findChrome() {
  const cache = join(homedir(), ".cache", "puppeteer");
  const newest = (d) => (existsSync(join(cache, d)) ? readdirSync(join(cache, d)).sort().reverse() : []);
  for (const v of newest("chrome-headless-shell")) {
    const base = join(cache, "chrome-headless-shell", v);
    for (const sub of readdirSync(base)) {
      const p = join(base, sub, "chrome-headless-shell");
      if (existsSync(p)) return p;
    }
  }
  for (const v of newest("chrome")) {
    const base = join(cache, "chrome", v);
    for (const sub of readdirSync(base)) {
      const mac = join(base, sub, "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
      for (const p of [mac, join(base, sub, "chrome")]) if (existsSync(p)) return p;
    }
  }
  return null;
}

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error("No Chrome in ~/.cache/puppeteer. Run `npx --yes hyperframes@0.7.26 validate` first, then run this again.");
    process.exit(1);
  }
  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch({ executablePath: chrome, args: ["--allow-file-access-from-files"] });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(resolve("index.html")).href);
    await page.waitForFunction(() => window.__end, { timeout: 30000 });
    const { duration, end, sfx } = await page.evaluate(() => ({
      duration: Number(document.querySelector("#root").dataset.duration),
      end: window.__end,
      sfx: window.__sfx || [],
    }));
    const out = toCues(duration, end, sfx);
    mkdirSync("sound", { recursive: true });
    writeFileSync(join("sound", "cues.json"), JSON.stringify(out));
    console.log(`length ${out.length}s, ${out.cues.length} cues`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
