import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback);
export const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
export const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

export function fail(message) {
  console.error(`harness: ${message}`);
  process.exit(1);
}
// A lib function's error is a harness failure.
export function attempt(fn) {
  try {
    return fn();
  } catch (error) {
    fail(error.message);
  }
}
