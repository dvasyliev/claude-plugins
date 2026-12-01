// Composes sound/music.mp3 with the ElevenLabs Music API, as long as the video plus 5 s.
// Run from the video folder: node scripts/music.mjs ["<prompt>"]
// API (https://elevenlabs.io/docs/api-reference/music/compose, read through Context7):
//   POST https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128
//   header xi-api-key: <key>, JSON body { prompt, music_length_ms (3000..600000), force_instrumental }
//   the answer is the audio itself (mp3 bytes), not JSON.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_PROMPT =
  "Bright modern tech product promo, instrumental, 112 BPM, upbeat electronic pop with warm synth plucks, soft side-chained pads, punchy but light drums, clean bass, cinematic warm build, gentle ending";

export function musicRequest(prompt, seconds) {
  return {
    url: "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128",
    body: { prompt, music_length_ms: Math.round(seconds * 1000), force_instrumental: true },
  };
}

async function main() {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    console.error("ELEVENLABS_API_KEY is not set");
    process.exit(1);
  }
  const prompt = process.argv[2] || DEFAULT_PROMPT;
  const { length } = JSON.parse(readFileSync(join("sound", "cues.json"), "utf8"));
  const { url, body } = musicRequest(prompt, length + 5);
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error(`ElevenLabs answered ${res.status}: ${await res.text()}`);
    process.exit(1);
  }
  mkdirSync("sound", { recursive: true });
  writeFileSync(join("sound", "music.mp3"), Buffer.from(await res.arrayBuffer()));
  console.log(`sound/music.mp3, ${length + 5}s`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
