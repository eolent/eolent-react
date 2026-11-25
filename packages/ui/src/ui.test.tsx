// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardTitle,
  Dialog,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Label,
  LoadMore,
  Select,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tabs,
  Textarea,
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

function tab(name: string): HTMLElement {
  const found = screen.getAllByRole("tab", { name })[0];
  if (found === undefined) {
    throw new Error(`no tab ${name}`);
  }
  return found;
}

function active(): HTMLElement {
  if (!(document.activeElement instanceof HTMLElement)) {
    throw new Error("nothing has the focus");
  }
  return document.activeElement;
}

describe("form and navigation components", () => {
  it("a form field labels its control and announces its error", () => {
    render(
      <FormField htmlFor="name" label="Name" help="As on the invoice" error="A name is required">
        <Input id="name" aria-invalid="true" />
      </FormField>,
    );
    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("A name is required");
    expect(screen.getByText("As on the invoice").id).toBe("name-help");
  });

  it("a select and a textarea take the props of their element", () => {
    render(
      <>
        <Select aria-label="Kind" defaultValue="b">
          <option value="a">A</option>
          <option value="b">B</option>
        </Select>
        <Textarea aria-label="Note" defaultValue="x" />
      </>,
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Kind").value).toBe("b");
    expect(screen.getByLabelText<HTMLTextAreaElement>("Note").value).toBe("x");
  });

  it("tabs select by click and move the focus with the arrow keys, Home and End; only the selected tab names its panel", () => {
    const seen: string[] = [];
    function Host(): React.ReactNode {
      const [value, setValue] = useState("a");
      return (
        <Tabs
          label="Sections"
          value={value}
          tabs={[
            { id: "a", label: "First" },
            { id: "b", label: "Second" },
            { id: "c", label: "Third" },
          ]}
          onValueChange={(id) => {
            seen.push(id);
            setValue(id);
          }}
        >
          panel
        </Tabs>
      );
    }
    render(
      <>
        <Host />
        <Host />
      </>,
    );
    const first = tab("First");
    expect(first.getAttribute("aria-selected")).toBe("true");
    expect(first.getAttribute("aria-controls")).not.toBeNull();
    expect(tab("Second").getAttribute("aria-controls")).toBeNull();
    expect(tab("Second").getAttribute("tabindex")).toBe("-1");
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("Second"));
    fireEvent.keyDown(active(), { key: "End" });
    expect(document.activeElement).toBe(tab("Third"));
    fireEvent.keyDown(active(), { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("First"));
    fireEvent.click(tab("Second"));
    expect(seen).toEqual(["b", "c", "a", "b"]);
    // Two lists on a page have ids of their own.
    const ids = screen.getAllByRole("tab").map((tab) => tab.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the load-more control shows only while there is another page and shows the busy state", () => {
    const calls: string[] = [];
    const view = render(
      <LoadMore
        hasMore={false}
        loading={false}
        onMore={() => calls.push("more")}
        label="More"
        loadingLabel="Loading"
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    view.rerender(
      <LoadMore
        hasMore
        loading={false}
        onMore={() => calls.push("more")}
        label="More"
        loadingLabel="Loading"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    view.rerender(
      <LoadMore hasMore loading onMore={() => calls.push("more")} label="More" loadingLabel="Loading" />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(calls).toEqual(["more"]);
  });
});

describe("dialog", () => {
  it("opens the native dialog modally when open, closes it when not, and reports a close", () => {
    // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
    const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
    const closed: string[] = [];
    const view = render(
      <Dialog open={false} onClose={() => closed.push("closed")} title="Erase company">
        <p>Type the name to confirm</p>
      </Dialog>,
    );
    expect(screen.queryByText("Type the name to confirm")).toBeNull();
    view.rerender(
      <Dialog open onClose={() => closed.push("closed")} title="Erase company">
        <p>Type the name to confirm</p>
      </Dialog>,
    );
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(screen.getByText("Type the name to confirm")).toBeTruthy();
    view.rerender(<Dialog open={false} onClose={() => closed.push("closed")} title="Erase company" />);
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(false);
    expect(closed).toEqual(["closed"]);
  });
});

describe("EmptyState", () => {
  it("shows its sentence and its action", () => {
    render(<EmptyState action={<button type="button">Add</button>}>Nothing yet.</EmptyState>);
    expect(screen.getByText("Nothing yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });
});

describe("ConfirmDialog", () => {
  it("says what will happen and leaves the choice to the user", () => {
    const chosen: string[] = [];
    render(
      <ConfirmDialog
        open
        title="Delete?"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => chosen.push("confirm")}
        onCancel={() => chosen.push("cancel")}
      >
        This cannot be undone.
      </ConfirmDialog>,
    );
    expect(screen.getByText("This cannot be undone.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(chosen).toEqual(["cancel", "confirm"]);
  });

  it("works neither button while a request runs", () => {
    render(
      <ConfirmDialog
        open
        pending
        title="t"
        confirmLabel="Go"
        cancelLabel="Stop"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      >
        x
      </ConfirmDialog>,
    );
    expect(screen.getByRole("button", { name: "Go" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Stop" }).hasAttribute("disabled")).toBe(true);
  });
});
