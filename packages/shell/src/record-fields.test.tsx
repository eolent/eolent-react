// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fields, RecordFields, validateValues } from "./forms.tsx";
import type { FieldSpec } from "./forms.tsx";
import { I18nProvider, useDateTime } from "./i18n.tsx";
import { createTranslator, shellMessages, shellMessagesCs } from "./translator.ts";

// Each test sets the clipboard it needs; the property goes back to what jsdom had, so a later test does not inherit it.
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
  cleanup();
  if (originalClipboard === undefined) {
    Reflect.deleteProperty(navigator, "clipboard");
  } else {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  }
});

const czech = createTranslator({ culture: "cs", messages: { ...shellMessages, ...shellMessagesCs } });

function inCzech(children: ReactNode): ReactNode {
  return <I18nProvider translator={czech}>{children}</I18nProvider>;
}

/** The value shown for a field: the definition of the term with that label. */
function valueOf(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: "dt" });
  const value = term.nextElementSibling;
  if (!(value instanceof HTMLElement)) {
    throw new Error(`no value for ${label}`);
  }
  return value;
}

const specs: readonly FieldSpec[] = [
  { name: "name", label: "Name" },
  { name: "note", label: "Note", type: "textarea" },
  { name: "dueOn", label: "Due", display: "date" },
  { name: "readAt", label: "Read at", display: "datetime" },
  { name: "count", label: "Count", display: "number" },
  { name: "total", label: "Total", display: "money", currencyField: "currency" },
  { name: "fee", label: "Fee", display: "money", currency: "EUR" },
  { name: "active", label: "Active", display: "boolean" },
  {
    name: "state",
    label: "State",
    display: "badge",
    options: [{ value: "degraded", label: "Degraded" }],
    tones: { degraded: "destructive" },
  },
  { name: "id", label: "Id", display: "code", readOnly: true },
  { name: "site", label: "Site", display: "link" },
  { name: "ownerId", label: "Owner", display: "record", recordBase: "/people", labelField: "ownerName" },
  { name: "draft", label: "Draft", formOnly: true },
];

const record = {
  name: "Alpha",
  note: null,
  dueOn: "2026-03-01",
  readAt: "2026-12-15T09:30:00Z",
  count: 1234.5,
  total: "1234567.891",
  currency: "USD",
  fee: 12,
  active: true,
  state: "degraded",
  id: "4bf92f3577b34da6a3ce929d0e0e4736",
  site: "https://example.com/a",
  ownerId: "p1",
  ownerName: "Pat Example",
  draft: "never shown",
};

describe("RecordFields", () => {
  it("shows every field but the form-only ones, in order, each formatted as its display kind says", () => {
    render(<RecordFields specs={specs} record={record} />);
    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    expect(terms).toEqual([
      "Name",
      "Note",
      "Due",
      "Read at",
      "Count",
      "Total",
      "Fee",
      "Active",
      "State",
      "Id",
      "Site",
      "Owner",
    ]);
    expect(screen.queryByText("never shown")).toBeNull();
    expect(valueOf("Name").textContent).toBe("Alpha");
    expect(valueOf("Due").textContent).toBe("Mar 1, 2026");
    expect(valueOf("Count").textContent).toBe("1,234.5");
    // A decimal sent as text keeps its digits; a money amount takes its currency's precision.
    expect(valueOf("Total").textContent).toBe("$1,234,567.89");
    expect(valueOf("Fee").textContent).toBe("€12.00");
    expect(valueOf("Active").textContent).toBe("Yes");
    expect(valueOf("State").textContent).toBe("Degraded");
    expect(valueOf("Id").querySelector("code")?.textContent).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
    expect(screen.getByRole("link", { name: "https://example.com/a" }).getAttribute("href")).toBe(
      "https://example.com/a",
    );
    expect(screen.getByRole("link", { name: "Pat Example" }).getAttribute("href")).toBe("/people/p1");
  });

  it("writes every decimal place of a number, beyond the three Intl keeps by default", () => {
    render(
      <RecordFields
        specs={[
          { name: "rate", label: "Rate", display: "number" },
          { name: "exact", label: "Exact", display: "number" },
          { name: "whole", label: "Whole", display: "number" },
        ]}
        record={{ rate: "0.123456789", exact: 1.23456, whole: "1000" }}
      />,
    );
    expect(valueOf("Rate").textContent).toBe("0.123456789");
    expect(valueOf("Exact").textContent).toBe("1.23456");
    expect(valueOf("Whole").textContent).toBe("1,000");
  });

  it("shows the help of a read-only field under its value, and not the help of an editable one", () => {
    render(
      <RecordFields
        specs={[
          { name: "id", label: "Id", readOnly: true, help: "Put it into the tokens." },
          { name: "name", label: "Name", help: "How it is shown." },
        ]}
        record={{ id: "t1", name: "Alpha" }}
      />,
    );
    expect(screen.getByText("Put it into the tokens.")).toBeTruthy();
    expect(screen.queryByText("How it is shown.")).toBeNull();
  });

  it("shows an empty value as a dash read as not set, never a blank line", () => {
    render(<RecordFields specs={specs} record={{ ...record, name: "  ", ownerId: undefined }} />);
    for (const label of ["Name", "Note", "Owner"]) {
      expect(valueOf(label).textContent).toBe("—");
    }
    expect(screen.getAllByRole("img", { name: "Not set" })).toHaveLength(3);
  });

  it("writes a moment with its time in the browser's zone and keeps the exact moment in UTC as its title", () => {
    render(<RecordFields specs={specs} record={record} />);
    const time = valueOf("Read at").querySelector("time");
    expect(time?.getAttribute("dateTime")).toBe("2026-12-15T09:30:00.000Z");
    expect(time?.getAttribute("title")).toBe("2026-12-15T09:30:00.000Z");
    const expected = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium" }).format(
      new Date("2026-12-15T09:30:00Z"),
    );
    expect(time?.textContent).toBe(expected);
  });

  it("formats in the culture of the translator", () => {
    render(inCzech(<RecordFields specs={specs} record={record} />));
    expect(valueOf("Due").textContent).toBe("1. 3. 2026");
    expect(valueOf("Count").textContent).toBe("1\u00a0234,5");
    expect(valueOf("Active").textContent).toBe("Ano");
    expect(screen.queryAllByRole("img", { name: "Nevyplněno" })).toHaveLength(1);
  });

  it("shows only whether a secret is set, from the flag beside it, and never reads its value", () => {
    const secret: readonly FieldSpec[] = [
      { name: "signingKey", label: "Signing key", secret: true, setField: "hasSigningKey" },
      { name: "token", label: "Token", secret: true },
    ];
    const marker = "MARKER-7f3a";
    const { container } = render(
      <RecordFields specs={secret} record={{ signingKey: marker, hasSigningKey: true, token: marker }} />,
    );
    expect(valueOf("Signing key").textContent).toBe("Set");
    expect(valueOf("Token").textContent).toBe("Not set");
    expect(container.innerHTML).not.toContain(marker);
  });

  it("leaves a link that is not a web address as text, and a badge without a tone quiet", () => {
    render(
      <RecordFields
        specs={[
          { name: "site", label: "Site", display: "link" },
          { name: "state", label: "State", display: "badge" },
        ]}
        record={{ site: "javascript:alert(1)", state: "running" }}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(valueOf("Site").textContent).toBe("javascript:alert(1)");
    expect(valueOf("State").textContent).toBe("running");
  });

  it("shows the name of a referred record as text when the field names no page for it, and the value without a name", () => {
    const spec: FieldSpec = { name: "ownerId", label: "Owner", labelField: "ownerName" };
    render(<RecordFields specs={[spec]} record={{ ownerId: "o1", ownerName: "Ada" }} />);
    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    cleanup();
    render(<RecordFields specs={[spec]} record={{ ownerId: "o1" }} />);
    expect(screen.getByText("o1")).toBeTruthy();
  });

  it("offers a copy button for a code only where the Clipboard API exists", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<RecordFields specs={specs} record={record} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy Id" }));
    expect(writeText).toHaveBeenCalledWith("4bf92f3577b34da6a3ce929d0e0e4736");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Id copied" })).toBeTruthy();
    });
    cleanup();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<RecordFields specs={specs} record={record} />);
    expect(screen.queryByRole("button", { name: "Copy Id" })).toBeNull();
    expect(screen.getByText("4bf92f3577b34da6a3ce929d0e0e4736").tagName).toBe("CODE");
  });

  it("refuses at compile time a money field without its currency and a record field without its page", () => {
    // @ts-expect-error a money field names its currency
    const money: FieldSpec = { name: "total", label: "Total", display: "money" };
    // @ts-expect-error a record field names the page of the record
    const reference: FieldSpec = { name: "ownerId", label: "Owner", display: "record" };
    // @ts-expect-error a currency belongs to a money field only
    const text: FieldSpec = { name: "name", label: "Name", currency: "EUR" };
    expect([money, reference, text]).toHaveLength(3);
  });
});

describe("useDateTime", () => {
  it("writes date and time in the given zone and culture, and returns what is not a moment as it is", () => {
    const { result } = renderHook(() => useDateTime("Europe/Prague"), {
      wrapper: ({ children }: { readonly children?: ReactNode }) => inCzech(children),
    });
    expect(result.current("2026-12-15T09:30:00Z")).toBe("15. 12. 2026 10:30:00");
    expect(result.current("not a moment")).toBe("not a moment");
    expect(result.current(null)).toBe("");
    const utc = renderHook(() => useDateTime("UTC"));
    expect(utc.result.current("2026-12-15T09:30:00Z")).toBe("Dec 15, 2026, 9:30:00 AM");
  });
});

describe("Fields with the read side", () => {
  it("shows a read-only field as text, not an input, and does not validate it", () => {
    render(
      <Fields
        prefix="x"
        specs={[
          { name: "id", label: "Id", readOnly: true, required: true },
          { name: "state", label: "State", readOnly: true, options: [{ value: "on", label: "On" }] },
          { name: "name", label: "Name" },
        ]}
        values={{ id: "", state: "on", name: "a" }}
        onChange={vi.fn()}
        errors={{}}
      />,
    );
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByText("On").tagName).toBe("SPAN");
    // A read-only value is not a control: it is a group named by its label.
    expect(screen.getByRole("group", { name: "State" }).textContent).toBe("On");
    expect(screen.getByRole("group", { name: "Id" }).textContent).toBe("—");
    expect(screen.getByRole("img", { name: "Not set" })).toBeTruthy();
    expect(
      validateValues([{ name: "id", label: "Id", readOnly: true, required: true }], { id: "" }, (key) => key),
    ).toEqual({});
  });

  it("makes a secret a password box that the browser does not fill", () => {
    render(
      <Fields
        prefix="x"
        specs={[{ name: "key", label: "Key", secret: true }]}
        values={{ key: "" }}
        onChange={vi.fn()}
        errors={{}}
      />,
    );
    const input = screen.getByLabelText("Key");
    expect(input.getAttribute("type")).toBe("password");
    expect(input.getAttribute("autocomplete")).toBe("new-password");
    expect((input as HTMLInputElement).value).toBe("");
  });
});

describe("RecordFields of a long text", () => {
  it("shows it in the lines it was typed in", () => {
    render(
      inCzech(
        <RecordFields
          specs={[{ name: "notes", label: "Notes", type: "textarea" }]}
          record={{ notes: "first line\nsecond line" }}
        />,
      ),
    );

    expect(valueOf("Notes").querySelectorAll("br")).toHaveLength(1);
    expect(valueOf("Notes").textContent).toBe("first linesecond line");
  });
});

describe("fields with groups", () => {
  const specs: readonly FieldSpec[] = [
    { name: "street", label: "Street", group: "Address" },
    { name: "name", label: "Name" },
    { name: "city", label: "City", group: "Address" },
  ];
  const headings = (): string[] => screen.queryAllByRole("heading").map((h) => h.textContent);
  const order = (labels: readonly string[]): string[] =>
    [...document.querySelectorAll("label, dt")].map((e) => e.textContent).filter((t) => labels.includes(t));

  it("shows the fields without a group first, then each group under its title, in the form and in the read view", () => {
    render(inCzech(<Fields specs={specs} values={{}} errors={{}} onChange={() => undefined} prefix="p" />));
    expect(headings()).toEqual(["Address"]);
    expect(order(["Street", "Name", "City"])).toEqual(["Name", "Street", "City"]);
    cleanup();

    render(inCzech(<RecordFields specs={specs} record={{ street: "Main", name: "A", city: "B" }} />));
    expect(headings()).toEqual(["Address"]);
    expect(order(["Street", "Name", "City"])).toEqual(["Name", "Street", "City"]);
  });

  it("adds no section to fields without groups", () => {
    render(inCzech(<RecordFields specs={[{ name: "name", label: "Name" }]} record={{ name: "A" }} />));

    expect(headings()).toEqual([]);
  });
});
