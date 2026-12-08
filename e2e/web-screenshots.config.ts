import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// The screenshots of the web project of an application (design-system plan, step DS1i): the web template of @eolent/web with the screens `entity add --ui` writes, as the browser proof of eolent-dotnet runs it
// (build/web-browser/run.sh: the generated host on PostgreSQL, the reference identity provider, the Vite dev server). That script runs these tests before its own (EOLENT_BROWSER_BEFORE), so the
// application, its address and its administrator come from its environment; CI's job "web project" does that, and so does a developer who updates the images (AGENTS.md).
// Like the screenshots of the samples (screenshots.config.ts), the browser runs in the Playwright container (scripts/e2e-screenshots.sh with E2E_SCREENSHOTS_CONFIG set to this file).
//   WEB_URL                       the web project's dev server (run.sh: http://localhost:5173)
//   API_URL / ADMIN_TOKEN         the host and the access token of the tenant's administrator, for the data the images show
//   ADMIN_EMAIL / ADMIN_PASSWORD  the administrator's sign-in at the identity provider
const out = (name: string): string => join(import.meta.dirname, name);
const ws = process.env.E2E_SCREENSHOTS_WS;
if (ws === undefined || ws === "") {
  throw new Error(
    "The screenshots render only in the Playwright container: run them with scripts/e2e-screenshots.sh (E2E_SCREENSHOTS_CONFIG=e2e/web-screenshots.config.ts), which starts it.",
  );
}

export default defineConfig({
  testDir: "screenshots",
  fullyParallel: false,
  workers: 1,
  outputDir: out("test-results-web-screenshots"),
  retries: 0,
  timeout: 5 * 60_000,
  reporter: "list",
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
    {
      name: "web",
      testMatch: "web.shots.ts",
      use: { baseURL: process.env.WEB_URL ?? "http://localhost:5173" },
    },
  ],
});
