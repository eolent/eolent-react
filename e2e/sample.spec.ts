import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function signInAs(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
}

test("tenant A signs in, lists and creates a widget, and sees the backend's validation error", async ({
  page,
}) => {
  await signInAs(page, "tenant a");
  await expect(
    page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Widgets" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "New widget" })).toBeVisible();

  const name = `e2e widget ${String(Date.now())}`;
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("cell", { name })).toBeVisible();

  // An empty name is refused by the backend with problem details, and the page shows them with the trace id.
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("The request is not valid");
  await expect(alert).toContainText("Reference:");
});

test("the create is audited and the audit log shows it", async ({ page }) => {
  await signInAs(page, "tenant a");
  // The test makes the entry it looks for, so it does not depend on another test having run.
  const name = `e2e audited widget ${String(Date.now())}`;
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("cell", { name })).toBeVisible();
  await page.getByRole("link", { name: "Audit log" }).click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  // The newest create (the log is newest first, and these tests run one at a time) is the one above: its entry holds the name this test made up, so the assertion fails if this create was not audited.
  await page
    .getByRole("row")
    .filter({ hasText: "widgetsWidgetsCreate" })
    .first()
    .getByRole("link")
    .first()
    .click();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
});

test("the audit log keeps its sort and filter in the address, and a reload at that address shows them again", async ({
  page,
}) => {
  await signInAs(page, "tenant a");
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Audit log", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.getByLabel("Filter by Outcome").selectOption("succeeded");
  await page.getByRole("button", { name: "When" }).click();
  // The address is the state: the filter as the API names it, and the sort that the click left (the default newest first, removed by the click).
  await expect.poll(() => decodeURIComponent(page.url())).toContain("filter[outcome]=succeeded");
  await expect.poll(() => decodeURIComponent(page.url())).toContain("sort=");
  const address = page.url();
  // A full page load at the address: this application keeps its session in memory, so sign in again.
  await page.goto(address);
  const signIn = page.getByRole("button", { name: "tenant a", exact: true });
  await signIn.click();
  await expect(page.getByLabel("Filter by Outcome")).toHaveValue("succeeded");
  await expect(page.getByRole("columnheader", { name: "When" })).toHaveAttribute("aria-sort", "none");
});

test("a user with no permissions gets no menu and no access to the page", async ({ page }) => {
  await signInAs(page, "tenant a limited");
  // Wait until the shell has rendered for the signed-in user, so "no links" is about the permissions and not about a page that has not loaded yet.
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main menu" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main menu" }).getByRole("link")).toHaveCount(0);
  await page.goto("/widgets");
  // A full page load drops the session (it lives in memory), so the sign-in page is back; sign in again at the page.
  await page.getByRole("button", { name: "tenant a limited", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
  await expect(page.getByText("No access")).toBeVisible();
  await expect(page.getByRole("heading", { name: "New widget" })).toHaveCount(0);
});

test("the interface switches to Czech and to dark", async ({ page }) => {
  await signInAs(page, "tenant a");
  // The language and theme buttons are in the person's menu; a new language renders the page again, which closes the menu, so it is opened again where it is needed.
  const account = page.getByRole("button", { name: /^Account menu/ });
  await account.click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("cs");
  await expect(page.getByRole("link", { name: "Widgety" })).toBeVisible();
  // The kit's own Czech texts now come with the language, so the menu's name is Czech too. The new texts replace the old ones without drawing the page again, so the menu may still be open.
  if (!(await page.getByRole("button", { name: "Odhlásit" }).isVisible())) {
    await page.getByRole("button", { name: /^Nabídka účtu/ }).click();
  }
  await expect(page.getByRole("button", { name: "Odhlásit" })).toBeVisible();
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("combobox", { name: "Jazyk" }).selectOption("en");
  await expect(page.getByRole("link", { name: "Widgets" })).toBeVisible();
});

test("signing out returns to the sign-in page", async ({ page }) => {
  await signInAs(page, "tenant b");
  await page.getByRole("button", { name: /^Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "tenant b", exact: true })).toBeVisible();
});
