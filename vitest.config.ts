import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tests/**/*.test.{ts,tsx}",
      "packages/*/src/**/*.test.{ts,tsx}",
      "apps/*/*.test.ts",
      "apps/sample/src/notes/**/*.test.tsx",
      "apps/sample/src/sales/**/*.test.tsx",
    ],
  },
});
