import js from "@eslint/js";
import { defineConfig } from "eslint/config";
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
