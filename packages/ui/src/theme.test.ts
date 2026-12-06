import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { compileStylesheet, compileWithTailwind } from "../contract/tailwind.ts";

// Compiles the theme with Tailwind itself, so a broken variable mapping fails here and not in an application. The token variables every implementation must define are checked by the
// contract tests (contract.test.tsx); this file checks what is specific to the default kit: the Tailwind colours and the dark variant, and that dark defines every token light does.
const build = (candidates: string[]): Promise<string> =>
  compileWithTailwind(join(import.meta.dirname, "styles.css"), candidates);

describe("theme.css", () => {
  it("makes the token utilities and the dark variant available", async () => {
    const out = await build([
      "bg-background",
      "text-muted-foreground",
      "border-border",
      "bg-primary/90",
      "dark:bg-card",
    ]);
    expect(out).toContain(".bg-background");
    expect(out).toContain("var(--background)");
    expect(out).toContain(".text-muted-foreground");
    expect(out).toContain(".border-border");
    expect(out).toMatch(/\.dark\\:bg-card/);
    expect(out).toContain(":where(.dark, .dark *)");
  });

  it("defines every colour token for light and for dark", () => {
    const css = readFileSync(new URL("./theme.css", import.meta.url), "utf8");
    const block = (selector: string): string[] => {
      const start = css.indexOf(`${selector} {`);
      expect(start, `${selector} block exists in theme.css`).toBeGreaterThanOrEqual(0);
      const body = css.slice(start, css.indexOf("}", start));
      return [...body.matchAll(/--([a-z-]+):/g)]
        .map((match) => match[1] ?? "")
        .filter((name) => name !== "radius");
    };
    const light = block(":root");
    expect(light.length).toBeGreaterThan(10);
    expect(block(".dark").sort()).toEqual(light.sort());
  });

  it("styles.css points Tailwind at the kit's own sources, relative to the package", async () => {
    const compiler = await compileStylesheet(join(import.meta.dirname, "styles.css"));
    expect(compiler.sources).toEqual([{ base: import.meta.dirname, pattern: "./", negated: false }]);
    // The kit's components are in that folder, so a scan of it finds their classes.
    expect(readFileSync(join(import.meta.dirname, "components.tsx"), "utf8")).toContain("bg-primary");
  });
});
