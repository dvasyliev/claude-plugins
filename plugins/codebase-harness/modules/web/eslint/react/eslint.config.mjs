import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier/flat";
import { createNodeResolver, importX } from "eslint-plugin-import-x";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import noUnsanitized from "eslint-plugin-no-unsanitized";
import security from "eslint-plugin-security";
import globals from "globals";
import tseslint from "typescript-eslint";

// Text written in JSX instead of a translated message (.claude/rules/harness/i18n.md).
// The i18n module installs eslint-plugin-i18next; without it there is nothing
// to translate and the block is left out.
const i18next = await import("eslint-plugin-i18next").then(
  (plugin) => plugin.default,
  () => null, // not installed: the app is in one language
);

export default defineConfig([
  // Build output, Claude Code's own files and desktop/ (its own lint-desktop check), not the app's code.
  globalIgnores(["dist", ".claude/**", ".githooks/**", ".eloqnt/**", "desktop/**"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      // Type-aware rules (floating promises, misused async, etc.).
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  // Accessibility: the strict jsx-a11y rules. The eslint-community fork, since
  // eslint-plugin-jsx-a11y does not install next to ESLint 10.
  { files: ["**/*.{jsx,tsx}"], ...jsxA11y.configs.strict },
  // Security: code built from strings (eval, new Function), HTML written
  // through innerHTML and the like, and the eslint-plugin-security patterns.
  // eslint-plugin-react (react/no-danger and the like) does not install next
  // to ESLint 10, so raw HTML in JSX is left to the review.
  security.configs.recommended,
  noUnsanitized.configs.recommended,
  {
    rules: {
      // These two flag every obj[key] and every fs call with a variable path:
      // too many false alarms to keep.
      "security/detect-object-injection": "off",
      "security/detect-non-literal-fs-filename": "off",
      "no-eval": "error",
      "no-new-func": "error",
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
  // No import cycles: modules that import each other, directly or through others.
  // The resolver reads tsconfig.json and its references, so `@/` imports count too.
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "import-x": importX },
    settings: {
      "import-x/extensions": [".ts", ".tsx", ".js", ".jsx", ".mjs"],
      "import-x/parsers": { "@typescript-eslint/parser": [".ts", ".tsx"] },
      "import-x/resolver-next": [
        createNodeResolver({
          extensions: [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"],
          tsconfig: {
            configFile: `${import.meta.dirname}/tsconfig.json`,
            references: "auto",
          },
        }),
      ],
    },
    rules: { "import-x/no-cycle": "error" },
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
]);
