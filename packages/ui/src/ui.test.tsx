// @vitest-environment jsdom
// The default kit's own tests: what is specific to its Tailwind classes. The behaviour every implementation must have is in the contract tests (contract.test.tsx).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge, Button, cn } from "./index.ts";

afterEach(cleanup);

describe("cn", () => {
  it("joins names and lets a later Tailwind class win", () => {
    expect(cn("p-2", false, "text-sm", "p-4")).toBe("text-sm p-4");
  });
});

describe("the default kit's classes", () => {
  it("a button takes variants, and a className overrides the default of the same property", () => {
    render(
      <Button variant="destructive" className="px-8">
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.className).toContain("bg-destructive");
    expect(button.className).toContain("px-8");
    expect(button.className).not.toContain("px-4");
  });

  it("outline and ghost buttons set their own text colour, so they stay readable outside a themed wrapper", () => {
    render(
      <>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Outline" }).className).toContain("text-foreground");
    expect(screen.getByRole("button", { name: "Ghost" }).className).toContain("text-foreground");
  });

  it("a success badge uses the success token", () => {
    render(<Badge variant="success">ok</Badge>);
    expect(screen.getByText("ok").className).toContain("bg-success");
  });
});
