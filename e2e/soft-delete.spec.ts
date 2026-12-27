import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Soft delete on the notes of the sample backend (hub ADR 0039, plan step DL5): the screens are the generator's output for apps/sample/src/notes/note.definition.json. Three people of tenant A hold the ordinary permissions plus Restore, Purge
// or neither (eolent-dotnet AGENTS.md, "Soft delete"). The session lives in memory, so a test moves by clicking, not by loading an address.

const stamp = (): string => `${String(Date.now())}-${String(Math.floor(Math.random() * 1000))}`;

async function signInAs(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Notes", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Notes" })).toBeVisible();
}

/** Makes a note through the create dialog; its record is open afterwards. */
async function newNote(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: "New note", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "New note" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
}

const row = (page: Page, title: string) => page.getByRole("row").filter({ hasText: title });

test("a person who may restore removes a note without a question, undoes it, and restores it from the Deleted view", async ({
  page,
}) => {
  await signInAs(page, "sd restorer");
  const title = `undo ${stamp()}`;
  await newNote(page, title);

  // The first removal asks nothing: the toast offers Undo, and Undo brings the note back.
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Removed", { exact: true })).toBeVisible();
  await expect(row(page, title)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Restored", { exact: true })).toBeVisible();
  await expect(row(page, title)).toHaveCount(1);

  // The second removal is left alone: the note is in the Deleted view, with Restore, and Restore brings it back.
  await page.getByRole("link", { name: title, exact: true }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(row(page, title)).toHaveCount(0);
  await page
    .getByRole("group", { name: "Records" })
    .getByRole("button", { name: "Deleted", exact: true })
    .click();
  await expect(page).toHaveURL(/deleted=1/);
  await row(page, title).getByRole("button", { name: "Restore", exact: true }).click();
  await expect(row(page, title)).toHaveCount(0);
  await page
    .getByRole("group", { name: "Records" })
    .getByRole("button", { name: "Active", exact: true })
    .click();
  await expect(row(page, title)).toHaveCount(1);
});

test("a deleted note opened by its address shows a notice with Restore to a person who may restore", async ({
  page,
}) => {
  await signInAs(page, "sd restorer");
  const title = `notice ${stamp()}`;
  await newNote(page, title);
  await expect(page).toHaveURL(/\/notes\/[0-9a-f-]+$/);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(row(page, title)).toHaveCount(0);
  // Back to the address of the deleted record: the read answers 404, and the notice takes its place.
  await page.goBack();
  await expect(page.getByText("This record was deleted")).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
});

test("a person who may only purge sees the Deleted view with Purge and no Restore, and purges after a question", async ({
  page,
}) => {
  await signInAs(page, "sd purger");
  const title = `purge ${stamp()}`;
  await newNote(page, title);
  // No Undo for this person: the removal asks first.
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove note", exact: true }).click();
  await expect(page.getByText("Removed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);

  await page
    .getByRole("group", { name: "Records" })
    .getByRole("button", { name: "Deleted", exact: true })
    .click();
  const deleted = row(page, title);
  await expect(deleted).toHaveCount(1);
  await expect(deleted.getByRole("button", { name: "Restore", exact: true })).toHaveCount(0);
  await deleted.getByRole("button", { name: "Purge", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Purge for good", exact: true }).click();
  await expect(row(page, title)).toHaveCount(0);
});

test("a person who may neither restore nor purge gets no Deleted view and no Undo", async ({ page }) => {
  await signInAs(page, "sd plain");
  const title = `plain ${stamp()}`;
  await newNote(page, title);
  await expect(page.getByRole("group", { name: "Records" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove note", exact: true }).click();
  await expect(page.getByText("Removed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  await expect(row(page, title)).toHaveCount(0);
});
