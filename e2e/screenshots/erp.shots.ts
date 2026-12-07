import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { seedErp, tokenOf } from "./seed.ts";
import { dialog, everyWidth, look, refuse, shot, themes } from "./support.ts";
import type { Theme, Width } from "./support.ts";

// Every page of the sales-invoicing application (Parties, Invoicing and the platform modules identity and audit) in the states it has: the list, a record open, the create dialog and a validation error.
// The tenants screens are for host operators: they are taken signed in as the host operator of the backend (EOLENT_TOKEN_HOST_SWITCH), which acts within the newest tenant.

const tokens = process.env.EOLENT_ERP_TOKENS_FILE ?? "/tmp/eolent-erp-tokens.env";
const token = (): string => tokenOf(tokens, "EOLENT_TOKEN_TENANT_B");
const hostToken = (): string => tokenOf(tokens, "EOLENT_TOKEN_HOST_SWITCH");

interface Screen {
  /** The name of the images. */
  readonly name: string;
  /** The address of the list. */
  readonly path: string;
  /** Opens a record (its page, or its edit dialog); absent when the page has none. */
  readonly open?: (page: Page) => Promise<void>;
  /** The button that opens the create dialog; absent when the page has none. */
  readonly create?: string;
  /** The button of the create dialog that sends it. */
  readonly submit?: string;
}

const link = (name: string) => async (page: Page) => {
  await page.getByRole("main").getByRole("link", { name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
};
const edit =
  (row: string, button = "Edit") =>
  async (page: Page): Promise<void> => {
    await page
      .getByRole("row")
      .filter({ hasText: row })
      .getByRole("button", { name: button, exact: true })
      .first()
      .click();
    await expect(dialog(page)).toBeVisible();
  };

const screens: readonly Screen[] = [
  { name: "invoices", path: "/invoices", open: link("Draft"), create: "New invoice" },
  { name: "companies", path: "/companies", open: link("Alder Example Ltd"), create: "New company" },
  { name: "people", path: "/people", open: link("Example Ada"), create: "New person" },
  { name: "memberships", path: "/memberships", create: "New membership" },
  { name: "products", path: "/products", open: edit("Consulting hour"), create: "New product" },
  { name: "price-lists", path: "/price-lists", open: edit("Wholesale 2026"), create: "New price list" },
  {
    name: "customer-groups",
    path: "/customer-groups",
    open: edit("Wholesale"),
    create: "New customer group",
  },
  { name: "units", path: "/units", open: edit("Hour"), create: "New unit" },
  { name: "tax-rates", path: "/tax-rates", open: edit("Standard 21"), create: "New tax rate" },
  { name: "sellers", path: "/sellers", open: link("Alder Example Ltd"), create: "New seller" },
  {
    name: "customer-settings",
    path: "/customer-settings",
    open: async (page) => {
      await page.getByLabel("Customer", { exact: true }).fill("Birch");
      await page.getByRole("listbox").getByRole("option", { name: "Birch Example Trading" }).click();
      await expect(page.getByLabel("Customer group")).toBeVisible();
    },
  },
  {
    name: "relationship-names",
    path: "/relationship-names",
    open: edit("Accountant", "Rename"),
    create: "New relationship name",
    submit: "Save",
  },
  { name: "users", path: "/users", open: link("Clara Clerk"), create: "Invite a user", submit: "Invite" },
  { name: "roles", path: "/roles", open: link("Accountant"), create: "New role" },
  {
    name: "audit-logs",
    // Only the creates of the seeded companies: the rest of the log grows with every run (refused requests are audited too).
    path: "/audit-logs?filter[resource.type]=Parties.Company&filter[outcome]=succeeded",
    open: async (page) => {
      await page.getByRole("main").getByRole("link").first().click();
      await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    },
  },
];

async function visit(page: Page, path: string, theme: Theme, width: Width): Promise<void> {
  await look(page, theme, width);
  await page.goto(path);
}

test.beforeAll(async () => {
  await seedErp(process.env.EOLENT_ERP_API_URL ?? "http://localhost:18081", token());
});

test.beforeEach(async ({ page }) => {
  // Signed in as tenant B (the session the application keeps in sessionStorage), in English.
  const value = token();
  await page.addInitScript((t) => {
    window.sessionStorage.setItem("eolent.erp.token", t);
    window.localStorage.setItem("eolent.erp.culture", "en");
    window.localStorage.setItem("eolent.erp.theme", "system");
  }, value);
});

test("the sign-in page", async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.removeItem("eolent.erp.token");
  });
  // The token buttons are named after the backend's tokens; the image shows the same three whatever the backend wrote.
  await page.route("**/dev/tokens", (route) =>
    route.fulfill({ json: { TENANT_A: "a", TENANT_B: "b", HOST: "h" } }),
  );
  for (const theme of themes) {
    for (const width of everyWidth) {
      await visit(page, "/", theme, width);
      await expect(page.getByRole("button", { name: "tenant a", exact: true })).toBeVisible();
      await shot(page, `sign-in-${theme}-${width}`, { heading: false });
    }
  }
});

/** The screens of the host operator: the tenants of the backend (alpha and beta, made at its start), never changed by the test. */
const hostScreens: readonly Screen[] = [
  { name: "tenants", path: "/tenants", open: link("Alpha"), create: "New tenant" },
];

function shoot(screen: Screen): void {
  test(screen.name, async ({ page }) => {
    for (const theme of themes) {
      for (const width of everyWidth) {
        const at = `${theme}-${width}`;
        await visit(page, screen.path, theme, width);
        await shot(page, `${screen.name}-list-${at}`);
        if (screen.open !== undefined) {
          await screen.open(page);
          await shot(page, `${screen.name}-record-${at}`);
        }
        if (screen.create !== undefined) {
          await visit(page, screen.path, theme, width);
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

for (const screen of screens) {
  shoot(screen);
}

test.describe("host operator", () => {
  test.beforeEach(async ({ page }) => {
    // Runs after the sign-in as tenant B above, so this token is the one the application finds.
    const value = hostToken();
    await page.addInitScript((t) => {
      window.sessionStorage.setItem("eolent.erp.token", t);
    }, value);
  });
  for (const screen of hostScreens) {
    shoot(screen);
  }
});

// The parts of a company's and a person's record that the states above do not reach: the tabs of a company (its addresses, the reporting tree, the actions), the erase dialog, the namesake
// question of a new person and the dialog that ends a membership. None of them changes a record: the dialogs are taken open and the refused create is refused.
test("the tabs and dialogs of the parties", async ({ page }) => {
  const tab = async (name: string): Promise<void> => {
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
  };
  for (const theme of themes) {
    for (const width of everyWidth) {
      const at = `${theme}-${width}`;
      await visit(page, "/companies", theme, width);
      await link("Alder Example Ltd")(page);
      await tab("Reporting");
      await expect(page.getByRole("list", { name: "Reporting" })).toBeVisible();
      await shot(page, `companies-hierarchy-${at}`);
      await tab("Actions");
      await shot(page, `companies-actions-${at}`);
      await page.getByRole("button", { name: "Erase", exact: true }).click();
      await expect(dialog(page)).toBeVisible();
      await shot(page, `companies-erase-${at}`);

      await visit(page, "/companies", theme, width);
      await link("Cedar Example Works")(page);
      await tab("Addresses");
      await expect(page.getByRole("cell", { name: /1 Example Street/ })).toBeVisible();
      await shot(page, `companies-addresses-${at}`);

      await visit(page, "/people", theme, width);
      await page.getByRole("button", { name: "New person", exact: true }).first().click();
      await dialog(page).getByLabel("First name").fill("Ada");
      await dialog(page).getByLabel("Last name").fill("Example");
      await dialog(page).getByRole("button", { name: "Create", exact: true }).click();
      await expect(dialog(page).getByRole("checkbox")).toBeVisible();
      await shot(page, `people-namesake-${at}`);

      await visit(page, "/memberships", theme, width);
      await page
        .getByRole("row")
        .filter({ hasText: "Example Ada" })
        .getByRole("button", { name: "End" })
        .click();
      await expect(dialog(page)).toBeVisible();
      await shot(page, `memberships-end-${at}`);
    }
  }
});

test("the invoice editor between 1024 and 1280 px", async ({ page }) => {
  for (const theme of themes) {
    await visit(page, "/invoices", theme, "mid");
    await screens[0]?.open?.(page);
    await shot(page, `invoices-record-${theme}-mid`);
  }
});
