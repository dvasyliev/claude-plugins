import { defineConfig, globalIgnores } from "eslint/config";
import boundaries from "eslint-plugin-boundaries";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

// The code sits at the root (app/, components/, lib/) or in src/
// (.claude/rules/harness/structure-nextjs.md); each element is matched in both places.
const atRootOrInSrc = (elements) =>
  elements.flatMap((element) => [
    element,
    { ...element, pattern: `src/${element.pattern}` },
  ]);

// Text written in JSX instead of a translated message (.claude/rules/harness/i18n.md).
// The i18n module installs eslint-plugin-i18next; without it there is nothing
// to translate and the block is left out.
const i18next = await import("eslint-plugin-i18next").then(
  (plugin) => plugin.default,
  () => null, // not installed: the app is in one language
);

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Accessibility: the strict jsx-a11y rules, as errors. eslint-config-next
  // already registers the plugin (with a few of its rules as warnings), so only
  // the rules are added here.
  {
    files: ["**/*.{jsx,tsx}"],
    rules: jsxA11y.flatConfigs.strict.rules,
  },
  // Type-aware rules (floating promises, misused async, etc.).
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      // No import cycles: modules that import each other, directly or through others.
      "import/no-cycle": "error",
    },
  },
  // File-size limit. Tests are exempt.
  {
    files: ["**/*.{ts,tsx,mts,mjs}"],
    ignores: ["**/*.spec.{ts,tsx}"],
    rules: {
      "max-lines": [
        "error",
        { max: 400, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  // Shared code is imported through `@/`, never `../` (.claude/rules/harness/structure-nextjs.md),
  // in the end-to-end tests too.
  {
    files: [
      "{app,components,lib,src}/**/*.{ts,tsx}",
      "tests/**/*.{ts,tsx,mts}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../*"],
              message: "Import through `@/` instead of `../`.",
            },
          ],
        },
      ],
    },
  },
  // File placement (.claude/rules/harness/structure-nextjs.md). A route folder is private to
  // its route: other routes, shared components and lib/ may not import from it.
  // lib/ imports no components and nothing from app/. app/components is the older
  // place of shared components.
  {
    files: ["{app,components,lib,src}/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": atRootOrInSrc([
        { type: "shared", pattern: "components", partialMatch: false },
        { type: "shared", pattern: "app/components", partialMatch: false },
        { type: "api", pattern: "app/api", partialMatch: false },
        // A route group is not a route: each folder inside it is.
        {
          type: "route",
          pattern: "app/\\(*\\)/*",
          capture: ["group", "route"],
          partialMatch: false,
        },
        {
          type: "route",
          pattern: "app/*",
          capture: ["route"],
          partialMatch: false,
        },
        { type: "lib", pattern: "lib", partialMatch: false },
      ]),
    },
  },
  // Tests may import whatever they test.
  {
    files: ["{app,components,lib,src}/**/*.{ts,tsx}"],
    ignores: ["**/*.spec.{ts,tsx}"],
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "allow",
          policies: [
            {
              from: {
                element: { types: { anyOf: ["route", "shared", "lib"] } },
              },
              disallow: { to: { element: { type: "route" } } },
            },
            {
              from: { element: { type: "lib" } },
              disallow: {
                to: {
                  element: { types: { anyOf: ["shared", "api", "route"] } },
                },
              },
            },
          ],
        },
      ],
    },
  },
  // JSX text and the attributes people read or hear must come from the messages.
  // A brand name or other word to allow goes into words.exclude.
  ...(i18next
    ? [
        {
          files: ["**/*.{jsx,tsx}"],
          ignores: ["**/*.spec.{ts,tsx}", "tests/**"],
          plugins: { i18next },
          rules: {
            "i18next/no-literal-string": [
              "error",
              {
                mode: "jsx-only",
                "jsx-attributes": {
                  include: [
                    "alt",
                    "title",
                    "placeholder",
                    "label",
                    "aria-label",
                    "aria-description",
                  ],
                  exclude: [".*"],
                },
                words: {
                  exclude: [
                    /^[\p{P}\p{S}\p{N}\s]+$/u,
                    /^[A-Z_-]+$/,
                    /^\p{Emoji}+$/u,
                  ],
                },
              },
            ],
          },
        },
      ]
    : []),
  // Must stay last: turns off rules that conflict with Prettier.
  prettier,
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Claude Code's own files, not the app's code.
    ".claude/**",
    // The i18n check's config, outside the TypeScript project.
    ".eloqnt/**",
    // The desktop app has its own lint-desktop check.
    "desktop/**",
  ]),
]);

export default eslintConfig;
