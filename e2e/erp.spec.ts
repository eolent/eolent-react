import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function signInAs(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
}

async function open(page: Page, menu: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: menu, exact: true })
    .click();
}

const year = String(new Date().getFullYear());

test("the whole sales flow: companies, a seller with a series, a tax rate, an invoice that is confirmed and printed once", async ({
  page,
  context,
}) => {
  // The names are made in the test, so a retry of a failed attempt starts with names of its own.
  const stamp = `${String(Date.now())}-${String(Math.floor(Math.random() * 1000))}`;
  // The first number of the seller's series is the run's own too: the invoice is found by its number in "Go to", and a second run on the same database (a retry, the plain kit's run) must not find the first one's: six random digits, so runs on one database practically never meet.
  const first = 100_000 + Math.floor(Math.random() * 900_000);
  await signInAs(page, "tenant a");

  // Two companies: the customer and the seller's own company.
  for (const name of [`E2E Customer ${stamp}`, `E2E Seller ${stamp}`]) {
    await open(page, "Companies");
    // An empty list has a second button of the same name in its empty state: the one in the header is the first.
    await page.getByRole("button", { name: "New company" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New company" });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    // The open company is in the address.
    await expect(page).toHaveURL(/\/companies\/[0-9a-f-]+$/);
  }
  // The page has one h1, and a form with unsaved input asks before the menu leaves the page.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Companies");
  await page.getByLabel("Name", { exact: true }).fill(`E2E Seller ${stamp} changed`);
  await open(page, "People");
  const leave = page.getByRole("dialog", { name: "Leave without saving?" });
  await expect(leave).toBeVisible();
  await leave.getByRole("button", { name: "Stay" }).click();
  await expect(page).toHaveURL(/\/companies\/[0-9a-f-]+$/);
  await page.getByLabel("Name", { exact: true }).fill(`E2E Seller ${stamp}`);
  // The reporting tab of the company just made (no memberships yet): the backend answers an empty tree.
  await page.getByRole("tab", { name: "Reporting" }).click();
  await expect(page.getByText("No memberships here for this view.")).toBeVisible();

  // A person: the open person is in the address too, and a reload shows it again.
  await open(page, "People");
  await page.getByRole("button", { name: "New person" }).first().click();
  const person = page.getByRole("dialog", { name: "New person" });
  await person.getByLabel("First name").fill("Eva");
  await person.getByLabel("Last name").fill(`Tester ${stamp}`);
  await person.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Eva Tester ${stamp}`) })).toBeVisible();
  await expect(page).toHaveURL(/\/people\/[0-9a-f-]+$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: new RegExp(`Eva Tester ${stamp}`) })).toBeVisible();

  // The filters of a list are in the address too: they survive a reload and "Clear filters" removes them.
  await open(page, "Companies");
  const search = page.getByLabel("Search by name, number or e-mail");
  await search.fill(`E2E Seller ${stamp}`);
  await expect(page).toHaveURL(/[?&]q=E2E\+Seller/);
  await page.reload();
  await expect(search).toHaveValue(`E2E Seller ${stamp}`);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(search).toHaveValue("");

  // A tax rate.
  await open(page, "Tax rates");
  // An empty list has a second button of the same name in its empty state: the one in the header is the first.
  await page.getByRole("button", { name: "New tax rate" }).first().click();
  const rate = page.getByRole("dialog", { name: "New tax rate" });
  await rate.getByLabel("Name").fill(`E2E 21 ${stamp}`);
  await rate.getByLabel("Rate").fill("21");
  await rate.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("cell", { name: `E2E 21 ${stamp}` })).toBeVisible();

  // A seller with a number series of the format the owner asked for: the example shows the first number before it is saved.
  await open(page, "Sellers");
  await page.getByRole("button", { name: "New seller" }).click();
  const seller = page.getByRole("dialog", { name: "New seller" });
  // The company is one combobox: type a part of the name, choose the match.
  await seller.getByLabel("Company", { exact: true }).fill(`E2E Seller ${stamp}`);
  await seller
    .getByRole("listbox")
    .getByRole("option", { name: `E2E Seller ${stamp}` })
    .click();
  await seller.getByRole("button", { name: "Create" }).click();
  await page.getByRole("tab", { name: "Number series" }).click();
  await page.getByLabel("Number format").fill("{yyyy}{counter:0000}");
  await page.getByLabel("First counter").fill(String(first));
  await expect(page.getByTestId("series-example")).toContainText(`${year}${String(first)}`);
  await page.getByRole("button", { name: "Add a number series" }).last().click();
  // The panel of the seller that was just made: only its own series are in it.
  await expect(
    page.getByRole("tabpanel").getByRole("cell", { name: `${year}${String(first)}`, exact: true }),
  ).toHaveCount(1);

  // The open seller is in the address, and a reload shows it again.
  await expect(page).toHaveURL(/\/sellers\/[0-9a-f-]+$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: `E2E Seller ${stamp}` })).toBeVisible();

  // A draft invoice with a line: the totals are the backend's.
  await open(page, "Invoices");
  // An empty list has a second button of the same name in its empty state: the one in the header is the first.
  await page.getByRole("button", { name: "New invoice" }).first().click();
  const draft = page.getByRole("dialog", { name: "New invoice" });
  await draft.getByLabel("Seller").selectOption({ label: `E2E Seller ${stamp}` });
  await draft.getByLabel("Customer", { exact: true }).fill(`E2E Customer ${stamp}`);
  await draft
    .getByRole("listbox")
    .getByRole("option", { name: `E2E Customer ${stamp}` })
    .click();
  await draft.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("button", { name: "Confirm and take the number" })).toBeDisabled();
  await page.getByLabel("Description").fill("Consulting");
  await page.getByLabel("Quantity").fill("2");
  await page.getByLabel("Unit price").fill("100");
  await page.getByLabel("VAT rate").selectOption({ label: `E2E 21 ${stamp} (21 %)` });
  await page.getByRole("button", { name: "Add a line" }).last().click();
  await expect(page.getByTestId("totals")).toContainText("242");
  // The entry row is ready for the next line: focus is back at its first field.
  await expect(page.getByLabel("Product")).toBeFocused();

  // Change the line in place: the backend's totals follow.
  await page.getByRole("button", { name: "Edit line" }).click();
  const editLine = page.getByRole("row", { name: "Edit line", exact: true });
  await editLine.getByLabel("Quantity").fill("3");
  // Enter in a cell saves the row (the fields belong to the form of the row by its id).
  await editLine.getByLabel("Quantity").press("Enter");
  await expect(editLine).toHaveCount(0);
  await expect(page.getByTestId("totals")).toContainText("363");

  // Remove the line and take it back: the toast offers Undo, which adds the same line again.
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("totals")).not.toContainText("363");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("totals")).toContainText("363");
  await expect(page.getByRole("cell", { name: "Consulting" })).toBeVisible();

  // Confirm: the invoice takes its number and is read only.
  await page.getByRole("button", { name: "Confirm and take the number" }).click();
  // It asks first: confirming takes the number for good.
  await page
    .getByRole("dialog", { name: "Confirm this invoice?" })
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: new RegExp(`${year}${String(first)}`) })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveCount(0);

  // The confirmed invoice is in the address, so a reload opens it again (the session is kept too).
  await expect(page).toHaveURL(/\/invoices\/[0-9a-f-]+$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: new RegExp(`${year}${String(first)}`) })).toBeVisible();

  // Print: the print link opens the printable page in a new tab, once.
  const popupPromise = context.waitForEvent("page");
  await page.getByRole("button", { name: "Print" }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/api\/v1\/print\//);
  await expect(popup.locator("body")).toContainText(`${year}${String(first)}`);
  const again = await page.request.get(popup.url());
  expect(again.status()).toBe(410);

  // "Go to" finds records, not only pages: the customer by name, and the invoice by its number.
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  await palette.getByRole("combobox").fill(`E2E Customer ${stamp}`);
  await palette.getByRole("option", { name: new RegExp(`E2E Customer ${stamp}`) }).click();
  await expect(page).toHaveURL(/\/companies\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: `E2E Customer ${stamp}` })).toBeVisible();
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill(`${year}${String(first)}`);
  await palette.getByRole("option", { name: new RegExp(`${year}${String(first)}`) }).click();
  await expect(page).toHaveURL(/\/invoices\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: new RegExp(`${year}${String(first)}`) })).toBeVisible();

  // "+ Create" from any page: it goes to the list and opens the create dialog, and the request is not left in the address.
  await page.getByRole("button", { name: "+ Create" }).click();
  await page
    .getByRole("dialog", { name: "Create", exact: true })
    .getByRole("option", { name: "New company" })
    .click();
  await expect(page.getByRole("dialog", { name: "New company" })).toBeVisible();
  await expect(page).toHaveURL(/\/companies$/);
});

test("the audit log keeps its sort and filter in the address, and a reload at that address shows them again", async ({
  page,
}) => {
  await signInAs(page, "tenant a");
  await open(page, "Audit log");
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.getByLabel("Filter by Outcome").selectOption("succeeded");
  await page.getByRole("button", { name: "When" }).click();
  // The address is the state: the filter as the API names it, and the sort that the click left (the default newest first, removed by the click).
  await expect.poll(() => decodeURIComponent(page.url())).toContain("filter[outcome]=succeeded");
  await expect.poll(() => decodeURIComponent(page.url())).toContain("sort=");
  const address = page.url();
  // A full page load at the address: this application keeps its session for the tab, but sign in again if it asks.
  await page.goto(address);
  const signIn = page.getByRole("button", { name: "tenant a", exact: true });
  await signIn.click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.getByLabel("Filter by Outcome")).toHaveValue("succeeded");
  await expect(page.getByRole("columnheader", { name: "When" })).toHaveAttribute("aria-sort", "none");
});

test("a user who may only read sees no new buttons and no create dialog", async ({ page }) => {
  await signInAs(page, "tenant a limited");
  await open(page, "Companies");
  await expect(page.getByRole("heading", { name: "Companies" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New company" })).toHaveCount(0);
  for (const [menu, button] of [
    ["Sellers", "New seller"],
    ["Tax rates", "New tax rate"],
    ["Products", "New product"],
  ] as const) {
    await open(page, menu);
    await expect(page.getByRole("heading", { name: menu })).toBeVisible();
    // Every page has exactly one h1.
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("button", { name: button })).toHaveCount(0);
  }
});

test("the screens switch to Czech", async ({ page }) => {
  await signInAs(page, "tenant a");
  // The language buttons are in the person's menu.
  await page.getByRole("button", { name: /^Account menu/ }).click();
  await page.getByRole("button", { name: "Česky" }).click();
  await expect(page.getByRole("link", { name: "Firmy", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Faktury", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Faktury" })).toBeVisible();
});
