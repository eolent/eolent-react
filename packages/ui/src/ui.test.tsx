// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardTitle,
  Input,
  Label,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableRow,
  applyTheme,
  cn,
  resolveTheme,
} from "./index.ts";

afterEach(cleanup);

describe("cn", () => {
  it("joins names and lets a later Tailwind class win", () => {
    expect(cn("p-2", false, "text-sm", "p-4")).toBe("text-sm p-4");
  });
});

describe("theme", () => {
  it("resolves system from the browser preference", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("toggles the dark class", () => {
    const element = document.createElement("html");
    expect(applyTheme(element, "dark", false)).toBe("dark");
    expect(element.classList.contains("dark")).toBe(true);
    expect(applyTheme(element, "system", false)).toBe("light");
    expect(element.classList.contains("dark")).toBe(false);
  });
});

describe("components", () => {
  it("button is a button by default and takes variants and a className override", () => {
    render(
      <Button variant="destructive" className="px-8">
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.getAttribute("type")).toBe("button");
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

  it("labels an input", () => {
    render(
      <>
        <Label htmlFor="n">Name</Label>
        <Input id="n" aria-invalid="true" />
      </>,
    );
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  });

  it("alert announces a destructive message and is a status otherwise", () => {
    render(
      <>
        <Alert variant="destructive">bad</Alert>
        <Alert>fine</Alert>
      </>,
    );
    expect(screen.getByRole("alert").textContent).toBe("bad");
    expect(screen.getByRole("status").textContent).toBe("fine");
  });

  it("spinner has an accessible label", () => {
    render(<Spinner label="Loading" />);
    expect(screen.getByRole("status").textContent).toBe("Loading");
  });

  it("card, badge and table render their content", () => {
    render(
      <Card>
        <CardTitle>Widgets</CardTitle>
        <CardContent>
          <Badge variant="success">ok</Badge>
          <Table>
            <TableBody>
              <TableRow>
                <TableCell>w1</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>,
    );
    expect(screen.getByText("Widgets")).toBeTruthy();
    expect(screen.getByText("ok").className).toContain("bg-success");
    expect(screen.getByRole("cell").textContent).toBe("w1");
  });
});
