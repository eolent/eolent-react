import eslintReact from "@eslint-react/eslint-plugin";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// Decision 3 of docs/plans/design-system-seam.md: every screen outside @eolent/ui takes its look from the parts of its contract only, so a company's implementation of the contract restyles them all.
// In the sources of every package but packages/ui and of every application, a className, class or style attribute, a plain description list or table element and an import of Tailwind, tailwind-merge or class-variance-authority fail; tests
// are exempt. The web template (packages/web/template, which is not linted: its template conditions are lines of its own) and what the generator writes are held to the same rule by
// tests/screen-styles.test.ts, which also checks the stylesheets of all these folders.
export const contractOnlyFiles = ["packages/*/src/**/*.{ts,tsx}", "apps/*/src/**/*.{ts,tsx}"];
export const contractOnlyIgnores = ["packages/ui/**", "**/*.test.{ts,tsx}"];

export default defineConfig(
  // Generated files (the API types) are the generator's output: they are checked by regenerating them (pnpm api:check), not by lint rules.
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/generated/**",
      ".changeset/**",
      "pnpm-lock.yaml",
      // The web project template and the .NET output it is held to are files of another project, checked by @eolent/web's golden tests.
      "packages/web/template/**",
      "packages/web/golden/**",
      // The Notes screens of the sample are written by `eolent-web screens` from note.definition.json (tests/sample-notes.test.ts keeps them equal to its output); a generated application lints them with its own rules.
      "apps/sample/src/notes/modules/**",
      // The Quotes screens, a record with lines, the same way (tests/sample-quotes.test.ts).
      "apps/sample/src/sales/modules/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  // React: the rules of hooks and the React Compiler checks from the React team, and the type-aware component rules of ESLint React (its own hooks rules are off where the React team's plugin covers them).
  { files: ["**/*.{ts,tsx}"], ...reactHooks.configs.flat["recommended-latest"] },
  { files: ["**/*.{ts,tsx}"], ...eslintReact.configs["recommended-type-checked"] },
  { files: ["**/*.{ts,tsx}"], ...eslintReact.configs["disable-conflict-eslint-plugin-react-hooks"] },
  { files: ["**/*.{ts,tsx}"], ...eslintReact.configs["disable-naming-convention"] },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // These repeat rules of eslint-plugin-react-hooks, which is the reference for them; one finding is reported once.
      "@eslint-react/exhaustive-deps": "off",
      "@eslint-react/purity": "off",
      "@eslint-react/set-state-in-effect": "off",
      // ActionRow adds aria-describedby to the one button it is given; cloneElement is the way to do that without a wrapper element.
      "@eslint-react/no-clone-element": "off",
    },
  },
  // A test stubs `useSearch` of a search definition, a hook by the registry's contract, with a function that calls no hook.
  { files: ["**/*.test.{ts,tsx}"], rules: { "@eslint-react/no-unnecessary-use-prefix": "off" } },
  {
    languageOptions: {
      parserOptions: {
        // eslint.config.js is not part of a tsconfig; it is linted through the default project.
        projectService: { allowDefaultProject: ["*.config.js"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // Plain JavaScript files (config and scripts) run in Node; the type-aware rules cannot know its globals.
  { files: ["**/*.js"], rules: { "no-undef": "off" } },
  { rules: { "@typescript-eslint/consistent-type-imports": "error" } },
  {
    files: contractOnlyFiles,
    ignores: contractOnlyIgnores,
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name=/^(className|class|style)$/]",
          message:
            "Screens take their look from the parts of @eolent/ui (plan DS1, decision 3): use a part or a prop of one instead of a class or an inline style.",
        },
        {
          selector: "JSXOpeningElement[name.name=/^(dl|dt|dd|table|thead|tbody|tfoot|tr|th|td)$/]",
          message:
            "The kit does not style plain description lists and tables (record page plan, decision 8): use DetailList and Detail, RecordFields or RecordSection for a record, DataGrid or the Table parts for a table.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(tailwindcss|tailwind-merge|class-variance-authority)(/.*)?$",
              message:
                "Screens take their look from the parts of @eolent/ui (plan DS1, decision 3), not from a styling library.",
            },
          ],
        },
      ],
    },
  },
);
