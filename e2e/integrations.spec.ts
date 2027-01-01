import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The screens of the platform modules jobs, settings and webhooks (I5) against the sample host: eolent-dotnet's in this repository's CI, eolent-kotlin's in that repository's `web sample` job. Both samples
// declare the same job and setting names (Widgets.Jobs.Touch, Widgets.Jobs.Daily, Widgets.Register.ApiKey) and publish widgets.widget.created.
// The webhook test starts a receiver on E2E_WEBHOOK_RECEIVER_PORT (default 5199) of 127.0.0.1; the host must exempt that address from its check of private targets (a test deployment only:
// Eolent__OutgoingAddresses__Exempt__0=127.0.0.1:5199 for eolent-dotnet's sample, the same setting for eolent-kotlin's sample host).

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
    .or(
      page.getByRole("row").filter({ has: page.getByRole("link", { name: "Create a widget", exact: true }) }),
    );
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

test("tenant A sets a secret setting, never sees it again, and clears it", async ({ page }) => {
  const secret = `e2e-secret-${String(Date.now())}`;
  await signInAs(page, "tenant a");
  await menu(page).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: "Widgets.Register.ApiKey" });
  // Not set yet: the button says Set (after a save, Replace).
  await row.getByRole("button", { name: /^(Set|Replace) Widgets\.Register\.ApiKey$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Change Widgets.Register.ApiKey" });
  const field = dialog.getByLabel("New value");
  await expect(field).toHaveAttribute("type", "password");
  await expect(field).toHaveValue("");
  await field.fill(secret);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The setting was saved")).toBeVisible();
  await expect(row).toContainText("Set");
  await expect(row).toContainText("changed");
  // Nowhere on the page, and not after a reload either: the backend never returns it.
  expect(await page.content()).not.toContain(secret);
  await page.reload();
  await page.getByRole("button", { name: "tenant a", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(row).toContainText("Set");
  expect(await page.content()).not.toContain(secret);
  await row.getByRole("button", { name: "Replace Widgets.Register.ApiKey" }).click();
  await expect(dialog.getByLabel("New value")).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await row.getByRole("button", { name: "Clear Widgets.Register.ApiKey" }).click();
  await page
    .getByRole("dialog", { name: "Clear Widgets.Register.ApiKey?" })
    .getByRole("button", { name: "Clear" })
    .click();
  await expect(row).toContainText("Not set");
});

interface Received {
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
}

const receiverPort = Number(process.env.E2E_WEBHOOK_RECEIVER_PORT ?? "5199");

/** A receiver that records every request and answers 200. */
async function startReceiver(): Promise<{ server: Server; received: Received[] }> {
  const received: Received[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8");
    });
    request.on("end", () => {
      received.push({ headers: request.headers, body });
      response.writeHead(200).end();
    });
  });
  // A taken port fails the test at once with its reason, instead of waiting for the timeout.
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(receiverPort, "127.0.0.1", resolve);
  });
  return { server, received };
}

/** Whether a request carries a Standard Webhooks signature made with this secret (`whsec_` and the key in base64). */
function signedWith(request: Received, secret: string): boolean {
  const id = String(request.headers["webhook-id"]);
  const timestamp = String(request.headers["webhook-timestamp"]);
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${request.body}`).digest("base64");
  return String(request.headers["webhook-signature"])
    .split(" ")
    .some((signature) => signature === `v1,${expected}`);
}

test("tenant A subscribes a receiver, sees the secret once, gets a signed delivery and resends it", async ({
  page,
}) => {
  const { server, received } = await startReceiver();
  try {
    await signInAs(page, "tenant a");
    await menu(page).getByRole("link", { name: "Webhooks", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible();
    const url = `http://127.0.0.1:${String(receiverPort)}/hooks/${String(Date.now())}`;
    await page.getByRole("button", { name: "New subscription" }).click();
    const form = page.getByRole("dialog", { name: "New subscription" });
    await form.getByLabel(/^Address/).fill(url);
    await form.getByLabel(/^Event types/).fill("widgets.*");
    await form.getByRole("button", { name: "Create", exact: true }).click();
    const shown = page.getByRole("dialog", { name: "The signing secret" });
    await expect(shown).toContainText("This is the only time the secret is shown.");
    const secret = (await shown.getByLabel("Signing secret").textContent()) ?? "";
    expect(secret).toMatch(/^whsec_/);
    // Escape does not close it; only the button does, and then the secret is gone from the page.
    await page.keyboard.press("Escape");
    await expect(shown).toBeVisible();
    await shown.getByRole("button", { name: "I have stored it" }).click();
    await expect(shown).toHaveCount(0);
    expect(await page.content()).not.toContain(secret);
    // The new subscription is open at its own address.
    await expect(page).toHaveURL(/\/webhook-subscriptions\/[0-9a-f-]{36}$/);
    const address = page.url();

    // An event: a widget of tenant A.
    await menu(page).getByRole("link", { name: "Widgets", exact: true }).click();
    await page.getByLabel("Name").fill(`e2e hooked widget ${String(Date.now())}`);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect.poll(() => received.length, { timeout: 30_000 }).toBeGreaterThan(0);
    const first = received[0];
    if (first === undefined) {
      throw new Error("The receiver got nothing.");
    }
    expect(signedWith(first, secret)).toBe(true);
    expect(JSON.parse(first.body)).toMatchObject({ type: "widgets.widget.created" });

    // The delivery on the page, and Resend: the receiver gets the same webhook-id again.
    await page.goto(address);
    await page.getByRole("button", { name: "tenant a", exact: true }).click();
    const deliveries = page.getByRole("table", { name: "Deliveries" });
    await expect(async () => {
      await page.getByRole("button", { name: "Refresh" }).click();
      await expect(deliveries.getByRole("row").nth(1)).toContainText("Delivered", { timeout: 1_000 });
    }).toPass({ timeout: 30_000 });
    const before = received.length;
    await deliveries
      .getByRole("button", { name: /^Resend / })
      .first()
      .click();
    await expect(page.getByText("The event is sent again, with the same webhook-id")).toBeVisible();
    await expect.poll(() => received.length, { timeout: 30_000 }).toBeGreaterThan(before);
    const again = received.at(-1);
    expect(again?.headers["webhook-id"]).toBe(first.headers["webhook-id"]);
    expect(again !== undefined && signedWith(again, secret)).toBe(true);

    // Delete it, so later runs on the same database do not deliver to a closed port.
    await page.getByRole("button", { name: "Delete" }).click();
    await page
      .getByRole("dialog", { name: /^Delete the subscription/ })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(page.getByText("The subscription was deleted")).toBeVisible();
  } finally {
    // Closed before the next test, so the port is free for a later run.
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
});

test("the limited user has no jobs, settings or webhooks menu, and tenant A no host pages", async ({
  page,
}) => {
  await signInAs(page, "tenant a limited");
  await expect(menu(page)).toBeVisible();
  for (const name of ["Jobs", "Host jobs", "Settings", "Host settings", "Webhooks", "Host webhooks"]) {
    await expect(menu(page).getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  await page.goto("/");
  await signInAs(page, "tenant a");
  await expect(menu(page).getByRole("link", { name: "Jobs", exact: true })).toBeVisible();
  for (const name of ["Host jobs", "Host settings", "Host webhooks"]) {
    await expect(menu(page).getByRole("link", { name, exact: true })).toHaveCount(0);
  }
});
