import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { unzip } from "../tests/unzip.ts";

// The shapes of an application with relationships between records (docs/plans/kernel-bench.md), one test each, on the gadgets of the sample backend (EOLENT_SAMPLE_BENCH). The session lives in memory, so a test moves by clicking, not by loading an address.

const stamp = (): string => `${String(Date.now())}-${String(Math.floor(Math.random() * 1000))}`;

async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "tenant a", exact: true }).click();
  await openGadgets(page);
}

async function openGadgets(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Gadgets", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Gadgets" })).toBeVisible();
}

/** Makes a gadget through the create dialog; its record is open afterwards. */
async function newGadget(page: Page, name: string, parent?: string): Promise<void> {
  await page.getByRole("button", { name: "New gadget", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New gadget" });
  await dialog.getByLabel("Name").fill(name);
  if (parent !== undefined) {
    await dialog.getByLabel("Parent", { exact: true }).fill(parent);
    await dialog.getByRole("listbox").getByRole("option", { name: parent, exact: true }).click();
  }
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(name) })).toBeVisible();
}

async function newWidget(page: Page, name: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Widgets", exact: true })
    .click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("cell", { name })).toBeVisible();
}

const edit = (page: Page): Promise<void> => page.getByRole("button", { name: "Edit", exact: true }).click();

test("a gadget has its own address, and its links and its tree under its fields", async ({ page }) => {
  await signIn(page);
  const name = `record ${stamp()}`;
  await newGadget(page, name);
  await expect(page).toHaveURL(/\/gadgets\/[0-9a-f-]+$/);
  for (const part of ["Links", "Hierarchy"]) {
    await expect(page.getByRole("region", { name: part, exact: true })).toBeVisible();
  }
  // It opens to read: no input of the record until Edit.
  await expect(page.locator("#record-name")).toHaveCount(0);
});

test("the edit form has two columns and saves; ISO codes are suggested", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  await newGadget(page, `form ${stamp()}`);
  await edit(page);
  const name = page.locator("#record-name");
  const country = page.locator("#record-countryCode");
  // Two columns: the second field of the form sits beside the first, not under it.
  const first = await name.boundingBox();
  const second = await country.boundingBox();
  expect(second?.y).toBe(first?.y);
  expect(second?.x ?? 0).toBeGreaterThan(first?.x ?? 0);
  // The suggestions are the browser's list of the field.
  const list = await country.getAttribute("list");
  await expect(page.locator(`[id="${list ?? ""}"] option[value="CZ"]`)).toHaveCount(1);
  await country.fill("CZ");
  await page.locator("#record-currencyCode").fill("CZK");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // Saved: the record is shown to read again.
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await expect(page.locator("#record-name")).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "CZK", exact: true }).first()).toBeVisible();
});

test("a parent is chosen with a picker, the tree shows it, and a cycle is refused", async ({ page }) => {
  await signIn(page);
  const parent = `parent ${stamp()}`;
  const child = `child ${stamp()}`;
  await newGadget(page, parent);
  await newGadget(page, child, parent);
  const tree = page.getByRole("list", { name: "Hierarchy" });
  await expect(tree.getByRole("listitem")).toHaveText([parent, child]);
  // The parent's record, from the tree: the child cannot become its parent.
  await tree.getByRole("link", { name: parent, exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(parent) })).toBeVisible();
  await edit(page);
  await page.locator("#record-parentId").fill(child);
  await page.getByRole("listbox").getByRole("option", { name: child, exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("A gadget cannot be below itself.").first()).toBeVisible();
});

test("a link has dates; ended ones show only with the history on, and ending asks first", async ({
  page,
}) => {
  await signIn(page);
  const widget = `linked widget ${stamp()}`;
  await newWidget(page, widget);
  await openGadgets(page);
  await newGadget(page, `linked ${stamp()}`);
  await page.getByRole("button", { name: "New link", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New link" });
  await dialog.getByLabel("Widget", { exact: true }).fill(widget);
  await dialog.getByRole("listbox").getByRole("option", { name: widget, exact: true }).click();
  await dialog.getByLabel("Valid from").fill("2026-01-01");
  await dialog.getByRole("button", { name: "Link", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: widget });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "End link" }).click();
  const confirm = page.getByRole("dialog", { name: `End the link to ${widget}?` });
  // Nothing happens until the day is given and the destructive button pressed.
  await expect(confirm.getByRole("button", { name: "End link" })).toBeDisabled();
  await confirm.getByLabel("Valid to").fill("2026-02-01");
  await confirm.getByRole("button", { name: "End link" }).click();
  await expect(page.getByText("No links to show.")).toBeVisible();
  await page.getByLabel("Show ended links").check();
  await expect(row).toContainText("2026-02-01");
});

test("the create menu offers a gadget and a link", async ({ page }) => {
  await signIn(page);
  const gadget = `menu gadget ${stamp()}`;
  const widget = `menu widget ${stamp()}`;
  await newWidget(page, widget);
  const create = async (name: string): Promise<void> => {
    await page.getByRole("button", { name: "+ Create" }).click();
    await page.getByRole("dialog", { name: "Create", exact: true }).getByRole("option", { name }).click();
  };
  await create("New gadget");
  await expect(page.getByRole("dialog", { name: "New gadget" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "New gadget" });
  await dialog.getByLabel("Name").fill(gadget);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(gadget) })).toBeVisible();

  await create("New link");
  await page.getByLabel("Gadget", { exact: true }).fill(gadget);
  await page.getByRole("listbox").getByRole("option", { name: gadget, exact: true }).click();
  await page.getByLabel("Widget", { exact: true }).fill(widget);
  await page.getByRole("listbox").getByRole("option", { name: widget, exact: true }).click();
  await page.getByLabel("Valid from").fill("2026-01-01");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(gadget) })).toBeVisible();
});

test("deactivating asks first", async ({ page }) => {
  await signIn(page);
  const name = `retired ${stamp()}`;
  await newGadget(page, name);
  await page.getByRole("button", { name: "Deactivate", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: `Deactivate ${name}?` });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Deactivate", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Deactivate", exact: true }).click();
  await confirm.getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reactivate", exact: true })).toBeVisible();
});

test("leaving an edited form asks first", async ({ page }) => {
  await signIn(page);
  const name = `guarded ${stamp()}`;
  await newGadget(page, name);
  await edit(page);
  await page.locator("#record-name").fill(`${name} changed`);
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Widgets", exact: true })
    .click();
  const leave = page.getByRole("dialog", { name: "Leave without saving?" });
  await leave.getByRole("button", { name: "Stay" }).click();
  await expect(page.locator("#record-name")).toHaveValue(`${name} changed`);
});

test("a second gadget of the same name asks whether it is a different one", async ({ page }) => {
  await signIn(page);
  const name = `twin ${stamp()}`;
  await newGadget(page, name);
  await page.getByRole("button", { name: "New gadget", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New gadget" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog.getByText(/A gadget with this name already exists/).first()).toBeVisible();
  await dialog.getByLabel("It is a different gadget with the same name").check();
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name, exact: true })).toHaveCount(2);
});

test("the list goes to Excel: every gadget, not only the loaded page, with the columns shown", async ({
  page,
}) => {
  await signIn(page);
  const name = `=A1 Žluťoučký ${stamp()}`;
  await newGadget(page, name);
  await openGadgets(page);
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Country" }).uncheck();
  // How many there are, asked of the backend the way the export asks.
  const counted = page.waitForResponse(
    (response) => response.url().includes("/api/v1/gadgets?") && response.url().includes("includeTotal=true"),
  );
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export to Excel", exact: true }).click();
  const { totalCount } = (await (await counted).json()) as { totalCount: number };
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^Gadgets \d{4}-\d{2}-\d{2}\.xlsx$/);
  const sheet = unzip(readFileSync(await download.path())).get("xl/worksheets/sheet1.xml") ?? "";
  expect(sheet.match(/<row /g)).toHaveLength(totalCount + 1);
  // A name that looks like a formula is text.
  expect(sheet).toContain(`t="inlineStr"><is><t xml:space="preserve">${name}</t>`);
  expect(sheet).not.toContain("<f>");
  expect(sheet).toContain(">Currency</t>");
  expect(sheet).not.toContain(">Country</t>");
  await expect(page.getByText(`Exported rows: ${String(totalCount)}`)).toBeVisible();
});
