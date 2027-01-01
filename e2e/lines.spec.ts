import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// A record with lines on the quotes of the sample backend (hub spec/lines.md): the screens are the generator's output for apps/sample/src/sales/quote.definition.json.

const stamp = (): string => `${String(Date.now())}-${String(Math.floor(Math.random() * 1000))}`;

async function openQuotes(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "tenant a", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Quotes", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Quotes" })).toBeVisible();
}

test("a quote with two lines is saved by keyboard only, with the amounts the server computed", async ({
  page,
}) => {
  await openQuotes(page);
  const title = `lines ${stamp()}`;
  await page.getByRole("button", { name: "New quote", exact: true }).first().press("Enter");
  const dialog = page.getByRole("dialog", { name: "New quote" });
  await dialog.getByLabel(/^Title/).fill(title);
  await dialog.getByRole("button", { name: "Add line", exact: true }).press("Enter");
  const field = (name: string, line: number) =>
    dialog.getByLabel(new RegExp(`^${name}, line ${String(line)}`));
  await field("Description", 1).fill("Paper");
  await field("Quantity", 1).fill("3");
  await field("Unit price", 1).fill("69.3");
  await field("Unit price", 1).press("Enter");
  await field("Description", 2).fill("Ink");
  await field("Quantity", 2).fill("1");
  await field("Unit price", 2).fill("70.97");
  // A third line is added and removed again, with the key that takes no word deletion.
  await field("Unit price", 2).press("Enter");
  await field("Description", 3).fill("Not wanted");
  await field("Description", 3).press("Control+Shift+Backspace");
  await expect(dialog.getByRole("button", { name: "Undo removing Not wanted" })).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "207.90", exact: true })).toBeVisible();
  await field("Unit price", 2).press("ControlOrMeta+Enter");

  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Paper", exact: true })).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: title }).getByRole("cell", { name: "278.87" }),
  ).toBeVisible();
});
