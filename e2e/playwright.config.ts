import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// Output paths are absolute: Playwright resolves relative ones against the config file, which would put them in e2e/e2e/.
const out = (name: string): string => join(import.meta.dirname, name);

// The end-to-end tests drive the sample application against the sample backend of eolent-dotnet.
//   EOLENT_API_URL               where the backend listens (default http://localhost:18080)
//   EOLENT_SAMPLE_TOKENS_FILE    the token file the backend writes (default /tmp/eolent-sample-tokens.env)
//   E2E_BROWSER_CHANNEL          e.g. `chrome` to use an installed Chrome; by default Playwright's own Chromium
// The sample's dev server is started here unless one already runs on port 5173. For proxy.spec.ts a second one runs in proxy mode on port 5175 (VITE_EOLENT_AUTH=proxy) behind e2e/test-proxy.ts on port 5174,
// which signs people in with a cookie and adds the bearer token, as an auth gateway or a company's own proxy would.
export default defineConfig({
  testDir: ".",
  testMatch: [
    "sample.spec.ts",
    "gadgets.spec.ts",
    "soft-delete.spec.ts",
    "lines.spec.ts",
    "integrations.spec.ts",
    "proxy.spec.ts",
  ],
  fullyParallel: false,
  workers: 1,
  outputDir: out("test-results"),
  retries: process.env.CI === undefined ? 0 : 1,
  reporter:
    process.env.CI === undefined
      ? "list"
      : [["list"], ["html", { open: "never", outputFolder: out("playwright-report") }]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    ...(process.env.E2E_BROWSER_CHANNEL === undefined ? {} : { channel: process.env.E2E_BROWSER_CHANNEL }),
  },
  webServer: [
    {
      command: "pnpm --filter @eolent/sample-app dev",
      url: "http://localhost:5173",
      reuseExistingServer: process.env.CI === undefined,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @eolent/sample-app dev --port 5175 --strictPort",
      url: "http://localhost:5175",
      env: { VITE_EOLENT_AUTH: "proxy" },
      reuseExistingServer: process.env.CI === undefined,
      timeout: 60_000,
    },
    {
      command: "node test-proxy.ts",
      url: "http://127.0.0.1:5174/login",
      reuseExistingServer: process.env.CI === undefined,
      timeout: 30_000,
    },
  ],
});
