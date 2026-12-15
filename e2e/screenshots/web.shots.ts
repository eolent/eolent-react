import { expect, request, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { dialog, everyWidth, look, refuse, shot, themes } from "./support.ts";
import type { Theme, Width } from "./support.ts";

// The web project of an application (web-screenshots.config.ts): the template's sign-in page and the screens that `entity add --ui` writes for the Tracker module of eolent-dotnet's browser proof
// (Ticket with every operation, Comment with a picker of its ticket, Entry without an update and with a remove, Note without a create, Label with only a read and a remove), in the states they have.
// The platform screens (users, roles, audit log) are the kit's and are in the images of apps/sample.

const env = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(
      `The environment variable ${name} is not set: these tests run inside the browser proof of eolent-dotnet (build/web-browser/run.sh with EOLENT_BROWSER_BEFORE).`,
    );
  }
  return value;
};

interface Screen {
  readonly name: string;
  readonly path: string;
  /** The name of a record in the list, opened by its link; absent when the list is empty. */
  readonly open?: string;
  /** Whether the form that _Edit_ opens has an image too. */
  readonly edit?: boolean;
  /** The button that opens the create dialog; absent when the entity has no create. */
  readonly create?: string;
}

const screens: readonly Screen[] = [
  { name: "tickets", path: "/tickets", open: "Printer jams on tray 2", create: "New ticket" },
  { name: "comments", path: "/comments", open: "Checked the rollers", edit: true, create: "New comment" },
  { name: "entries", path: "/entries", open: "Weekly check", create: "New entry" },
  { name: "notes", path: "/notes" },
  { name: "labels", path: "/labels" },
];

/**
 * The records the images show, made through the host's API before the proof's own tests run. Each is looked up by its name first and made only when it is missing: a failed test starts a new worker,
 * which runs this again, and a second ticket of the same name would change the next images.
 */
test.beforeAll(async () => {
  const api = await request.newContext({
    baseURL: env("API_URL"),
    extraHTTPHeaders: { Authorization: `Bearer ${env("ADMIN_TOKEN")}` },
  });
  const ensure = async (
    path: string,
    field: string,
    data: Record<string, unknown>,
  ): Promise<{ id: string }> => {
    const listed = await api.get(`${path}?limit=100`);
    if (!listed.ok()) {
      throw new Error(`GET ${path} answered ${String(listed.status())}: ${await listed.text()}`);
    }
    const { items } = (await listed.json()) as { items: Record<string, unknown>[] };
    const found = items.find((item) => item[field] === data[field]);
    if (found !== undefined) {
      return found as { id: string };
    }
    const response = await api.post(path, { data, headers: { "Idempotency-Key": crypto.randomUUID() } });
    if (!response.ok()) {
      throw new Error(`POST ${path} answered ${String(response.status())}: ${await response.text()}`);
    }
    return (await response.json()) as { id: string };
  };
  // A ticket refers to a priority, a lookup whose rows the host seeds for every tenant (the proof's module: Low, Normal and Very urgent): the images use the row named Normal.
  const priorities = await api.get("/api/v1/priorities?limit=100");
  if (!priorities.ok()) {
    throw new Error(
      `GET /api/v1/priorities answered ${String(priorities.status())}: ${await priorities.text()}`,
    );
  }
  const normal = ((await priorities.json()) as { items: { id: string; name: string }[] }).items.find(
    (item) => item.name === "Normal",
  );
  if (normal === undefined) {
    throw new Error(
      "The priority Normal is not in the tenant: the host must seed the starting rows of the lookup.",
    );
  }
  const priorityId = normal.id;
  const ticket = await ensure("/api/v1/tickets", "name", { name: "Printer jams on tray 2", priorityId });
  await ensure("/api/v1/tickets", "name", { name: "Screen flickers at start", priorityId });
  await ensure("/api/v1/comments", "text", {
    text: "Checked the rollers",
    ticketId: ticket.id,
    email: "service@example.com",
    qty: 3,
    ticketNote: "Tray 2 only",
    price: 12.5,
    done: true,
    due: "2026-01-15",
    at: "2026-01-15T09:30:00Z",
  });
  await ensure("/api/v1/entries", "text", { text: "Weekly check" });
  await api.dispose();
});

/** One page of the identity provider's login: the field is filled again until the hydrated page keeps it (as in the proof's helpers). */
async function loginStep(page: Page, field: string, value: string): Promise<void> {
  const input = page.locator(`input[name="${field}"]`);
  const next = page.getByRole("button", { name: /continue/i });
  await expect(async () => {
    await input.fill(value);
    await expect(next).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await next.click();
}

/** Signs in as the tenant's administrator at the identity provider; the session stays in the page's storage for the next addresses. */
async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /sign in/i }).click();
  await loginStep(page, "loginName", env("ADMIN_EMAIL"));
  await loginStep(page, "password", env("ADMIN_PASSWORD"));
  await expect(page.getByRole("link", { name: "Tickets" }).first()).toBeVisible({ timeout: 30_000 });
}

async function visit(page: Page, path: string, theme: Theme, width: Width): Promise<void> {
  await look(page, theme, width);
  await page.goto(path);
}

test("the sign-in page", async ({ page }) => {
  for (const theme of themes) {
    for (const width of everyWidth) {
      await visit(page, "/", theme, width);
      await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
      await shot(page, `sign-in-${theme}-${width}`);
    }
  }
});

for (const screen of screens) {
  test(screen.name, async ({ page }) => {
    await signIn(page);
    for (const theme of themes) {
      for (const width of everyWidth) {
        const at = `${theme}-${width}`;
        await visit(page, screen.path, theme, width);
        await shot(page, `${screen.name}-list-${at}`);
        if (screen.open !== undefined) {
          await page.getByRole("main").getByRole("link", { name: screen.open, exact: true }).first().click();
          await expect(page.getByRole("heading", { level: 2, name: screen.open })).toBeVisible();
          await shot(page, `${screen.name}-record-${at}`);
          if (screen.edit === true) {
            await page.getByRole("button", { name: "Edit", exact: true }).click();
            await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
            await shot(page, `${screen.name}-edit-${at}`);
          }
        }
        if (screen.create !== undefined) {
          await visit(page, screen.path, theme, width);
          await page.getByRole("button", { name: screen.create, exact: true }).first().click();
          await expect(dialog(page)).toBeVisible();
          await shot(page, `${screen.name}-create-${at}`);
          await refuse(page, "Create");
          await shot(page, `${screen.name}-invalid-${at}`);
        }
      }
    }
  });
}
