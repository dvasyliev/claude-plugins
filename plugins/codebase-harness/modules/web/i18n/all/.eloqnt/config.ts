import { existsSync } from "node:fs";
import { defineConfig } from "@eloqnt/cli";

export default defineConfig({
  messages: {
    path: existsSync("src") ? "./src/locales" : "./locales",
    locales: "infer",
    sourceLocale: "en",
    format: { codec: "@eloqnt/format-i18next-json", extension: ".json" },
  },
});
