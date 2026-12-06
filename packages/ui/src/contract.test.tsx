// @vitest-environment jsdom
// The contract tests of @eolent/ui (packages/ui/contract) run against this package, the default kit.
import { describe, expect, it } from "vitest";
import { definedVariables, describeUiContract } from "../contract/ui-contract.tsx";
import { join } from "node:path";
import { compileWithTailwind } from "../contract/tailwind.ts";
import * as ui from "./index.ts";

describeUiContract({
  name: "the default kit",
  ui,
  stylesheet: () => compileWithTailwind(join(import.meta.dirname, "styles.css")),
});

describe("the contract's stylesheet reader", () => {
  it("reads light from :root and dark from .dark, inside layers, and leaves out what a condition holds", () => {
    const { light, dark } = definedVariables(`
      /* --comment: 1; */
      @layer base { :root, :host { --background: white; --radius: 4px } }
      .dark { --background: black; }
      html.dark { --ring: blue; }
      @media (prefers-color-scheme: dark) { :root { --card: black; } }
      @supports (color: oklch(0 0 0)) { .dark { --muted: grey; } }
      .other { --border: red; }
    `);
    expect([...light].sort()).toEqual(["--background", "--radius"]);
    expect([...dark].sort()).toEqual(["--background", "--ring"]);
  });
});
