import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { seedSample, tokenOf } from "./seed.ts";
import { dialog, everyWidth, look, refuse, shot, themes } from "./support.ts";
import type { Theme, Width } from "./support.ts";

// The pages of the sample application: the widgets (a list with its create form, and the backend's refusal as problem details), sign-in and the screens of the identity, tenants and audit modules. It keeps the session in memory, so every visit signs in.

const tokens = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "/tmp/eolent-sample-tokens.env";

async function visit(page: Page, path: string, theme: Theme, width: Width, user = "tenant b"): Promise<void> {
  await look(page, theme, width);
  await page.goto(path);
  await page.getByRole("button", { name: user, exact: true }).click();
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
}

test.beforeAll(async () => {
  await seedSample(
    process.env.EOLENT_API_URL ?? "http://localhost:18080",
    tokenOf(tokens, "EOLENT_TOKEN_TENANT_B"),
  );
});

test("the sign-in page", async ({ page }) => {
  // The token buttons are named after the backend's tokens; the image shows the same three whatever the backend wrote.
  await page.route("**/dev/tokens", (route) =>
    route.fulfill({ json: { TENANT_A: "a", TENANT_B: "b", HOST: "h" } }),
  );
  for (const theme of themes) {
    for (const width of everyWidth) {
      await look(page, theme, width);
      await page.goto("/");
      await expect(page.getByRole("button", { name: "tenant a", exact: true })).toBeVisible();
      await shot(page, `sign-in-${theme}-${width}`, { heading: false });
    }
  }
});

/** A screen of a platform module: its list, a record, and the create dialog with the backend's refusal. */
interface Screen {
  readonly name: string;
  readonly path: string;
  /** The text of the link that opens a record; empty for the first link of the page. */
  readonly record: string;
  readonly create?: string;
  readonly submit?: string;
  /** The token button to sign in with; tenant B unless the screen is the host operator's. */
  readonly user?: string;
}

const screens: readonly Screen[] = [
  { name: "users", path: "/users", record: "Clara Clerk", create: "Invite a user", submit: "Invite" },
  { name: "roles", path: "/roles", record: "Accountant", create: "New role" },
  // The tenants of the backend (made at its start) are never changed by the test.
  { name: "tenants", path: "/tenants", record: "Alpha", create: "New tenant", user: "host switch" },
  // Only the creates of widgets: the rest of the log grows with every run (refused requests are audited too).
  {
    name: "audit-logs",
    path: "/audit-logs?filter[resource.type]=Widgets.Widget&filter[outcome]=succeeded",
    record: "",
  },
];

for (const screen of screens) {
  test(screen.name, async ({ page }) => {
    for (const theme of themes) {
      for (const width of everyWidth) {
        const at = `${theme}-${width}`;
        await visit(page, screen.path, theme, width, screen.user);
        await shot(page, `${screen.name}-list-${at}`);
        const main = page.getByRole("main");
        const link =
          screen.record === ""
            ? main.getByRole("link")
            : main.getByRole("link", { name: screen.record, exact: true });
        await link.first().click();
        await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
        await shot(page, `${screen.name}-record-${at}`);
        if (screen.create !== undefined) {
          await visit(page, screen.path, theme, width, screen.user);
          await page.getByRole("button", { name: screen.create, exact: true }).first().click();
          await expect(dialog(page)).toBeVisible();
          await shot(page, `${screen.name}-create-${at}`);
          await refuse(page, screen.submit ?? "Create");
          await shot(page, `${screen.name}-invalid-${at}`);
        }
      }
    }
  });
}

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

// The shapes of an application with relationships (docs/plans/kernel-bench.md): the gadgets' list, a record with each of its tabs, the dialog that ends a link and the question about a second gadget of one name.
test("gadgets", async ({ page }) => {
  const tab = async (name: string): Promise<void> => {
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
  };
  for (const theme of themes) {
    for (const width of everyWidth) {
      const at = `${theme}-${width}`;
      await visit(page, "/gadgets", theme, width);
      await shot(page, `gadgets-list-${at}`);
      await page.getByRole("main").getByRole("link", { name: "Workshop", exact: true }).click();
      await expect(page.locator("#gadget-name")).toHaveValue("Workshop");
      await shot(page, `gadgets-record-${at}`);
      await tab("Links");
      await expect(page.getByRole("cell", { name: "Red widget", exact: true })).toBeVisible();
      await shot(page, `gadgets-links-${at}`);
      await page.getByRole("button", { name: "End link", exact: true }).click();
      await expect(dialog(page)).toBeVisible();
      await shot(page, `gadgets-end-link-${at}`);
      await dialog(page).getByRole("button", { name: "Cancel", exact: true }).click();
      await tab("Hierarchy");
      await expect(page.getByRole("listitem").filter({ hasText: "Lathe" })).toBeVisible();
      await shot(page, `gadgets-hierarchy-${at}`);
      await page.getByRole("button", { name: "New gadget", exact: true }).first().click();
      await dialog(page).getByLabel("Name").fill("Workshop");
      await dialog(page).getByRole("button", { name: "Create", exact: true }).click();
      await expect(dialog(page).getByRole("checkbox")).toBeVisible();
      await shot(page, `gadgets-namesake-${at}`);
    }
  }
});
