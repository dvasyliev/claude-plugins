import { existsSync } from "node:fs";
import { defineConfig } from "@eloqnt/cli";

const src = existsSync("src/app");

export default defineConfig({
  // Where next-intl's t() calls are looked for, to catch keys missing from the messages.
  srcPath: src ? "./src" : ["./app", "./components", "./lib"],
  messages: { path: src ? "./src/locales" : "./locales", locales: "infer", sourceLocale: "en", format: "json" },
});
