import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** The two themes and the two widths of decision 7; `mid` is the one extra width of the invoice editor (rounding row C1 changes its columns between 1024 and 1280 px). */
export const themes = ["light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const widths = {
  wide: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
  mid: { width: 1152, height: 800 },
} as const;
export type Width = keyof typeof widths;
export const everyWidth: readonly Width[] = ["wide", "phone"];

/** The browser's clock: forms that start with today's date (a new invoice) show this one. */
export const today = new Date("2026-03-02T10:00:00Z");

/** Prepares a page for a screenshot in a theme and at a width: the colour scheme, the size and a fixed clock. */
export async function look(page: Page, theme: Theme, width: Width): Promise<void> {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.setViewportSize(widths[width]);
  await page.clock.setFixedTime(today);
}

/** Waits until the page has loaded what it shows: its heading, no spinner, no request running, and the fonts. */
export async function settled(page: Page, heading = true): Promise<void> {
  if (heading) {
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
  // A spinner (an alert can be a status too, so the spinning mark is what is waited for).
  await expect(page.locator(".animate-spin")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/**
 * Writes fixed values over what changes from run to run, in the text the page shows: the dates of today and yesterday (when the backend made a record), times of day, timestamps, the ids the backend
 * makes (UUID version 7) and trace ids. Painting them over would not be enough: their width moves the columns of a table. The seeded dates (January 2026) and the fixed ids of the fixtures (UUID
 * version 4: the tenant, the principals) stay as they are. Only the text of existing nodes changes, so React keeps its nodes.
 */
export async function steady(page: Page): Promise<void> {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  await page.evaluate(
    (recent) => {
      const fixed = new Date("2026-01-01T12:00:00Z");
      const variants = (date: Date): string[] => [
        date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        }),
        date.toLocaleDateString("en-US", { timeZone: "UTC" }),
        date.toISOString().slice(0, 10),
      ];
      const dates = recent.flatMap((iso) => {
        const to = variants(fixed);
        return variants(new Date(iso)).map((from, index) => [from, to[index] ?? from] as const);
      });
      const rules: [RegExp, string][] = [
        [/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?/g, "2026-01-01T12:00:00.000Z"],
        [/(?<![\d:])\d{1,2}:\d{2}:\d{2}\s?(AM|PM)/g, "12:00:00 PM"],
        [/(?<![\d:])\d{1,2}:\d{2}\s?(AM|PM)/g, "12:00 PM"],
        [
          /[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/g,
          "01900000-0000-7000-8000-000000000000",
        ],
        [/\b[0-9a-f]{32}\b/g, "00000000000000000000000000000000"],
      ];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        let text = node.nodeValue ?? "";
        for (const [pattern, value] of rules) {
          text = text.replace(pattern, value);
        }
        for (const [from, to] of dates) {
          text = text.split(from).join(to);
        }
        if (text !== node.nodeValue) {
          node.nodeValue = text;
        }
      }
    },
    [new Date(now).toISOString(), new Date(now - day).toISOString()],
  );
}

/** Takes the screenshot of a state, softly: every other state is still taken when one differs. */
export async function shot(
  page: Page,
  name: string,
  options: { heading?: boolean; mask?: Locator[] } = {},
): Promise<void> {
  await settled(page, options.heading ?? true);
  // The whole page, taken by making the window as tall as the page rather than with fullPage: a sticky part (the footer of a long form) then sits where it does for a user who scrolled to it,
  // instead of where the first screen ended.
  const size = page.viewportSize();
  if (size === null) {
    throw new Error("The page has no viewport size.");
  }
  if (name === "companies-hierarchy-light-phone") {
    const diag = (): Promise<string> =>
      page.evaluate(() =>
        [
          `DIAG inner ${String(window.innerHeight)} scrollHeight ${String(document.documentElement.scrollHeight)} scrollY ${String(window.scrollY)}`,
          ...[...document.querySelectorAll("#main *")]
            .map((element) => ({ element, box: element.getBoundingClientRect() }))
            .filter(({ box }) => box.bottom + window.scrollY > 780)
            .map(
              ({ element, box }) =>
                `${element.tagName} ${String(Math.round(box.top + window.scrollY))}-${String(Math.round(box.bottom + window.scrollY))} ${getComputedStyle(element).position} ${element.outerHTML.slice(0, 160)}`,
            ),
        ].join("\nDIAG "),
      );
    console.log(await diag());
    await page.waitForTimeout(3000);
    console.log(`DIAG later\n${await diag()}`);
  }
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > size.height) {
    await page.setViewportSize({ width: size.width, height });
    await settled(page, options.heading ?? true);
  }
  await steady(page);
  await expect.soft(page).toHaveScreenshot(`${name}.png`, {
    mask: options.mask ?? [],
  });
  await page.setViewportSize(size);
}

/** The create dialog (or another one) that is open. */
export function dialog(page: Page): Locator {
  return page.getByRole("dialog");
}

/** Submits an empty create dialog and waits for the backend's refusal under the fields or as a problem. */
export async function refuse(page: Page, submit: string): Promise<void> {
  await dialog(page).getByRole("button", { name: submit, exact: true }).click();
  await expect(dialog(page).locator('[aria-invalid="true"], [role="alert"]').first()).toBeVisible();
}
