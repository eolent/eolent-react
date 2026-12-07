import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// The screenshots of decision 7 of the design-system plan (the files are *.shots.ts, so the end-to-end configurations, which match erp.spec.ts and sample.spec.ts, never pick them up): every page of both samples in the states a sample reaches, light and dark, wide and phone, compared with the images in screenshots/__screenshots__.
// The browser runs in the Playwright container image of the pinned version (scripts/e2e-screenshots.sh starts it), so fonts and anti-aliasing are the same in CI and on every machine; the tests and the
// dev servers run here and the container's browser reaches them through the connection (exposeNetwork), so it asks for http://localhost like a local browser would.
//   E2E_SCREENSHOTS_WS            the browser server in the container (set by scripts/e2e-screenshots.sh); without it the tests refuse to run, because a local browser renders other images
//   EOLENT_API_URL / EOLENT_SAMPLE_TOKENS_FILE      the sample backend and its token file (defaults as in playwright.config.ts)
//   EOLENT_ERP_API_URL / EOLENT_ERP_TOKENS_FILE     the erp backend and its token file (defaults as in erp.config.ts)
// The dev servers listen on their own ports (5183, 5184), so the screenshots do not take over a dev server someone is using.
const out = (name: string): string => join(import.meta.dirname, name);
const ws = process.env.E2E_SCREENSHOTS_WS;
if (ws === undefined || ws === "") {
  throw new Error(
    "The screenshots render only in the Playwright container: run `pnpm e2e:screenshots` (or `pnpm e2e:screenshots:update`), which starts it.",
  );
}

export default defineConfig({
  testDir: "screenshots",
  fullyParallel: false,
  workers: 1,
  outputDir: out("test-results-screenshots"),
  // No retry: a screenshot that differs differs again, and the diff of the first attempt is the one to look at.
  retries: 0,
  timeout: 5 * 60_000,
  reporter:
    process.env.CI === undefined
      ? "list"
      : [["list"], ["html", { open: "never", outputFolder: out("playwright-report-screenshots") }]],
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}",
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css", maxDiffPixels: 0 },
  },
  use: {
    connectOptions: { wsEndpoint: ws, exposeNetwork: "<loopback>" },
    locale: "en-US",
    timezoneId: "UTC",
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "sample", testMatch: "sample.shots.ts", use: { baseURL: "http://localhost:5183" } },
    { name: "erp", testMatch: "erp.shots.ts", use: { baseURL: "http://localhost:5184" } },
  ],
  webServer: [
    {
      command: "pnpm --filter @eolent/sample-app exec vite --port 5183 --strictPort",
      url: "http://localhost:5183",
      reuseExistingServer: process.env.CI === undefined,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @eolent/erp-sample-app exec vite --port 5184 --strictPort",
      url: "http://localhost:5184",
      reuseExistingServer: process.env.CI === undefined,
      timeout: 60_000,
    },
  ],
});
