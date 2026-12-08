import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import erp from "./erp.config.ts";

// The proof of plan DS1j for the sales-invoicing application: erp.spec.ts (companies, people, invoices, the audit log, Czech) with the plain proof kit of tests/plain-ui in place of
// @eolent/ui, against the erp backend (EOLENT_ERP_API_URL, EOLENT_ERP_TOKENS_FILE). The dev server on port 5178 resolves @eolent/ui to the plain kit.
export default defineConfig({
  ...erp,
  outputDir: join(import.meta.dirname, "test-results-plain-ui-erp"),
  reporter:
    process.env.CI === undefined
      ? "list"
      : [
          ["list"],
          [
            "html",
            { open: "never", outputFolder: join(import.meta.dirname, "playwright-report-plain-ui-erp") },
          ],
        ],
  use: { ...erp.use, baseURL: "http://localhost:5178" },
  webServer: {
    command:
      "pnpm --filter @eolent/erp-sample-app exec vite --config ../../tests/plain-ui/erp-sample.vite.config.ts",
    url: "http://localhost:5178",
    reuseExistingServer: process.env.CI === undefined,
    timeout: 60_000,
  },
});
