import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";
import { compile } from "tailwindcss";

// Compiles the theme with Tailwind itself, so a broken variable mapping fails here and not in an application.
const require = createRequire(import.meta.url);
const tailwindDir = dirname(require.resolve("tailwindcss/package.json"));

async function build(candidates: string[]): Promise<string> {
  const css = `@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/utilities.css" layer(utilities);\n${readFileSync(new URL("./theme.css", import.meta.url), "utf8")}`;
  const compiler = await compile(css, {
    base: tailwindDir,
    loadStylesheet: (id) => {
      const path = id.startsWith("tailwindcss/") ? `${tailwindDir}/${id.slice("tailwindcss/".length)}` : id;
      return Promise.resolve({ path, base: tailwindDir, content: readFileSync(path, "utf8") });
    },
  });
  return compiler.build(candidates);
}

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
});
