import eslintReact from "@eslint-react/eslint-plugin";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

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
);
