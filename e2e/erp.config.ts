import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// Output paths are absolute: Playwright resolves relative ones against the config file, which would put them in e2e/e2e/.
const out = (name: string): string => join(import.meta.dirname, name);

// The end-to-end tests of the sales-invoicing application (Parties and Invoicing) against the erp sample backend of eolent-dotnet.
//   EOLENT_ERP_API_URL        where the backend listens (default http://localhost:18081)
//   EOLENT_ERP_TOKENS_FILE    the token file the backend writes (default /tmp/eolent-erp-tokens.env)
//   E2E_BROWSER_CHANNEL       e.g. `chrome` to use an installed Chrome; by default Playwright's own Chromium
// The application's dev server is started here unless one already runs on port 5174.
export default defineConfig({
  testDir: ".",
  testMatch: "erp.spec.ts",
  fullyParallel: false,
  workers: 1,
  outputDir: out("test-results-erp"),
  retries: process.env.CI === undefined ? 0 : 1,
  reporter:
    process.env.CI === undefined
      ? "list"
      : [["list"], ["html", { open: "never", outputFolder: out("playwright-report-erp") }]],
  use: {
    baseURL: "http://localhost:5174",
    trace: "retain-on-failure",
    ...(process.env.E2E_BROWSER_CHANNEL === undefined ? {} : { channel: process.env.E2E_BROWSER_CHANNEL }),
  },
  webServer: {
    command: "pnpm --filter @eolent/erp-sample-app dev",
    url: "http://localhost:5174",
    reuseExistingServer: process.env.CI === undefined,
    timeout: 60_000,
  },
});
