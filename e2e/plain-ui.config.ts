import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import sample from "./playwright.config.ts";

// The proof of plan DS1j: the sample's behaviour tests (sample.spec.ts) with the plain proof kit of tests/plain-ui in place of @eolent/ui. The same tests, the same backend
// (EOLENT_API_URL, EOLENT_SAMPLE_TOKENS_FILE), a different look: the dev server on port 5177 resolves @eolent/ui to the plain kit. No screenshot is compared (they hold the default look).
export default defineConfig({
  ...sample,
  // The behaviour tests only: proxy.spec.ts tests the proxy sign-in of the default configuration, with servers of its own.
  testMatch: ["sample.spec.ts", "gadgets.spec.ts", "soft-delete.spec.ts"],
  outputDir: join(import.meta.dirname, "test-results-plain-ui"),
  reporter:
    process.env.CI === undefined
      ? "list"
      : [
          ["list"],
          ["html", { open: "never", outputFolder: join(import.meta.dirname, "playwright-report-plain-ui") }],
        ],
  use: { ...sample.use, baseURL: "http://localhost:5177" },
  webServer: {
    command: "pnpm --filter @eolent/sample-app exec vite --config ../../tests/plain-ui/sample.vite.config.ts",
    url: "http://localhost:5177",
    reuseExistingServer: process.env.CI === undefined,
    timeout: 60_000,
  },
});
