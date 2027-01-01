// The contract tests of `@eolent/ui` (plan docs/plans/design-system-seam.md, decision 1): the behaviour that every implementation of the package must have, written against the exports and not
// against the default kit's classes. An implementation runs them by calling `describeUiContract` from one of its test files with its own exports and its own compiled stylesheet; the default kit
// does that in `src/contract.test.tsx`. They need a DOM (jsdom: `// @vitest-environment jsdom` in the calling file), Vitest and Testing Library.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type * as DefaultKit from "../index.ts";
import type { DataGridLabels, GridColumn, GridSort } from "../index.ts";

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
  {
    id: "team",
    header: "Team",
    cell: () => "x",
    filter: { kind: "select", options: [{ value: "red", label: "Red" }], anyLabel: "Every team" },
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
          for (const size of ["default", "sm", "xs", "lg"] as const) {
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
            <ui.Textarea aria-label="Token" mono defaultValue="eyJ" spellCheck={false} />
          </>,
        );
        const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Kind" });
        expect(select.tagName).toBe("SELECT");
        expect(select.value).toBe("b");
        expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" }).value).toBe("x");
        // A mono box is the same native textarea: only its look differs, and no prop of its own reaches the element.
        const token = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Token" });
        expect(token.tagName).toBe("TEXTAREA");
        expect(token.value).toBe("eyJ");
        expect(token.getAttribute("spellcheck")).toBe("false");
        expect(token.hasAttribute("mono")).toBe(false);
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

      it("a form field with a hidden label keeps its name, its help and its error", () => {
        render(
          <ui.FieldLabelsHidden>
            <ui.FormField htmlFor="cell" label="Quantity, line 3" error="Required">
              <ui.Input id="cell" aria-invalid="true" aria-describedby="cell-error" />
            </ui.FormField>
          </ui.FieldLabelsHidden>,
        );
        expect(screen.getByRole("textbox", { name: "Quantity, line 3" })).toBeDefined();
        expect(screen.getByRole("alert").id).toBe("cell-error");
      });

      it("a form field's label has an id, so a value that is not a control can be named by it", () => {
        render(
          <ui.FormField htmlFor="id" label="Id">
            <span id="id" role="note" aria-labelledby="id-label">
              4bf92f35
            </span>
          </ui.FormField>,
        );
        expect(screen.getByRole("note", { name: "Id" }).textContent).toBe("4bf92f35");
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

      it("a cell at the top, numeric or on one line is still a cell and leaks no prop", () => {
        render(
          <ui.Table>
            <ui.TableBody>
              <ui.TableRow>
                <ui.TableCell valign="top">field</ui.TableCell>
                <ui.TableCell numeric>121.00</ui.TableCell>
                <ui.TableCell nowrap>buttons</ui.TableCell>
              </ui.TableRow>
            </ui.TableBody>
          </ui.Table>,
        );
        const cells = screen.getAllByRole("cell");
        expect(cells.map((cell) => cell.textContent)).toEqual(["field", "121.00", "buttons"]);
        for (const cell of cells) {
          expect(cell.tagName).toBe("TD");
          for (const prop of ["valign", "numeric", "nowrap"]) {
            expect(cell.getAttribute(prop)).toBeNull();
          }
        }
      });

      it("the heading of a column of numbers is still a header cell and leaks no prop", () => {
        render(
          <ui.Table>
            <ui.TableHeader>
              <ui.TableRow>
                <ui.TableHead numeric>Amount</ui.TableHead>
              </ui.TableRow>
            </ui.TableHeader>
          </ui.Table>,
        );
        const heading = screen.getByRole("columnheader", { name: "Amount" });
        expect(heading.tagName).toBe("TH");
        expect(heading.getAttribute("numeric")).toBeNull();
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

    describe("CodeBlock", () => {
      const labels = { expand: "Expand", copy: "Copy", copied: "Copied", done: "Done" };
      const long = Array.from({ length: 30 }, (_, index) => `line ${String(index + 1)}`).join("\n");

      it("shows a read-only preview named by its label, and opens the whole text in a dialog named by its title", () => {
        render(
          <ui.CodeBlock
            id="cb"
            label="Compose file"
            title="Version 1"
            value={long}
            labels={labels}
            previewLines={10}
          />,
        );
        const preview = screen.getByLabelText<HTMLTextAreaElement>("Compose file");
        expect(preview.readOnly).toBe(true);
        expect(preview.value).toBe(long);
        expect(preview.rows).toBe(10);
        expect(screen.queryByRole("dialog")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Expand" }));
        const dialog = screen.getByRole("dialog", { name: "Version 1" });
        expect(within(dialog).getByLabelText<HTMLTextAreaElement>("Compose file").readOnly).toBe(true); // no onChange: read-only everywhere
        fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
        expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(false);
      });

      it("edits in the dialog through onChange, never in the preview, and keeps a short text to a few rows", () => {
        const seen: string[] = [];
        render(
          <ui.CodeBlock
            id="cb"
            label="Text"
            title="Edit"
            value={"a\nb"}
            labels={labels}
            onChange={(value) => seen.push(value)}
          />,
        );
        expect(screen.getByLabelText<HTMLTextAreaElement>("Text").rows).toBe(3);
        fireEvent.click(screen.getByRole("button", { name: "Expand" }));
        const box = within(screen.getByRole("dialog")).getByLabelText<HTMLTextAreaElement>("Text");
        expect(box.readOnly).toBe(false);
        fireEvent.change(box, { target: { value: "a\nb\nc" } });
        expect(seen).toEqual(["a\nb\nc"]);
      });

      it("copies the text, says so only while the text is the same, and leaves the button out without a clipboard", async () => {
        const written: string[] = [];
        const clipboard = {
          writeText: (text: string) => {
            written.push(text);
            return Promise.resolve();
          },
        };
        Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
        const view = render(<ui.CodeBlock id="cb" label="Text" title="T" value="one" labels={labels} />);
        fireEvent.click(screen.getByRole("button", { name: "Copy" }));
        expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
        expect(written).toEqual(["one"]);
        view.rerender(<ui.CodeBlock id="cb" label="Text" title="T" value="two" labels={labels} />);
        expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
        // A refused write leaves the label as it was.
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: () => Promise.reject(new Error("denied")) },
          configurable: true,
        });
        fireEvent.click(screen.getByRole("button", { name: "Copy" }));
        await act(async () => {
          await Promise.resolve();
        });
        expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
        Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
        view.rerender(<ui.CodeBlock id="cb" label="Text" title="T" value="three" labels={labels} />);
        expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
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

      it("Standalone is a <div> holding its children, narrow or not, and leaks none of its props", () => {
        render(
          <>
            <ui.Standalone data-testid="alone" padding="md">
              <ui.Button>Dark</ui.Button>
            </ui.Standalone>
            <ui.Standalone data-testid="narrow" narrow padding="none">
              <ui.Page title="Sign in">
                <ui.Button>Sign in with the provider</ui.Button>
              </ui.Page>
            </ui.Standalone>
          </>,
        );
        for (const id of ["alone", "narrow"]) {
          const element = screen.getByTestId(id);
          expect(element.tagName).toBe("DIV");
          expect(element.hasAttribute("narrow")).toBe(false);
          expect(element.hasAttribute("padding")).toBe(false);
        }
        expect(screen.getByTestId("alone").textContent).toBe("Dark");
        expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
        expect(
          screen
            .getByTestId("narrow")
            .contains(screen.getByRole("button", { name: "Sign in with the provider" })),
        ).toBe(true);
      });

      it("a separated Stack is the same <div> with its children in order", () => {
        render(
          <ui.Stack data-testid="remove" separated gap="md">
            <span>question</span>
            <ui.Button variant="destructive">Remove</ui.Button>
          </ui.Stack>,
        );
        const element = screen.getByTestId("remove");
        expect(element.tagName).toBe("DIV");
        expect(element.hasAttribute("separated")).toBe(false);
        expect(element.textContent).toBe("questionRemove");
      });

      it("a field in a Toolbar keeps its label, its control and its help text, in order and linked by id", () => {
        render(
          <ui.Toolbar data-testid="toolbar" aria-label="Filters">
            <ui.FormField htmlFor="pr-state" label="State">
              <ui.Select id="pr-state">
                <option>Open</option>
              </ui.Select>
            </ui.FormField>
            <ui.FormField htmlFor="pr-q" label="Search" help="Title or author">
              <ui.Input id="pr-q" aria-describedby="pr-q-help" />
            </ui.FormField>
            <ui.Button type="submit">Search</ui.Button>
          </ui.Toolbar>,
        );
        const search = screen.getByRole("textbox", { name: "Search" });
        expect(document.getElementById("pr-q-help")?.textContent).toBe("Title or author");
        expect(search.getAttribute("aria-describedby")).toBe("pr-q-help");
        expect(screen.getByRole("combobox", { name: "State" })).toBeTruthy();
        expect(screen.getByTestId("toolbar").textContent).toBe("StateOpenSearchTitle or authorSearch");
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
            <ui.Standalone className="contract-standalone" data-part="standalone" />
            <ui.Stack className="contract-stack" data-part="stack" />
            <ui.Columns className="contract-columns" data-part="columns" />
            <ui.Toolbar className="contract-toolbar" data-part="toolbar" />
            <ui.Inline className="contract-inline" data-part="inline" />
            <ui.Text className="contract-text" data-part="text" />
            <ui.Heading level={4} className="contract-heading" data-part="heading" />
            <ui.Code className="contract-code" data-part="code" />
            <ui.Icon name="add" className="contract-icon" data-part="icon" />
            <ui.DetailList className="contract-detail-list" data-part="detail-list">
              <ui.Detail label="l" className="contract-detail" data-part="detail" />
            </ui.DetailList>
            <ui.Aside className="contract-aside" data-part="aside" />
            <ui.Panel className="contract-panel" data-part="panel" />
            <ui.FieldAction className="contract-field-action" data-part="field-action" />
            <ui.RowActions className="contract-row-actions" data-part="row-actions" />
          </>,
        );
        for (const part of [
          "page",
          "section",
          "standalone",
          "stack",
          "columns",
          "toolbar",
          "inline",
          "text",
          "heading",
          "code",
          "icon",
          "detail-list",
          "detail",
          "aside",
          "panel",
          "field-action",
          "row-actions",
        ]) {
          const element = document.querySelector(`[data-part="${part}"]`);
          expect(element?.classList.contains(`contract-${part}`), part).toBe(true);
        }
      });

      it("DetailList is a description list whose Details are a term (the label) and its definition (the value), in columns or not", () => {
        render(
          <>
            <ui.DetailList data-testid="details" columns={{ sm: 2 }} gap="md" rowGap="xs">
              <ui.Detail label="Trace id">
                <ui.Code>4bf92f3577b34da6</ui.Code>
              </ui.Detail>
              <ui.Detail label="Outcome">succeeded</ui.Detail>
              <ui.Detail label="Note" wide data-testid="wide">
                long
              </ui.Detail>
            </ui.DetailList>
            <ui.DetailList data-testid="plain">
              <ui.Detail label="Kind">create</ui.Detail>
            </ui.DetailList>
          </>,
        );
        const list = screen.getByTestId("details");
        expect(list.tagName).toBe("DL");
        expect(screen.getByTestId("plain").tagName).toBe("DL");
        // How the columns look is the implementation's own (the default kit's classes are checked in its ui.test.tsx); the contract only asks that the prop is not left on the element.
        expect(list.getAttribute("columns")).toBeNull();
        expect(screen.getByTestId("wide").getAttribute("wide")).toBeNull();
        const terms = screen.getAllByRole("term");
        const values = screen.getAllByRole("definition");
        expect(terms.map((term) => term.textContent)).toEqual(["Trace id", "Outcome", "Note", "Kind"]);
        expect(values.map((value) => value.textContent)).toEqual([
          "4bf92f3577b34da6",
          "succeeded",
          "long",
          "create",
        ]);
        expect(terms.every((term) => term.tagName === "DT")).toBe(true);
        expect(values.every((value) => value.tagName === "DD")).toBe(true);
        expect(screen.getByText("4bf92f3577b34da6").tagName).toBe("CODE");
      });

      it("a Detail keeps its term and definition in every look, and a DetailList's note comes after the fields", () => {
        render(
          <ui.DetailList
            data-testid="summary"
            gap="xs"
            size="base"
            note={<ui.Badge variant="secondary">Reverse charge</ui.Badge>}
          >
            <ui.Detail look="plain" label="Issue date">
              2 Mar 2026
            </ui.Detail>
            <ui.Detail look="row" label="Lines">
              100.00
            </ui.Detail>
            <ui.Detail look="total" label="Total">
              121.00
            </ui.Detail>
          </ui.DetailList>,
        );
        const list = screen.getByTestId("summary");
        expect(list.getAttribute("size")).toBeNull();
        expect(list.getAttribute("note")).toBeNull();
        expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
          "Issue date",
          "Lines",
          "Total",
        ]);
        expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual([
          "2 Mar 2026",
          "100.00",
          "121.00",
        ]);
        // A <dl> holds only its terms and definitions: the note follows it.
        expect(list.textContent).not.toContain("Reverse charge");
        expect(list.nextElementSibling?.textContent).toBe("Reverse charge");
        for (const child of Array.from(list.children)) {
          expect(child.tagName === "DIV" && child.querySelector(":scope > dt") !== null).toBe(true);
        }
        for (const term of screen.getAllByRole("term")) {
          expect(term.closest("[look]")).toBeNull();
        }
      });

      it("a Section's footer comes after its body inside the region; Columns, Aside, Panel and FieldAction keep their content and leak no prop", () => {
        render(
          <ui.Section title="Invoice" gap="xl" footer={<ui.Button>Confirm</ui.Button>}>
            <ui.Columns aside="lg" gap="xl" align="start" data-testid="columns">
              <span>lines</span>
              <ui.Aside sticky="lg" data-testid="aside">
                <ui.Panel aria-label="Totals">
                  <ui.Heading level={3}>Totals</ui.Heading>
                </ui.Panel>
              </ui.Aside>
            </ui.Columns>
            <ui.FieldAction inRowFrom="lg" data-testid="action">
              <ui.Button type="submit">Add line</ui.Button>
            </ui.FieldAction>
          </ui.Section>,
        );
        const region = screen.getByRole("region", { name: "Invoice" });
        const confirm = screen.getByRole("button", { name: "Confirm" });
        expect(region.contains(confirm)).toBe(true);
        expect(region.getAttribute("footer")).toBeNull();
        // The footer follows the body: the last button of the region in document order.
        const buttons = Array.from(region.querySelectorAll("button"));
        expect(buttons.at(-1)).toBe(confirm);
        expect(screen.getByTestId("columns").getAttribute("align")).toBeNull();
        const aside = screen.getByRole("complementary");
        expect(aside).toBe(screen.getByTestId("aside"));
        expect(aside.getAttribute("sticky")).toBeNull();
        const panel = screen.getByRole("region", { name: "Totals" });
        expect(panel.tagName).toBe("SECTION");
        expect(aside.contains(panel)).toBe(true);
        expect(screen.getByTestId("action").tagName).toBe("DIV");
        expect(screen.getByTestId("action").getAttribute("inRowFrom")).toBeNull();
        expect(screen.getByRole("button", { name: "Add line" }).getAttribute("type")).toBe("submit");
      });

      it("RowActions is a span that keeps its buttons in order", () => {
        render(
          <ui.RowActions data-testid="row-actions">
            <ui.Button size="sm">Edit</ui.Button>
            <ui.Button size="sm">Remove</ui.Button>
          </ui.RowActions>,
        );
        const actions = screen.getByTestId("row-actions");
        expect(actions.tagName).toBe("SPAN");
        expect(Array.from(actions.querySelectorAll("button")).map((button) => button.textContent)).toEqual([
          "Edit",
          "Remove",
        ]);
      });

      it("a Page with a gap keeps its title and body and leaks no prop", () => {
        render(
          <ui.Page title="Settings" gap="xl" data-testid="page">
            <span>body</span>
          </ui.Page>,
        );
        expect(screen.getByTestId("page").getAttribute("gap")).toBeNull();
        expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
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

      it("Code is a code element, plain or boxed, in every size", () => {
        render(
          <>
            <ui.Code>plain</ui.Code>
            {(["sm", "base", "lg", "xl"] as const).map((size) => (
              <ui.Code key={size} size={size} boxed>
                {`id-${size}`}
              </ui.Code>
            ))}
          </>,
        );
        expect(screen.getByText("plain").tagName).toBe("CODE");
        expect(screen.getByText("id-base").tagName).toBe("CODE");
        expect(screen.getByText("id-base").getAttribute("boxed")).toBeNull();
        expect(screen.getByText("id-base").getAttribute("size")).toBeNull();
      });

      it("Text and Heading in capitals keep their text and element, and the prop does not reach the DOM", () => {
        render(
          <>
            <ui.Text as="span" size="sm" tone="muted" caps>
              user
            </ui.Text>
            <ui.Heading level={3} caps>
              Changes
            </ui.Heading>
          </>,
        );
        const label = screen.getByText("user");
        expect(label.tagName).toBe("SPAN");
        expect(label.getAttribute("caps")).toBeNull();
        expect(screen.getByRole("heading", { level: 3, name: "Changes" }).getAttribute("caps")).toBeNull();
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

    describe("the frame of an application", () => {
      it("has a skip link, a banner with the title, a subtitle and actions, a navigation of groups and links, and the main area", () => {
        const toggled = vi.fn();
        render(
          <ui.AppFrame>
            <ui.SkipLink href="#main">Skip to content</ui.SkipLink>
            <ui.AppHeader
              menuButton={
                <ui.AppNavToggle aria-expanded={false} aria-controls="menu" onClick={toggled}>
                  Menu
                </ui.AppNavToggle>
              }
              title="Example ERP"
              subtitle="Example Tenant"
              actions={<ui.Button>Go to</ui.Button>}
            />
            <ui.AppBody>
              <ui.AppNav id="menu" aria-label="Main menu" open={false}>
                <ui.AppNavNote>Signed in as Ada</ui.AppNavNote>
                <ui.AppNavGroup>
                  <ui.AppNavLink href="/widgets" current>
                    Widgets
                  </ui.AppNavLink>
                </ui.AppNavGroup>
                <ui.AppNavGroup label="Administration">
                  <ui.AppNavLink href="/users">Users</ui.AppNavLink>
                </ui.AppNavGroup>
              </ui.AppNav>
              <ui.AppMain id="main" tabIndex={-1}>
                page
              </ui.AppMain>
            </ui.AppBody>
          </ui.AppFrame>,
        );
        expect(screen.getByRole("link", { name: "Skip to content" }).getAttribute("href")).toBe("#main");
        const banner = screen.getByRole("banner");
        expect(banner.textContent).toContain("Example ERP");
        expect(screen.getByTitle("Example Tenant").textContent).toBe("Example Tenant");
        expect(banner.contains(screen.getByRole("button", { name: "Go to" }))).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        expect(toggled).toHaveBeenCalledTimes(1);
        const nav = screen.getByRole("navigation", { name: "Main menu" });
        expect(nav.id).toBe("menu");
        expect(nav.textContent).toContain("Signed in as Ada");
        const group = screen.getByRole("group", { name: "Administration" });
        expect(group.contains(screen.getByRole("link", { name: "Users" }))).toBe(true);
        expect(screen.getAllByRole("group")).toHaveLength(1);
        expect(screen.getByRole("link", { name: "Widgets" }).getAttribute("aria-current")).toBe("page");
        expect(screen.getByRole("link", { name: "Users" }).hasAttribute("aria-current")).toBe(false);
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        expect(screen.getByRole("main").textContent).toBe("page");
      });

      it("covers the page with a backdrop while the menu is an open drawer, and a click on it closes", () => {
        const closed = vi.fn();
        const { rerender, container } = render(
          <ui.AppNav aria-label="Main menu" open={false} onClose={closed} />,
        );
        expect(container.children).toHaveLength(1);
        rerender(<ui.AppNav aria-label="Main menu" open onClose={closed} />);
        const backdrop = Array.from(container.children).find((child) => child.tagName !== "NAV");
        expect(backdrop?.getAttribute("aria-hidden")).toBe("true");
        if (backdrop !== undefined) {
          fireEvent.click(backdrop);
        }
        expect(closed).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("navigation", { name: "Main menu" })).toBeTruthy();
      });

      it("shows a shortcut as kbd, and the person's button is named by its label alone", () => {
        render(
          <>
            <ui.Button aria-keyshortcuts="Control+K">
              Go to <ui.Kbd>Ctrl K</ui.Kbd>
            </ui.Button>
            <ui.UserButton
              initials="AL"
              name="Ada Lovelace"
              aria-label="Menu of Ada Lovelace"
              aria-expanded={false}
            />
          </>,
        );
        expect(screen.getByText("Ctrl K").tagName).toBe("KBD");
        const person = screen.getByRole("button", { name: "Menu of Ada Lovelace" });
        expect(person.textContent).toBe("ALAda Lovelace");
        for (const child of Array.from(person.children)) {
          expect(child.getAttribute("aria-hidden")).toBe("true");
        }
        cleanup();
        render(<ui.UserButton initials="GH" name="Grace Hopper" />);
        expect(screen.getByRole("button", { name: "Grace Hopper" })).toBeTruthy();
      });

      it("a popover panel holds ordinary controls, with a section set apart", () => {
        render(
          <ui.Popover data-testid="anchor">
            <ui.Button>Open</ui.Button>
            <ui.PopoverPanel role="group" aria-label="Account">
              <ui.Text>Ada</ui.Text>
              <ui.PopoverSection>
                <ui.Button>Dark</ui.Button>
              </ui.PopoverSection>
            </ui.PopoverPanel>
          </ui.Popover>,
        );
        expect(screen.getByTestId("anchor").tagName).toBe("DIV");
        const panel = screen.getByRole("group", { name: "Account" });
        expect(panel.tagName).toBe("DIV");
        expect(panel.contains(screen.getByRole("button", { name: "Dark" }))).toBe(true);
      });

      it("a listbox has options with their selection, detail and meta, in the flow or floating", () => {
        render(
          <>
            <ui.Listbox aria-label="Pages">
              <ui.ListboxOption id="o1" active selected detail="#7" meta="Sales">
                Invoices
              </ui.ListboxOption>
              <ui.ListboxOption id="o2">Sellers</ui.ListboxOption>
            </ui.Listbox>
            <ui.Popover>
              <ui.Listbox aria-label="Companies" floating>
                <ui.ListboxOption active>Example Ltd</ui.ListboxOption>
                <ui.ListboxOption selected>Sample Inc</ui.ListboxOption>
              </ui.Listbox>
            </ui.Popover>
          </>,
        );
        const pages = screen.getByRole("listbox", { name: "Pages" });
        expect(pages.tagName).toBe("UL");
        const options = screen.getAllByRole("option");
        expect(options.map((option) => option.getAttribute("aria-selected"))).toEqual([
          "true",
          "false",
          "false",
          "true",
        ]);
        expect(options[0]?.textContent).toContain("Invoices");
        expect(options[0]?.textContent).toContain("#7");
        expect(options[0]?.textContent).toContain("Sales");
        expect(options[0]?.id).toBe("o1");
        const companies = screen.getByRole("listbox", { name: "Companies" });
        expect(companies.textContent).toBe("Example LtdSample Inc");
      });

      it("CornerActions is a <div> holding its controls in order", () => {
        render(
          <ui.CornerActions data-testid="corner" aria-label="Preferences">
            <ui.Button size="sm">Česky</ui.Button>
            <ui.Button size="sm">Dark</ui.Button>
          </ui.CornerActions>,
        );
        const corner = screen.getByTestId("corner");
        expect(corner.tagName).toBe("DIV");
        expect(corner.getAttribute("aria-label")).toBe("Preferences");
        expect(corner.textContent).toBe("ČeskyDark");
      });

      it("a toast shows its message and its buttons in its region", () => {
        render(
          <ui.ToastRegion aria-live="polite" data-testid="region">
            <ui.Toast>
              <span>Saved</span>
              <ui.Button size="xs">Close</ui.Button>
            </ui.Toast>
            <ui.Toast tone="info">
              <span>Removed</span>
            </ui.Toast>
            <ui.Toast tone="error" role="alert">
              <span>Refused</span>
            </ui.Toast>
          </ui.ToastRegion>,
        );
        const region = screen.getByTestId("region");
        expect(region.getAttribute("aria-live")).toBe("polite");
        expect(region.textContent).toBe("SavedCloseRemovedRefused");
        // A failure toast keeps the role its caller gives it, so it is announced at once.
        expect(screen.getByRole("alert").textContent).toBe("Refused");
        expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
      });
    });

    describe("form and alert parts", () => {
      it("a checkbox is a native checkbox; a numeric input is still a text box; a wide field keeps its label", () => {
        const changed = vi.fn();
        render(
          <>
            <ui.Label htmlFor="active">Active</ui.Label>
            <ui.Checkbox id="active" checked={false} onChange={changed} />
            <ui.FormField htmlFor="price" label="Price" wide>
              <ui.Input id="price" numeric inputMode="decimal" />
            </ui.FormField>
          </>,
        );
        const box = screen.getByRole("checkbox", { name: "Active" });
        expect(box.getAttribute("type")).toBe("checkbox");
        fireEvent.click(box);
        expect(changed).toHaveBeenCalledTimes(1);
        const price = screen.getByRole("textbox", { name: "Price" });
        expect(price.getAttribute("inputmode")).toBe("decimal");
      });

      it("a choice is a native checkbox named by its label alone, and a fieldset is a group named by its legend", () => {
        const changed = vi.fn();
        render(
          <ui.Fieldset legend="Parties">
            <ui.Choice label="Parties.Read" checked={false} onChange={changed} />
            <ui.Choice label="Parties.Write" level={1} detail="Change companies" defaultChecked disabled />
          </ui.Fieldset>,
        );
        const group = screen.getByRole("group", { name: "Parties" });
        expect(group.tagName).toBe("FIELDSET");
        const read = screen.getByRole("checkbox", { name: "Parties.Read" });
        expect(read.getAttribute("type")).toBe("checkbox");
        fireEvent.click(screen.getByText("Parties.Read"));
        expect(changed).toHaveBeenCalledTimes(1);
        const write = screen.getByRole("checkbox", { name: "Parties.Write" });
        expect((write as HTMLInputElement).checked).toBe(true);
        expect((write as HTMLInputElement).disabled).toBe(true);
        expect(group.textContent).toContain("Change companies");
        expect(write.getAttribute("level")).toBeNull();
      });

      it("a control with a maxWidth is still the same control, and a stack may be a list", () => {
        render(
          <>
            <ui.Input aria-label="Search" maxWidth="lg" />
            <ui.Select aria-label="Status" maxWidth="sm">
              <option value="">Any</option>
            </ui.Select>
            <ui.Stack as="ul" gap="sm" aria-label="Roles">
              <li>Clerk</li>
              <li>Manager</li>
            </ui.Stack>
          </>,
        );
        expect(screen.getByRole("textbox", { name: "Search" }).getAttribute("maxwidth")).toBeNull();
        expect(screen.getByRole("combobox", { name: "Status" }).getAttribute("maxwidth")).toBeNull();
        const list = screen.getByRole("list", { name: "Roles" });
        expect(list.tagName).toBe("UL");
        expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Clerk", "Manager"]);
      });

      it("an action row describes its control with its sentence, and a tree item is a list item at its level", () => {
        render(
          <>
            <ui.ActionRow help="Hides the company from new documents.">
              <ui.Button>Deactivate</ui.Button>
            </ui.ActionRow>
            <ui.Stack as="ul" gap="xs" aria-label="Reporting">
              <ui.TreeItem>Ada</ui.TreeItem>
              <ui.TreeItem level={1}>Ben</ui.TreeItem>
            </ui.Stack>
            <ui.Table aria-label="Names">
              <ui.TableBody>
                <ui.TableRow>
                  <ui.TableCell>Owner</ui.TableCell>
                  <ui.TableCell actions>
                    <ui.Button>Rename</ui.Button>
                    <ui.Button>Deactivate</ui.Button>
                  </ui.TableCell>
                </ui.TableRow>
              </ui.TableBody>
            </ui.Table>
          </>,
        );
        const button = screen.getByRole("button", {
          name: "Deactivate",
          description: "Hides the company from new documents.",
        });
        expect(button.tagName).toBe("BUTTON");
        const tree = screen.getByRole("list", { name: "Reporting" });
        expect(
          within(tree)
            .getAllByRole("listitem")
            .map((item) => item.textContent),
        ).toEqual(["Ada", "Ben"]);
        const cell = screen.getByRole("cell", { name: /Rename/ });
        expect(cell.getAttribute("actions")).toBeNull();
        expect(
          within(cell)
            .getAllByRole("button")
            .map((b) => b.textContent),
        ).toEqual(["Rename", "Deactivate"]);
      });

      it("a dialog's footer holds its buttons, and a link that looks like a button is still a link", () => {
        render(
          <>
            <ui.DialogFooter data-testid="footer">
              <ui.Button>Cancel</ui.Button>
              <ui.Button type="submit">Create</ui.Button>
            </ui.DialogFooter>
            <ui.Link href="/companies/1" variant="ghost" size="sm">
              Example Ltd
            </ui.Link>
            <ui.Link href="/help">Help</ui.Link>
            <ui.Link href="/print" inline>
              Open the print page
            </ui.Link>
            <ui.Text as="span" italic tone="muted">
              Draft
            </ui.Text>
          </>,
        );
        const inline = screen.getByRole("link", { name: "Open the print page" });
        expect(inline.getAttribute("href")).toBe("/print");
        expect(inline.getAttribute("inline")).toBeNull();
        expect(screen.getByText("Draft").tagName).toBe("SPAN");
        expect(screen.getByText("Draft").getAttribute("italic")).toBeNull();
        expect(screen.getByTestId("footer").textContent).toBe("CancelCreate");
        expect(screen.getByRole("link", { name: "Example Ltd" }).getAttribute("href")).toBe("/companies/1");
        expect(screen.getByRole("link", { name: "Help" }).tagName).toBe("A");
      });

      it("an alert's description holds an action after its text, and its actions come under it", () => {
        render(
          <ui.Alert variant="destructive">
            <ui.AlertTitle>Refused</ui.AlertTitle>
            <ui.AlertDescription action={<ui.Button size="xs">Copy</ui.Button>} actionGap="md">
              Reference 42
            </ui.AlertDescription>
            <ui.AlertActions>
              <ui.Button>Try again</ui.Button>
            </ui.AlertActions>
          </ui.Alert>,
        );
        const alert = screen.getByRole("alert");
        expect(alert.textContent).toBe("RefusedReference 42CopyTry again");
        expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
        cleanup();
        // A slot given what a condition leaves (false, an empty string) shows nothing, not an empty spaced frame: no element in the part is left without content.
        const empty = (element: Element | null | undefined): Element[] =>
          Array.from(element?.querySelectorAll("*") ?? []).filter((inner) => inner.textContent === "");
        const { container } = render(<ui.AlertDescription action={false}>Reference 42</ui.AlertDescription>);
        expect(container.textContent).toBe("Reference 42");
        expect(empty(container.firstElementChild)).toEqual([]);
        cleanup();
        render(
          <ui.Listbox aria-label="Pages">
            <ui.ListboxOption detail="" meta={false}>
              Invoices
            </ui.ListboxOption>
          </ui.Listbox>,
        );
        expect(screen.getByRole("option").textContent.trim()).toBe("Invoices");
        expect(empty(screen.getByRole("option"))).toEqual([]);
      });

      it("every frame, form and alert part puts a className and the props of its element on its element", () => {
        render(
          <>
            <ui.SkipLink href="#m" className="contract-skip" data-part="skip" />
            <ui.AppFrame className="contract-frame" data-part="frame" />
            <ui.AppHeader title="t" className="contract-header" data-part="header" />
            <ui.AppNavToggle className="contract-toggle" data-part="toggle" />
            <ui.AppBody className="contract-body" data-part="body" />
            <ui.AppNav open={false} className="contract-nav" data-part="nav" />
            <ui.AppNavNote className="contract-note" data-part="note" />
            <ui.AppNavGroup className="contract-group" data-part="group" />
            <ul>
              <ui.AppNavLink href="/" className="contract-link" data-part="link" />
            </ul>
            <ui.AppMain className="contract-main" data-part="main" />
            <ui.Kbd className="contract-kbd" data-part="kbd" />
            <ui.UserButton initials="A" name="A" className="contract-user" data-part="user" />
            <ui.Popover className="contract-popover" data-part="popover" />
            <ui.PopoverPanel className="contract-panel" data-part="panel" />
            <ui.PopoverSection className="contract-section" data-part="section" />
            <ui.Listbox className="contract-listbox" data-part="listbox">
              <ui.ListboxOption className="contract-option" data-part="option" />
            </ui.Listbox>
            <ui.ToastRegion className="contract-region" data-part="region" />
            <ui.CornerActions className="contract-corner" data-part="corner" />
            <ui.Toast className="contract-toast" data-part="toast" />
            <ui.Checkbox aria-label="c" className="contract-checkbox" data-part="checkbox" />
            <ui.Choice label="c" className="contract-choice" data-part="choice" />
            <ui.Fieldset legend="f" className="contract-fieldset" data-part="fieldset" />
            <ui.DialogFooter className="contract-footer" data-part="footer" />
            <ui.Link href="/" className="contract-a" data-part="a" />
            <ui.AlertDescription className="contract-description" data-part="description" />
            <ui.AlertActions className="contract-actions" data-part="actions" />
            <ui.ActionRow help="h" className="contract-actionrow" data-part="actionrow">
              <ui.Button>b</ui.Button>
            </ui.ActionRow>
            <ul>
              <ui.TreeItem level={2} className="contract-treeitem" data-part="treeitem" />
            </ul>
          </>,
        );
        for (const part of [
          "skip",
          "frame",
          "header",
          "toggle",
          "body",
          "nav",
          "note",
          "group",
          "link",
          "main",
          "kbd",
          "user",
          "popover",
          "panel",
          "section",
          "listbox",
          "option",
          "region",
          "corner",
          "toast",
          "checkbox",
          "choice",
          "fieldset",
          "footer",
          "a",
          "description",
          "actions",
          "actionrow",
          "treeitem",
        ]) {
          const element = document.querySelector(`[data-part="${part}"]`);
          expect(element?.classList.contains(`contract-${part}`), part).toBe(true);
        }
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

      it("words the empty option of a select filter with the grid's text, or with the column's own anyLabel", () => {
        render(<ui.DataGrid columns={columns} rows={rows} getRowId={(p) => p.id} labels={labels} />);
        const optionTexts = (name: string): string[] =>
          within(screen.getByRole("combobox", { name }))
            .getAllByRole("option")
            .map((o) => o.textContent);
        expect(optionTexts("Filter Status")[0]).toBe("Any");
        expect(optionTexts("Filter Team")[0]).toBe("Every team");
      });

      it("gives a custom filter its value and name, takes a new value, and drops it with a hidden column", () => {
        const onFiltersChange = vi.fn<(patch: Readonly<Record<string, string>>) => void>();
        const custom: readonly GridColumn<Person>[] = [
          { id: "name", header: "Name", cell: (p) => p.name, hideable: false },
          { id: "note", header: "Note", cell: () => "n" },
          {
            id: "ownerId",
            header: "Owner",
            cell: () => "x",
            filter: {
              kind: "custom",
              render: ({ value, label, onChange }) => (
                <button
                  type="button"
                  aria-label={label}
                  onClick={() => {
                    onChange("42");
                  }}
                >
                  {value === "" ? "none" : value}
                </button>
              ),
            },
          },
        ];
        render(
          <ui.DataGrid
            columns={custom}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            filters={{ ownerId: "7" }}
            onFiltersChange={onFiltersChange}
          />,
        );
        const control = screen.getByLabelText("Filter Owner");
        expect(control.textContent).toBe("7");
        fireEvent.click(control);
        expect(onFiltersChange).toHaveBeenLastCalledWith({ ownerId: "42" });
        fireEvent.click(screen.getByRole("checkbox", { name: "Owner" }));
        expect(onFiltersChange).toHaveBeenLastCalledWith({ ownerId: "" });
      });

      it("aligns a column of numbers without leaking a prop", () => {
        const numbers: readonly GridColumn<Person>[] = [
          { id: "name", header: "Amount", cell: (p) => p.name, numeric: true },
        ];
        render(<ui.DataGrid columns={numbers} rows={rows} getRowId={(p) => p.id} labels={labels} />);
        for (const cell of [
          screen.getByRole("columnheader", { name: "Amount" }),
          ...screen.getAllByRole("cell"),
        ]) {
          expect(cell.getAttribute("numeric")).toBeNull();
        }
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

      it("tells which columns are shown, when it appears and when the columns menu changes them", () => {
        const onVisibleColumnsChange = vi.fn<(ids: readonly string[]) => void>();
        const three: readonly GridColumn<Person>[] = [
          { id: "name", header: "Name", cell: (p) => p.name, hideable: false },
          { id: "note", header: "Note", cell: () => "n", initiallyHidden: true },
          { id: "status", header: "Status", cell: () => "x" },
        ];
        render(
          <ui.DataGrid
            columns={three}
            rows={rows}
            getRowId={(p) => p.id}
            labels={labels}
            onVisibleColumnsChange={onVisibleColumnsChange}
          />,
        );
        expect(onVisibleColumnsChange.mock.calls).toEqual([[["name", "status"]]]);
        fireEvent.click(screen.getByLabelText("Note"));
        expect(onVisibleColumnsChange).toHaveBeenLastCalledWith(["name", "note", "status"]);
        fireEvent.click(screen.getByLabelText("Status"));
        expect(onVisibleColumnsChange).toHaveBeenLastCalledWith(["name", "note"]);
      });

      it("keeps what is in a cell when the columns are built anew on a render", () => {
        const built = (): readonly GridColumn<(typeof rows)[number]>[] => [
          { id: "name", header: "Name", cell: () => <input aria-label="note" defaultValue="" /> },
        ];
        const view = render(
          <ui.DataGrid columns={built()} rows={rows.slice(0, 1)} getRowId={(p) => p.id} labels={labels} />,
        );
        fireEvent.change(screen.getByLabelText("note"), { target: { value: "typed" } });
        view.rerender(
          <ui.DataGrid columns={built()} rows={rows.slice(0, 1)} getRowId={(p) => p.id} labels={labels} />,
        );
        expect(screen.getByLabelText<HTMLInputElement>("note").value).toBe("typed");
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
