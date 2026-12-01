import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    // Unit tests sit next to the unit. tests/ holds the Playwright end-to-end
    // tests. A spec that renders (a component's or a hook's) is .spec.tsx and
    // runs in a fake browser; the rest runs in plain Node, which starts
    // several times faster.
    projects: [
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.spec.tsx"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.spec.ts"],
        },
      },
    ],
  },
});
