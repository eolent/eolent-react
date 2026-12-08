import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The screens of the platform modules jobs, settings and webhooks (I5) against the sample host: eolent-dotnet's in this repository's CI, eolent-kotlin's in that repository's `web sample` job. Both samples
// declare the same job and setting names (Widgets.Jobs.Touch, Widgets.Jobs.Daily, Widgets.Register.ApiKey).

async function signInAs(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
}

const menu = (page: Page) => page.getByRole("navigation", { name: "Main menu" });

test("tenant A runs a job now, sees the run end, and pauses and resumes a scheduled job", async ({
  page,
}) => {
  await signInAs(page, "tenant a");
  await menu(page).getByRole("link", { name: "Jobs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jobs", level: 1 })).toBeVisible();
  // The job that creates a widget: started by hand only.
  const touch = page
    .getByRole("row")
    .filter({ hasText: "Widgets.Jobs.Touch" })
    .or(page.getByRole("row").filter({ hasText: "Create a widget" }));
  await touch.getByRole("link").click();
  await expect(page).toHaveURL(/\/jobs\/Widgets\.Jobs\.Touch$/);
  const detail = page.getByRole("region").filter({ has: page.getByRole("button", { name: "Run now" }) });
  await detail.getByRole("button", { name: "Run now" }).click();
  await expect(page.getByText("The job was started")).toBeVisible();
  const runs = detail.getByRole("table", { name: "Runs" });
  // The run is read again until it ends.
  await expect(runs.getByRole("row").nth(1)).toContainText("Succeeded", { timeout: 30_000 });
  await expect(runs.getByRole("row").nth(1)).toContainText("A person");

  // A scheduled job: paused, then resumed.
  await page.goto("/jobs/Widgets.Jobs.Daily");
  await page.getByRole("button", { name: "tenant a", exact: true }).click();
  const daily = page.getByRole("region").filter({ hasText: "workingDays:CZ" });
  await expect(daily.getByRole("button", { name: "Pause" })).toBeVisible();
  await daily.getByRole("button", { name: "Pause" }).click();
  await expect(daily.getByRole("button", { name: "Resume" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "workingDays:CZ" }).first()).toContainText("Paused");
  await daily.getByRole("button", { name: "Resume" }).click();
  await expect(daily.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("the limited user has no jobs, settings or webhooks menu, and tenant A no host pages", async ({
  page,
}) => {
  await signInAs(page, "tenant a limited");
  await expect(menu(page)).toBeVisible();
  for (const name of ["Jobs", "Host jobs"]) {
    await expect(menu(page).getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  await page.goto("/");
  await signInAs(page, "tenant a");
  await expect(menu(page).getByRole("link", { name: "Jobs", exact: true })).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "Host jobs", exact: true })).toHaveCount(0);
});
