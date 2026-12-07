// The contract tests of `@eolent/ui` (plan docs/plans/design-system-seam.md, decision 1): the behaviour that every implementation of the package must have, written against the exports and not
// against the default kit's classes. An implementation runs them by calling `describeUiContract` from one of its test files with its own exports and its own compiled stylesheet; the default kit
// does that in `src/contract.test.tsx`. They need a DOM (jsdom: `// @vitest-environment jsdom` in the calling file), Vitest and Testing Library.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type * as DefaultKit from "../src/index.ts";
import type { DataGridLabels, GridColumn, GridSort } from "../src/index.ts";

/** What an implementation provides: every export of `@eolent/ui`, with the same types. */
export type UiImplementation = typeof DefaultKit;

/** The token variables of the contract (decision 1). Colour tokens are defined for light and for dark; `--radius` is the same in both, so it is defined once, for light. */
export const colourTokens = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--muted",
  "--muted-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--destructive",
  "--destructive-foreground",
  "--success",
  "--success-foreground",
  "--border",
  "--input",
  "--ring",
] as const;

export const tokenVariables = [...colourTokens, "--radius"] as const;

export interface ContractOptions {
  /** A name for the test titles, such as "the default kit". */
  readonly name: string;
  /** The implementation: `import * as ui from "<the package>"`. */
  readonly ui: UiImplementation;
  /** The implementation's `styles.css` as the browser gets it: compiled by the implementation's own styling tool, with nothing left out that an application would load. */
  readonly stylesheet: () => Promise<string>;
}

/** The custom properties a stylesheet defines, by theme: light is what `:root` (or `html`) defines, dark what a rule under the `.dark` class (the one `applyTheme` sets) defines. A value inside `@media`, `@supports` or `@container` does not count; one inside `@layer` does. */
export function definedVariables(css: string): {
  readonly light: ReadonlySet<string>;
  readonly dark: ReadonlySet<string>;
} {
  const light = new Set<string>();
  const dark = new Set<string>();
  const selectors: string[] = [];
  let text = "";
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      selectors.push(text.trim());
      text = "";
    } else if (char === "}" || char === ";") {
      const declaration = /^(--[a-zA-Z0-9-]+)\s*:/.exec(text.trim());
      const selector = selectors.at(-1) ?? "";
      // A value inside a condition (a media query, a supports or container query) does not always apply, so it does not count.
      const conditional = selectors.some((enclosing) => /^@(media|supports|container)\b/.test(enclosing));
      if (declaration?.[1] !== undefined && !conditional) {
        if (/\.dark\b/.test(selector)) {
          dark.add(declaration[1]);
        } else if (/(^|[\s,]):root\b|(^|[\s,])html\b/.test(selector)) {
          light.add(declaration[1]);
        }
      }
      if (char === "}") {
        selectors.pop();
      }
      text = "";
    } else {
      text += char;
    }
  }
  return { light, dark };
}

function stubNativeDialog(): void {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

function only(elements: readonly HTMLElement[], what: string): HTMLElement {
  const [first] = elements;
  if (first === undefined) {
    throw new Error(`no ${what}`);
  }
  return first;
}

function focused(): HTMLElement {
  if (!(document.activeElement instanceof HTMLElement)) {
    throw new Error("nothing has the focus");
  }
  return document.activeElement;
}

// The rows, columns and texts of the DataGrid tests.
interface Person {
  readonly id: string;
  readonly name: string;
  readonly status: string;
}

const rows: readonly Person[] = [
  { id: "1", name: "Ada", status: "active" },
  { id: "2", name: "Bob", status: "inactive" },
];

const labels: DataGridLabels = {
  filterBy: (header) => `Filter ${header}`,
  from: (header) => `${header} from`,
  to: (header) => `${header} to`,
  any: "Any",
  columns: "Columns",
  loading: "Loading",
};

const columns: readonly GridColumn<Person>[] = [
  {
    id: "name",
    header: "Name",
    cell: (p) => p.name,
    sortable: true,
    filter: { kind: "text" },
    hideable: false,
  },
  {
    id: "status",
    header: "Status",
    cell: (p) => p.status,
    sortable: true,
    filter: {
      kind: "select",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  },
  { id: "createdAt", header: "Created", cell: () => "x", filter: { kind: "range", type: "date" } },
  { id: "plain", header: "Plain", cell: () => "p" },
];

/** Declares the contract tests for one implementation of `@eolent/ui`. */
export function describeUiContract({ name, ui, stylesheet }: ContractOptions): void {
  describe(`@eolent/ui contract: ${name}`, () => {
    beforeAll(stubNativeDialog);
    afterEach(cleanup);

    describe("styles.css", () => {
      it("defines every token variable of the contract, in light and in dark", async () => {
        const { light, dark } = definedVariables(await stylesheet());
        expect(
          tokenVariables.filter((token) => !light.has(token)),
          "missing in light (:root)",
        ).toEqual([]);
        expect(
          colourTokens.filter((token) => !dark.has(token)),
          "missing in dark (under .dark)",
        ).toEqual([]);
      });
    });

    describe("theme", () => {
      it("resolves system from the browser preference", () => {
        expect(ui.resolveTheme("system", true)).toBe("dark");
        expect(ui.resolveTheme("system", false)).toBe("light");
        expect(ui.resolveTheme("light", true)).toBe("light");
        expect(ui.resolveTheme("dark", false)).toBe("dark");
      });

      it("puts the dark class on the element and returns the mode that applies", () => {
        const element = document.createElement("html");
        expect(ui.applyTheme(element, "dark", false)).toBe("dark");
        expect(element.classList.contains("dark")).toBe(true);
        expect(ui.applyTheme(element, "system", false)).toBe("light");
        expect(element.classList.contains("dark")).toBe(false);
        expect(ui.applyTheme(element, "system", true)).toBe("dark");
        expect(element.classList.contains("dark")).toBe(true);
      });
    });

    describe("class names", () => {
      it("cn joins the names it is given and leaves out what is not a name", () => {
        const joined = ui.cn("contract-a", false, undefined, null, "contract-b");
        expect(joined.split(/\s+/)).toEqual(["contract-a", "contract-b"]);
      });

      it("the variant helpers give a class string for every variant", () => {
        for (const variant of ["default", "secondary", "destructive", "outline", "ghost"] as const) {
          for (const size of ["default", "sm", "lg"] as const) {
            expect(typeof ui.buttonVariants({ variant, size })).toBe("string");
          }
        }
        for (const variant of ["default", "secondary", "destructive", "success", "outline"] as const) {
          expect(typeof ui.badgeVariants({ variant })).toBe("string");
        }
        for (const variant of ["default", "destructive"] as const) {
          expect(typeof ui.alertVariants({ variant })).toBe("string");
        }
      });

      it("every part puts a className it is given on its element, for an application's own code", () => {
        render(
          <>
            <ui.Button className="contract-button">b</ui.Button>
            <ui.Input aria-label="input" className="contract-input" />
            <ui.Textarea aria-label="textarea" className="contract-textarea" />
            <ui.Select aria-label="select" className="contract-select" />
            <ui.Badge className="contract-badge">badge</ui.Badge>
            <ui.Alert className="contract-alert">alert</ui.Alert>
            <ui.Card className="contract-card">
              <ui.CardTitle className="contract-title">title</ui.CardTitle>
            </ui.Card>
          </>,
        );
        expect(screen.getByRole("button").classList.contains("contract-button")).toBe(true);
        expect(screen.getByLabelText("input").classList.contains("contract-input")).toBe(true);
        expect(screen.getByLabelText("textarea").classList.contains("contract-textarea")).toBe(true);
        expect(screen.getByLabelText("select").classList.contains("contract-select")).toBe(true);
        expect(screen.getByText("badge").classList.contains("contract-badge")).toBe(true);
        expect(screen.getByRole("status").classList.contains("contract-alert")).toBe(true);
        expect(screen.getByRole("heading").classList.contains("contract-title")).toBe(true);
        expect(document.querySelector(".contract-card")).not.toBeNull();
      });
    });

    describe("Button", () => {
      it("is a button of type button unless the caller says submit, and a disabled one does not act", () => {
        const clicks: string[] = [];
        render(
          <form
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <ui.Button variant="destructive" onClick={() => clicks.push("delete")}>
              Delete
            </ui.Button>
            <ui.Button type="submit">Save</ui.Button>
            <ui.Button disabled onClick={() => clicks.push("off")}>
              Off
            </ui.Button>
          </form>,
        );
        const del = screen.getByRole("button", { name: "Delete" });
        expect(del.getAttribute("type")).toBe("button");
        expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("submit");
        fireEvent.click(del);
        fireEvent.click(screen.getByRole("button", { name: "Off" }));
        expect(clicks).toEqual(["delete"]);
        del.focus();
        expect(focused()).toBe(del);
      });
    });

    describe("form controls", () => {
      it("a label names its input, and the input takes the props of <input>", () => {
        render(
          <>
            <ui.Label htmlFor="contract-name">Name</ui.Label>
            <ui.Input id="contract-name" aria-invalid="true" defaultValue="Acme" />
          </>,
        );
        const input = screen.getByLabelText<HTMLInputElement>("Name");
        expect(input.tagName).toBe("INPUT");
        expect(input.getAttribute("aria-invalid")).toBe("true");
        expect(input.value).toBe("Acme");
      });

      it("a select and a textarea are the native elements and take their props", () => {
        render(
          <>
            <ui.Select aria-label="Kind" defaultValue="b">
              <option value="a">A</option>
              <option value="b">B</option>
            </ui.Select>
            <ui.Textarea aria-label="Note" defaultValue="x" />
          </>,
        );
        const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Kind" });
        expect(select.tagName).toBe("SELECT");
        expect(select.value).toBe("b");
        expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" }).value).toBe("x");
      });

      it("a form field labels its control, links its help and announces its error", () => {
        render(
          <ui.FormField
            htmlFor="name"
            label="Name"
            help="As on the invoice"
            error="A name is required"
            required
          >
            <ui.Input id="name" aria-invalid="true" required aria-describedby="name-help name-error" />
          </ui.FormField>,
        );
        // The required mark is drawn, not written: the control's name stays the label alone.
        const control = screen.getByRole("textbox", { name: "Name" });
        expect(screen.getByRole("alert").textContent).toBe("A name is required");
        expect(screen.getByRole("alert").id).toBe("name-error");
        expect(screen.getByText("As on the invoice").id).toBe("name-help");
        expect(control.getAttribute("aria-describedby")).toBe("name-help name-error");
      });
    });

    describe("content", () => {
      it("a card title is a level 3 heading unless the page asks for h1 or h2", () => {
        render(
          <>
            <ui.Card>
              <ui.CardHeader>
                <ui.CardTitle as="h1">Widgets</ui.CardTitle>
              </ui.CardHeader>
              <ui.CardContent>body</ui.CardContent>
            </ui.Card>
            <ui.Card>
              <ui.CardTitle as="h2">Widget 1</ui.CardTitle>
            </ui.Card>
            <ui.Card>
              <ui.CardTitle>Notes</ui.CardTitle>
            </ui.Card>
          </>,
        );
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Widgets");
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Widget 1");
        expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Notes");
        expect(screen.getByText("body")).toBeTruthy();
      });

      it("an alert is announced when destructive and a status otherwise; a role given by the caller wins", () => {
        render(
          <>
            <ui.Alert variant="destructive">
              <ui.AlertTitle>Failed</ui.AlertTitle>
              <ui.AlertDescription>bad</ui.AlertDescription>
            </ui.Alert>
            <ui.Alert>fine</ui.Alert>
            <ui.Alert role="note">aside</ui.Alert>
          </>,
        );
        expect(screen.getByRole("alert").textContent).toBe("Failedbad");
        expect(screen.getByRole("status").textContent).toBe("fine");
        expect(screen.getByRole("note").textContent).toBe("aside");
      });

      it("a badge shows its text in every variant", () => {
        render(
          <>
            {(["default", "secondary", "destructive", "success", "outline"] as const).map((variant) => (
              <ui.Badge key={variant} variant={variant}>
                {variant}
              </ui.Badge>
            ))}
          </>,
        );
        expect(screen.getByText("success")).toBeTruthy();
        expect(screen.getByText("outline")).toBeTruthy();
      });

      it("a skeleton is hidden from assistive technology", () => {
        render(<ui.Skeleton data-testid="skeleton" />);
        expect(screen.getByTestId("skeleton").getAttribute("aria-hidden")).toBe("true");
      });

      it("a spinner is a status whose only text is its label", () => {
        render(<ui.Spinner label="Loading" />);
        expect(screen.getByRole("status").textContent).toBe("Loading");
      });

      it("an empty state shows its sentence and its action", () => {
        render(<ui.EmptyState action={<ui.Button>Add</ui.Button>}>Nothing yet.</ui.EmptyState>);
        expect(screen.getByText("Nothing yet.")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
      });

      it("a table has the semantics of a table, and aria-selected marks the open row", () => {
        render(
          <ui.Table aria-label="Widgets">
            <ui.TableHeader>
              <ui.TableRow>
                <ui.TableHead>Name</ui.TableHead>
              </ui.TableRow>
            </ui.TableHeader>
            <ui.TableBody>
              <ui.TableRow aria-selected="true">
                <ui.TableCell>w1</ui.TableCell>
              </ui.TableRow>
              <ui.TableRow>
                <ui.TableCell>w2</ui.TableCell>
              </ui.TableRow>
            </ui.TableBody>
          </ui.Table>,
        );
        expect(screen.getByRole("table", { name: "Widgets" })).toBeTruthy();
        expect(screen.getByRole("columnheader").textContent).toBe("Name");
        expect(screen.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["w1", "w2"]);
        expect(screen.getByRole("row", { selected: true }).textContent).toBe("w1");
      });
    });

    describe("Tabs", () => {
      it("select by click and move the focus with the arrow keys, Home and End; only the selected tab names its panel", () => {
        const seen: string[] = [];
        function Host(): ReactNode {
          const [value, setValue] = useState("a");
          return (
            <ui.Tabs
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
            </ui.Tabs>
          );
        }
        render(
          <>
            <Host />
            <Host />
          </>,
        );
        const tab = (label: string): HTMLElement => only(screen.getAllByRole("tab", { name: label }), label);
        expect(only(screen.getAllByRole("tablist", { name: "Sections" }), "tablist")).toBeTruthy();
        const first = tab("First");
        expect(first.getAttribute("aria-selected")).toBe("true");
        const panelId = first.getAttribute("aria-controls");
        expect(panelId).not.toBeNull();
        expect(document.getElementById(panelId ?? "")?.getAttribute("role")).toBe("tabpanel");
        expect(tab("Second").getAttribute("aria-controls")).toBeNull();
        expect(tab("Second").getAttribute("tabindex")).toBe("-1");
        expect(first.getAttribute("tabindex")).toBe("0");
        fireEvent.keyDown(first, { key: "ArrowRight" });
        expect(focused()).toBe(tab("Second"));
        fireEvent.keyDown(focused(), { key: "End" });
        expect(focused()).toBe(tab("Third"));
        fireEvent.keyDown(focused(), { key: "ArrowRight" });
        expect(focused()).toBe(tab("First"));
        fireEvent.keyDown(focused(), { key: "ArrowLeft" });
        expect(focused()).toBe(tab("Third"));
        fireEvent.keyDown(focused(), { key: "Home" });
        expect(focused()).toBe(tab("First"));
        fireEvent.click(tab("Second"));
        expect(seen).toEqual(["b", "c", "a", "c", "a", "b"]);
        // Two lists on a page have ids of their own.
        const ids = screen.getAllByRole("tab").map((element) => element.id);
        expect(new Set(ids).size).toBe(ids.length);
      });
    });

    describe("Dialog", () => {
      it("opens the native dialog modally when open, names it by its title, renders the content only while open, and reports the user's close but not the caller's", () => {
        const closed: string[] = [];
        const view = render(
          <ui.Dialog open={false} onClose={() => closed.push("closed")} title="Erase company">
            <p>Type the name to confirm</p>
          </ui.Dialog>,
        );
        expect(screen.queryByText("Type the name to confirm")).toBeNull();
        view.rerender(
          <ui.Dialog open onClose={() => closed.push("closed")} title="Erase company">
            <p>Type the name to confirm</p>
          </ui.Dialog>,
        );
        const dialog = screen.getByRole<HTMLDialogElement>("dialog", { name: "Erase company" });
        expect(dialog.tagName).toBe("DIALOG");
        expect(dialog.hasAttribute("open")).toBe(true);
        expect(screen.getByText("Type the name to confirm")).toBeTruthy();
        // Escape (the browser closes the dialog itself): the user's close is reported.
        dialog.close();
        expect(closed).toEqual(["closed"]);
        view.rerender(<ui.Dialog open={false} onClose={() => closed.push("closed")} title="Erase company" />);
        expect(screen.queryByText("Type the name to confirm")).toBeNull();
        // Opened again and closed by the caller: that close is not reported.
        view.rerender(
          <ui.Dialog open onClose={() => closed.push("closed")} title="Erase company">
            <p>Type the name to confirm</p>
          </ui.Dialog>,
        );
        expect(screen.getByRole("dialog").hasAttribute("open")).toBe(true);
        view.rerender(<ui.Dialog open={false} onClose={() => closed.push("closed")} title="Erase company" />);
        expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(false);
        expect(closed).toEqual(["closed"]);
      });

      it("ignores Escape while it is not dismissible", () => {
        const view = render(
          <ui.Dialog open dismissible={false} onClose={() => undefined} title="Saving">
            x
          </ui.Dialog>,
        );
        const escape = new Event("cancel", { cancelable: true });
        screen.getByRole("dialog").dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(true);
        view.rerender(
          <ui.Dialog open onClose={() => undefined} title="Saving">
            x
          </ui.Dialog>,
        );
        const again = new Event("cancel", { cancelable: true });
        screen.getByRole("dialog").dispatchEvent(again);
        expect(again.defaultPrevented).toBe(false);
      });
    });

    describe("ConfirmDialog", () => {
      it("says what will happen and leaves the choice to the user", () => {
        const chosen: string[] = [];
        render(
          <ui.ConfirmDialog
            open
            title="Delete?"
            confirmLabel="Delete"
            cancelLabel="Cancel"
            destructive
            onConfirm={() => chosen.push("confirm")}
            onCancel={() => chosen.push("cancel")}
          >
            This cannot be undone.
          </ui.ConfirmDialog>,
        );
        expect(screen.getByRole("dialog", { name: "Delete?" })).toBeTruthy();
        expect(screen.getByText("This cannot be undone.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        expect(chosen).toEqual(["cancel", "confirm"]);
      });

      it("does not call onCancel when the caller closes it after a confirm", () => {
        const chosen: string[] = [];
        function Host(): ReactNode {
          const [open, setOpen] = useState(true);
          return (
            <ui.ConfirmDialog
              open={open}
              title="Delete?"
              confirmLabel="Delete"
              cancelLabel="Cancel"
              onConfirm={() => {
                chosen.push("confirm");
                setOpen(false);
              }}
              onCancel={() => {
                chosen.push("cancel");
                setOpen(false);
              }}
            >
              x
            </ui.ConfirmDialog>
          );
        }
        render(<Host />);
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(false);
        expect(chosen).toEqual(["confirm"]);
      });

      it("works neither button and ignores Escape while a request runs", () => {
        render(
          <ui.ConfirmDialog
            open
            pending
            title="t"
            confirmLabel="Go"
            cancelLabel="Stop"
            onConfirm={() => undefined}
            onCancel={() => undefined}
          >
            x
          </ui.ConfirmDialog>,
        );
        expect(screen.getByRole("button", { name: "Go" }).hasAttribute("disabled")).toBe(true);
        expect(screen.getByRole("button", { name: "Stop" }).hasAttribute("disabled")).toBe(true);
        const escape = new Event("cancel", { cancelable: true });
        screen.getByRole("dialog").dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(true);
      });
    });

    describe("LoadMore", () => {
      it("shows only while there is another page and shows the busy state while one loads", () => {
        const calls: string[] = [];
        const more = (): void => {
          calls.push("more");
        };
        const view = render(
          <ui.LoadMore hasMore={false} loading={false} onMore={more} label="More" loadingLabel="Loading" />,
        );
        expect(screen.queryByRole("button")).toBeNull();
        view.rerender(
          <ui.LoadMore hasMore loading={false} onMore={more} label="More" loadingLabel="Loading" />,
        );
        fireEvent.click(screen.getByRole("button", { name: "More" }));
        view.rerender(<ui.LoadMore hasMore loading onMore={more} label="More" loadingLabel="Loading" />);
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.getByRole("status").textContent).toBe("Loading");
        expect(calls).toEqual(["more"]);
      });
    });

    describe("layout parts", () => {
      it("Page shows its title as the page's one h1, its actions and its body, and what opens under it", () => {
        render(
          <ui.Page
            title="Invoices"
            actions={<ui.Button>New invoice</ui.Button>}
            detail={<ui.Section title="Invoice 7">record</ui.Section>}
          >
            <p>the list</p>
          </ui.Page>,
        );
        const h1 = screen.getAllByRole("heading", { level: 1 });
        expect(h1.map((heading) => heading.textContent)).toEqual(["Invoices"]);
        expect(screen.getByRole("button", { name: "New invoice" })).toBeTruthy();
        expect(screen.getByText("the list")).toBeTruthy();
        expect(screen.getByRole("heading", { level: 2, name: "Invoice 7" })).toBeTruthy();
      });

      it("Section is a region named by its heading, level 2 unless it says 3, with its actions", () => {
        render(
          <>
            <ui.Section title="Addresses" actions={<ui.Button>Add address</ui.Button>}>
              body
            </ui.Section>
            <ui.Section title="Lines" level={3}>
              lines
            </ui.Section>
          </>,
        );
        const region = screen.getByRole("region", { name: "Addresses" });
        expect(region.tagName).toBe("SECTION");
        expect(screen.getByRole("heading", { level: 2, name: "Addresses" })).toBeTruthy();
        expect(region.contains(screen.getByRole("button", { name: "Add address" }))).toBe(true);
        expect(region.textContent).toContain("body");
        expect(screen.getByRole("heading", { level: 3, name: "Lines" })).toBeTruthy();
        expect(screen.getByRole("region", { name: "Lines" }).textContent).toContain("lines");
      });

      it("Stack, Columns and Toolbar are a <div>, Inline a <span>, and they keep their children in order", () => {
        render(
          <>
            <ui.Stack data-testid="stack" gap="sm" direction={{ base: "vertical", sm: "horizontal" }}>
              <span>one</span>
              <span>two</span>
            </ui.Stack>
            <ui.Columns data-testid="columns" columns={{ sm: 2 }} gap="xl" rowGap="xs">
              <span>a</span>
              <span>b</span>
            </ui.Columns>
            <ui.Columns data-testid="aside" aside="lg">
              <span>main</span>
              <span>side</span>
            </ui.Columns>
            <ui.Toolbar data-testid="toolbar" aria-label="Filters">
              <ui.Input aria-label="Search" />
            </ui.Toolbar>
            <p>
              <ui.Inline data-testid="inline" gap="xs" wrap>
                <span>name</span>
                <ui.Badge>new</ui.Badge>
              </ui.Inline>
            </p>
          </>,
        );
        for (const id of ["stack", "columns", "aside", "toolbar"]) {
          expect(screen.getByTestId(id).tagName).toBe("DIV");
        }
        expect(screen.getByTestId("inline").tagName).toBe("SPAN");
        expect(screen.getByTestId("stack").textContent).toBe("onetwo");
        expect(screen.getByTestId("columns").textContent).toBe("ab");
        expect(screen.getByTestId("inline").textContent).toBe("namenew");
        expect(screen.getByTestId("toolbar").getAttribute("aria-label")).toBe("Filters");
        expect(screen.getByLabelText("Search")).toBeTruthy();
      });

      it("every layout and text part puts a className and the props of its element on its element", () => {
        render(
          <>
            <ui.Page title="t" className="contract-page" data-part="page">
              body
            </ui.Page>
            <ui.Section title="s" className="contract-section" data-part="section" />
            <ui.Stack className="contract-stack" data-part="stack" />
            <ui.Columns className="contract-columns" data-part="columns" />
            <ui.Toolbar className="contract-toolbar" data-part="toolbar" />
            <ui.Inline className="contract-inline" data-part="inline" />
            <ui.Text className="contract-text" data-part="text" />
            <ui.Heading level={4} className="contract-heading" data-part="heading" />
            <ui.Icon name="add" className="contract-icon" data-part="icon" />
          </>,
        );
        for (const part of [
          "page",
          "section",
          "stack",
          "columns",
          "toolbar",
          "inline",
          "text",
          "heading",
          "icon",
        ]) {
          const element = document.querySelector(`[data-part="${part}"]`);
          expect(element?.classList.contains(`contract-${part}`), part).toBe(true);
        }
      });
    });

    describe("text parts", () => {
      it("Text is a paragraph unless it says span or div, in every size, weight and tone", () => {
        render(
          <>
            <ui.Text>paragraph</ui.Text>
            <ui.Text as="span">inline</ui.Text>
            <ui.Text as="div">block</ui.Text>
            {(["sm", "base", "lg", "xl"] as const).map((size) =>
              (["normal", "medium", "semibold"] as const).map((weight) =>
                (["default", "muted", "destructive"] as const).map((tone) => (
                  <ui.Text
                    key={`${size}-${weight}-${tone}`}
                    size={size}
                    weight={weight}
                    tone={tone}
                    mono
                    truncate
                  >
                    {`${size}-${weight}-${tone}`}
                  </ui.Text>
                )),
              ),
            )}
          </>,
        );
        expect(screen.getByText("paragraph").tagName).toBe("P");
        expect(screen.getByText("inline").tagName).toBe("SPAN");
        expect(screen.getByText("block").tagName).toBe("DIV");
        expect(screen.getByText("xl-semibold-destructive").tagName).toBe("P");
      });

      it("Heading renders the level it is given, whatever its size", () => {
        render(
          <>
            {([1, 2, 3, 4, 5, 6] as const).map((level) => (
              <ui.Heading key={level} level={level} size="sm">
                {`level ${String(level)}`}
              </ui.Heading>
            ))}
            <ui.Heading level={3} size="xl" weight="semibold">
              big three
            </ui.Heading>
          </>,
        );
        for (const level of [1, 2, 3, 4, 5, 6]) {
          expect(screen.getByRole("heading", { level, name: `level ${String(level)}` }).tagName).toBe(
            `H${String(level)}`,
          );
        }
        expect(screen.getByRole("heading", { level: 3, name: "big three" })).toBeTruthy();
      });
    });

    describe("Icon", () => {
      it("draws every name of the contract, hidden from assistive technology unless it has a label", () => {
        expect(ui.iconNames.length).toBeGreaterThan(0);
        const { container } = render(
          <>
            {ui.iconNames.map((name) => (
              <ui.Icon key={name} name={name} />
            ))}
          </>,
        );
        const drawn = Array.from(container.children);
        expect(drawn).toHaveLength(ui.iconNames.length);
        for (const icon of drawn) {
          expect(icon.getAttribute("aria-hidden")).toBe("true");
          expect(icon.hasAttribute("aria-label")).toBe(false);
          expect(icon.getAttribute("focusable")).toBe("false");
        }
        expect(screen.queryAllByRole("img")).toHaveLength(0);
      });

      it("is an image named by its label when it has one, and names an icon-only button", () => {
        render(
          <>
            <ui.Icon name="warning" label="Warning" />
            <ui.Button aria-label="Close">
              <ui.Icon name="close" />
            </ui.Button>
          </>,
        );
        const image = screen.getByRole("img", { name: "Warning" });
        expect(image.hasAttribute("aria-hidden")).toBe(false);
        expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
      });
    });

    describe("DataGrid", () => {
      it("shows sort buttons only on sortable columns, with aria-sort", () => {
        render(
          <ui.DataGrid
            columns={columns}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            sort={[{ id: "name", desc: true }]}
          />,
        );
        expect(screen.getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe(
          "descending",
        );
        expect(screen.getByRole("columnheader", { name: "Status" }).getAttribute("aria-sort")).toBe("none");
        expect(screen.getByRole("columnheader", { name: "Plain" }).getAttribute("aria-sort")).toBeNull();
        expect(screen.queryByRole("button", { name: "Plain" })).toBeNull();
      });

      it("cycles ascending, descending, none and adds a column with Shift", () => {
        const onSortChange = vi.fn<(sort: readonly GridSort[]) => void>();
        const { rerender } = render(
          <ui.DataGrid
            columns={columns}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            sort={[]}
            onSortChange={onSortChange}
          />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(onSortChange).toHaveBeenLastCalledWith([{ id: "name", desc: false }]);
        rerender(
          <ui.DataGrid
            columns={columns}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            sort={[{ id: "name", desc: false }]}
            onSortChange={onSortChange}
          />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(onSortChange).toHaveBeenLastCalledWith([{ id: "name", desc: true }]);
        rerender(
          <ui.DataGrid
            columns={columns}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            sort={[{ id: "name", desc: true }]}
            onSortChange={onSortChange}
          />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(onSortChange).toHaveBeenLastCalledWith([]);
        fireEvent.click(screen.getByRole("button", { name: "Status" }), { shiftKey: true });
        expect(onSortChange).toHaveBeenLastCalledWith([
          { id: "name", desc: true },
          { id: "status", desc: false },
        ]);
      });

      it("reports select and range filters as the changed keys", () => {
        const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
        render(
          <ui.DataGrid
            columns={columns}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            onFiltersChange={onFiltersChange}
          />,
        );
        fireEvent.change(screen.getByLabelText("Filter Status"), { target: { value: "active" } });
        expect(onFiltersChange).toHaveBeenLastCalledWith({ status: "active" });
        fireEvent.change(screen.getByLabelText("Created from"), { target: { value: "2026-01-01" } });
        expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[gte]": "2026-01-01" });
        fireEvent.change(screen.getByLabelText("Created to"), { target: { value: "2026-02-01" } });
        expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[lte]": "2026-02-01" });
      });

      it("starts a column hidden when it says so, unless its filter is already set, and the columns menu shows it", () => {
        const hidden: readonly GridColumn<Person>[] = [
          { id: "name", header: "Name", cell: (p) => p.name, hideable: false },
          {
            id: "status",
            header: "Status",
            cell: () => "x",
            filter: { kind: "text" },
            initiallyHidden: true,
          },
        ];
        const view = render(
          <ui.DataGrid columns={hidden} rows={rows} getRowId={(p) => p.id} labels={labels} />,
        );
        expect(screen.queryByLabelText("Filter Status")).toBeNull();
        view.unmount();
        render(
          <ui.DataGrid
            columns={hidden}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            filters={{ status: "ac" }}
          />,
        );
        expect(screen.getByLabelText("Filter Status")).toBeTruthy();
      });

      it("offers date and time to the minute for a datetime range", () => {
        render(
          <ui.DataGrid
            columns={[
              { id: "at", header: "At", cell: () => "x", filter: { kind: "range", type: "datetime" } },
            ]}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
          />,
        );
        expect(screen.getByLabelText("At from").getAttribute("type")).toBe("datetime-local");
        expect(screen.getByLabelText("At to").getAttribute("type")).toBe("datetime-local");
      });

      it("reports a text filter after the delay, once, and follows an outside change", () => {
        vi.useFakeTimers();
        try {
          const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
          const { rerender } = render(
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              onFiltersChange={onFiltersChange}
            />,
          );
          const box = screen.getByLabelText("Filter Name");
          fireEvent.change(box, { target: { value: "a" } });
          fireEvent.change(box, { target: { value: "ad" } });
          expect(onFiltersChange).not.toHaveBeenCalled();
          act(() => {
            vi.advanceTimersByTime(300);
          });
          expect(onFiltersChange).toHaveBeenCalledTimes(1);
          expect(onFiltersChange).toHaveBeenCalledWith({ name: "ad" });
          rerender(
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              filters={{ name: "ad" }}
              onFiltersChange={onFiltersChange}
            />,
          );
          rerender(
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              filters={{}}
              onFiltersChange={onFiltersChange}
            />,
          );
          expect(screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter Name" }).value).toBe("");
        } finally {
          vi.useRealTimers();
        }
      });

      it("does not restart or repeat a text filter when the grid renders again", () => {
        vi.useFakeTimers();
        try {
          const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
          const grid = (loading: boolean) => (
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              loading={loading}
              onFiltersChange={onFiltersChange}
            />
          );
          const { rerender } = render(grid(false));
          fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
          act(() => {
            vi.advanceTimersByTime(200);
          });
          rerender(grid(true));
          act(() => {
            vi.advanceTimersByTime(100);
          });
          expect(onFiltersChange).toHaveBeenCalledTimes(1);
          expect(onFiltersChange).toHaveBeenCalledWith({ name: "ad" });
          rerender(grid(false));
          act(() => {
            vi.advanceTimersByTime(1000);
          });
          expect(onFiltersChange).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
        }
      });

      it("reports the same text again after the filter was cleared outside", () => {
        vi.useFakeTimers();
        try {
          const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
          const grid = (filters: Readonly<Record<string, string>>) => (
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              filters={filters}
              onFiltersChange={onFiltersChange}
            />
          );
          const { rerender } = render(grid({}));
          fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
          act(() => {
            vi.advanceTimersByTime(300);
          });
          rerender(grid({ name: "ad" }));
          rerender(grid({}));
          fireEvent.change(screen.getByLabelText("Filter Name"), { target: { value: "ad" } });
          act(() => {
            vi.advanceTimersByTime(300);
          });
          expect(onFiltersChange).toHaveBeenCalledTimes(2);
          expect(onFiltersChange).toHaveBeenLastCalledWith({ name: "ad" });
        } finally {
          vi.useRealTimers();
        }
      });

      it("reports clearing a text filter even when the caller does not feed the filters back", () => {
        vi.useFakeTimers();
        try {
          const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
          render(
            <ui.DataGrid
              columns={columns}
              rows={rows}
              getRowId={(p) => p.id}
              labels={labels}
              onFiltersChange={onFiltersChange}
            />,
          );
          const box = screen.getByLabelText("Filter Name");
          fireEvent.change(box, { target: { value: "ad" } });
          act(() => {
            vi.advanceTimersByTime(300);
          });
          fireEvent.change(box, { target: { value: "" } });
          act(() => {
            vi.advanceTimersByTime(300);
          });
          expect(onFiltersChange).toHaveBeenCalledTimes(2);
          expect(onFiltersChange).toHaveBeenLastCalledWith({ name: "" });
        } finally {
          vi.useRealTimers();
        }
      });

      it("hides a column from the columns menu, but not one that is not hideable", () => {
        render(<ui.DataGrid columns={columns} rows={rows} getRowId={(p) => p.id} labels={labels} />);
        // The menu is named by its label; each column that may be hidden has a checkbox named by its header.
        expect(screen.getByText("Columns")).toBeTruthy();
        expect(screen.queryByLabelText("Name")).toBeNull();
        fireEvent.click(screen.getByLabelText("Plain"));
        expect(screen.queryByRole("columnheader", { name: "Plain" })).toBeNull();
        expect(screen.queryByText("p")).toBeNull();
      });

      it("drops the filter and the sort of a column when it is hidden", () => {
        const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
        const onSortChange = vi.fn<(sort: readonly GridSort[]) => void>();
        const hideable: readonly GridColumn<Person>[] = [
          { id: "name", header: "Name", cell: (p) => p.name, hideable: false },
          { id: "status", header: "Status", cell: (p) => p.status, sortable: true, filter: { kind: "text" } },
          { id: "createdAt", header: "Created", cell: () => "x", filter: { kind: "range", type: "date" } },
        ];
        render(
          <ui.DataGrid
            columns={hideable}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            sort={[{ id: "status", desc: false }]}
            filters={{ status: "ac", "createdAt[gte]": "2026-01-01" }}
            onFiltersChange={onFiltersChange}
            onSortChange={onSortChange}
          />,
        );
        fireEvent.click(screen.getByLabelText("Status"));
        expect(onFiltersChange).toHaveBeenCalledWith({ status: "" });
        expect(onSortChange).toHaveBeenCalledWith([]);
        fireEvent.click(screen.getByLabelText("Created"));
        expect(onFiltersChange).toHaveBeenLastCalledWith({ "createdAt[gte]": "" });
      });

      it("marks the open row, shows the empty state and the loading state", () => {
        const { rerender } = render(
          <ui.DataGrid columns={columns} rows={rows} getRowId={(p) => p.id} labels={labels} selectedId="2" />,
        );
        expect(screen.getByText("Bob").closest("tr")?.getAttribute("aria-selected")).toBe("true");
        expect(screen.getByText("Ada").closest("tr")?.getAttribute("aria-selected")).toBe("false");
        rerender(
          <ui.DataGrid
            columns={columns}
            rows={[]}
            getRowId={(p) => p.id}
            labels={labels}
            empty={<p>Nothing here</p>}
          />,
        );
        expect(screen.getByText("Nothing here")).toBeTruthy();
        rerender(<ui.DataGrid columns={columns} rows={[]} getRowId={(p) => p.id} labels={labels} loading />);
        expect(screen.getByRole("status").textContent).toBe("Loading");
      });
    });
  });
}
