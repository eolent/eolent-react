import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["**/dist/**", "**/node_modules/**", ".changeset/**", "pnpm-lock.yaml"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["*.config.js"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // Plain JavaScript files (config and scripts) run in Node; the type-aware rules cannot know its globals.
  { files: ["**/*.js"], rules: { "no-undef": "off" } },
  { rules: { "@typescript-eslint/consistent-type-imports": "error" } },
);
