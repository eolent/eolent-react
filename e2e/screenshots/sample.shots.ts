import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { seedSample, tokenOf } from "./seed.ts";
import { everyWidth, look, shot, themes } from "./support.ts";
import type { Theme, Width } from "./support.ts";

// The pages of the sample application: the widgets (a list with its create form, and the backend's refusal as problem details) and its audit log. It keeps the session in memory, so every visit signs in.

const tokens = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "/tmp/eolent-sample-tokens.env";

async function visit(page: Page, path: string, theme: Theme, width: Width): Promise<void> {
  await look(page, theme, width);
  await page.goto(path);
  await page.getByRole("button", { name: "tenant b", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
}

test.beforeAll(async () => {
  await seedSample(
    process.env.EOLENT_API_URL ?? "http://localhost:18080",
    tokenOf(tokens, "EOLENT_TOKEN_TENANT_B"),
  );
});

test("audit log", async ({ page }) => {
  for (const theme of themes) {
    for (const width of everyWidth) {
      await visit(page, "/audit", theme, width);
      // The log grows with every run and this page has no filter: only its newest row is kept, with fixed text, so the image holds the page and the table, not the entries.
      await expect(page.locator("tbody tr").first()).toBeVisible();
      await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll("tbody tr"));
        for (const row of rows.slice(1)) {
          row.remove();
        }
        for (const cell of Array.from(rows[0]?.querySelectorAll("td") ?? [])) {
          cell.textContent = "…";
        }
      });
      await shot(page, `audit-list-${theme}-${width}`);
    }
  }
});

test("widgets", async ({ page }) => {
  for (const theme of themes) {
    for (const width of everyWidth) {
      await visit(page, "/widgets", theme, width);
      await shot(page, `widgets-list-${theme}-${width}`);
      // An empty name: the backend refuses it, and the page shows the problem.
      await page.getByRole("button", { name: "Create", exact: true }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot(page, `widgets-invalid-${theme}-${width}`);
    }
  }
});
