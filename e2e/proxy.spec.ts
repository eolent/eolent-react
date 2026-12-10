import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The sample application behind e2e/test-proxy.ts (started from this folder by the configuration), in proxy mode (`@eolent/core/proxy`): the proxy's login page signs in with a cookie, the proxy adds the bearer token, and the application never holds a token.
test.use({ baseURL: "http://127.0.0.1:5174" });

async function signInAtTheProxy(page: Page, name: string): Promise<void> {
  await expect(page.getByRole("heading", { name: "Test proxy sign-in" })).toBeVisible();
  await page.getByRole("link", { name, exact: true }).click();
}

test("an unknown person is sent to the proxy's login page and back to the page they asked for", async ({
  page,
}) => {
  await page.goto("/audit-logs");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Faudit-logs$/);
  await signInAtTheProxy(page, "tenant a");
  await expect(page).toHaveURL(/\/audit-logs$/);
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();

  // The application sends no token of its own: the proxy adds it.
  const requests: (string | undefined)[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/widgets")) {
      requests.push(request.headers().authorization);
    }
  });
  await page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Widgets" }).click();
  const name = `proxy widget ${String(Date.now())}`;
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("cell", { name })).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every((value) => value === undefined)).toBe(true);
});

test("a session the proxy dropped sends the browser to the login page again", async ({ page, context }) => {
  await page.goto("/widgets");
  await signInAtTheProxy(page, "tenant a");
  await expect(page.getByRole("heading", { name: "New widget" })).toBeVisible();

  // The proxy forgets the person (the cookie is gone): the next call is refused, and the application goes back to the login page.
  await context.clearCookies();
  await page.getByLabel("Name").fill(`after the session ${String(Date.now())}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fwidgets$/);
});

test("signing out goes through the proxy's logout page", async ({ page }) => {
  await page.goto("/widgets");
  await signInAtTheProxy(page, "tenant a limited");
  await expect(page.getByRole("button", { name: /^Account menu/ })).toBeVisible();
  await page.getByRole("button", { name: /^Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2F$/);
  await expect(page.getByRole("heading", { name: "Test proxy sign-in" })).toBeVisible();
});
