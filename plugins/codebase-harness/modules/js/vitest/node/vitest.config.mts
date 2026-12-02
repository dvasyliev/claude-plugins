import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.{test,spec}.{js,mjs,ts}"],
    // desktop/ has its own tests (`npm run -s -w desktop test`).
    exclude: ["node_modules", ".venv", ".claude", "desktop"],
  },
});
