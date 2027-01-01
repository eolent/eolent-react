// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EntityPicker,
  PickerFilter,
  Fields,
  booleanOrNull,
  integerOrNull,
  numberOrNull,
  useValidation,
  validateValues,
} from "./forms.tsx";
import type { FieldSpec, Values } from "./forms.tsx";
import { ProblemAlert } from "./problem.tsx";
import { useNamesById } from "./data.tsx";
import { I18nProvider } from "./i18n.tsx";
import { useIsoSuggestions } from "./iso.ts";
import { createTranslator, shellMessages, shellMessagesCs } from "./translator.ts";

afterEach(cleanup);

const all = [
  { id: "a", name: "Acme" },
  { id: "b", name: "Beta" },
];

describe("EntityPicker", () => {
  const setup = (value: string, search = vi.fn()) => {
    search.mockImplementation((query: string) =>
      Promise.resolve({
        options: all.filter((option) => option.name.toLowerCase().includes(query.toLowerCase())),
        more: query === "",
      }),
    );
    const read = vi.fn((id: string) => Promise.resolve({ id, name: id === "z" ? "Zeta" : id }));
    const onChange = vi.fn();
    render(
      <EntityPicker
        id="company"
        label="Company"
        searchLabel="Find a company"
        moreLabel="More companies exist"
        value={value}
        onChange={onChange}
        search={search}
        read={read}
        emptyLabel="Any"
      />,
    );
    return { search, read, onChange };
  };

  it("shows the chosen name in the box, searches by what is typed and keeps the chosen record even when the search no longer finds it", async () => {
    const { search, onChange } = setup("z");
    const box = screen.getByLabelText<HTMLInputElement>("Company");
    await waitFor(() => {
      expect(box.value).toBe("Zeta");
    });
    expect(box.getAttribute("role")).toBe("combobox");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    const list = await screen.findByRole("listbox");
    await waitFor(() => {
      expect(within(list).getAllByRole("option").length).toBe(4);
    });
    expect(screen.getByText("More companies exist")).toBeTruthy();
    fireEvent.change(box, { target: { value: "bet" } });
    await waitFor(() => {
      expect(search).toHaveBeenCalledWith("bet", expect.anything());
    });
    await waitFor(() => {
      expect(screen.queryByRole("option", { name: "Acme" })).toBeNull();
    });
    expect(screen.getByRole("option", { name: "Zeta" })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith("b");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("chooses with the arrow keys and Enter, which does not submit the form, and leaves with Escape", async () => {
    const onSubmit = vi.fn((event: React.SyntheticEvent) => {
      event.preventDefault();
    });
    const search = vi.fn(() => Promise.resolve({ options: all, more: false }));
    const onChange = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <EntityPicker
          id="company"
          label="Company"
          searchLabel="Find a company"
          moreLabel="More"
          value=""
          onChange={onChange}
          search={search}
          read={(id) => Promise.resolve({ id, name: id })}
        />
      </form>,
    );
    const box = screen.getByLabelText("Company");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    await screen.findByRole("option", { name: "Beta" });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("b");
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    // With the list closed Enter still does not submit the form.
    expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
  });

  it("offers the empty choice with its own text", async () => {
    const { onChange } = setup("");
    fireEvent.keyDown(screen.getByLabelText("Company"), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Any" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("drops what was typed and not chosen when the box loses focus", async () => {
    setup("z");
    const box = screen.getByLabelText<HTMLInputElement>("Company");
    await waitFor(() => {
      expect(box.value).toBe("Zeta");
    });
    fireEvent.change(box, { target: { value: "xx" } });
    expect(box.value).toBe("xx");
    fireEvent.blur(box);
    expect(box.value).toBe("Zeta");
  });
});

describe("PickerFilter", () => {
  it("shows the box alone, named by its label, and asks for matches only when it is opened", async () => {
    const search = vi.fn(() => Promise.resolve({ options: [{ id: "1", name: "Acme" }], more: false }));
    const read = vi.fn((id: string) => Promise.resolve({ id, name: "Acme" }));
    const onChange = vi.fn<(id: string) => void>();
    render(
      <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
        <PickerFilter>
          <EntityPicker
            id="filter-customerId"
            label="Filter Customer"
            searchLabel="Find…"
            moreLabel="More"
            value=""
            onChange={onChange}
            search={search}
            read={read}
            emptyLabel="Any"
          />
        </PickerFilter>
      </I18nProvider>,
    );
    const box = screen.getByRole("combobox", { name: "Filter Customer" });
    expect(screen.queryByText("Filter Customer")).toBeNull();
    expect(search).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "Ac" } });
    fireEvent.click(await screen.findByRole("option", { name: "Acme" }));
    expect(onChange).toHaveBeenLastCalledWith("1");
  });
});

describe("PickerFilter with more matches than it shows", () => {
  it("says so under the box and describes the box with it", async () => {
    const search = vi.fn(() => Promise.resolve({ options: [{ id: "1", name: "Acme" }], more: true }));
    render(
      <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
        <PickerFilter>
          <EntityPicker
            id="filter-customerId"
            label="Filter Customer"
            searchLabel="Find…"
            moreLabel="Type more to narrow"
            value=""
            onChange={() => undefined}
            search={search}
            read={(id) => Promise.resolve({ id, name: "Acme" })}
            emptyLabel="Any"
          />
        </PickerFilter>
      </I18nProvider>,
    );
    const box = screen.getByRole("combobox", { name: "Filter Customer" });
    fireEvent.change(box, { target: { value: "Ac" } });
    await screen.findByText("Type more to narrow");
    expect(box.getAttribute("aria-describedby")).toBe("filter-customerId-help");
  });
});

describe("useNamesById", () => {
  it("names each id once and falls back to the id when a record cannot be read", async () => {
    const read = vi.fn((id: string) =>
      id === "x" ? Promise.reject(new Error("gone")) : Promise.resolve(`N-${id}`),
    );
    const { result } = renderHook(() => useNamesById(["b", "a", "b", "x"], read));
    await waitFor(() => {
      expect(result.current("a")).toBe("N-a");
    });
    expect(result.current("b")).toBe("N-b");
    expect(result.current("x")).toBe("x");
    expect(read).toHaveBeenCalledTimes(3);
  });
});

describe("useNamesById across a growing list", () => {
  it("reads only the ids it has not read yet", async () => {
    const read = vi.fn((id: string) => Promise.resolve(`N-${id}`));
    const { result, rerender } = renderHook(({ ids }) => useNamesById(ids, read), {
      initialProps: { ids: ["a", "b"] },
    });
    await waitFor(() => {
      expect(result.current("b")).toBe("N-b");
    });
    rerender({ ids: ["a", "b", "c"] });
    await waitFor(() => {
      expect(result.current("c")).toBe("N-c");
    });
    expect(read).toHaveBeenCalledTimes(3);
  });
});

describe("Fields", () => {
  const specs = [
    { name: "name", label: "Name", required: true },
    { name: "email", label: "E-mail" },
    { name: "country", label: "Country" },
    {
      name: "kind",
      label: "Kind",
      type: "select" as const,
      required: true,
      options: [{ value: "", label: "" }],
    },
    { name: "note", label: "Note", type: "textarea" as const, required: true },
  ];
  const values = { name: "", email: "", country: "", kind: "", note: "" };
  const show = (errors: Record<string, string>) => (
    <Fields prefix="f" specs={specs} values={values} onChange={() => undefined} errors={errors} />
  );

  it("marks a required field with an asterisk and the control as required", () => {
    render(show({}));
    expect(screen.getByLabelText("Name").hasAttribute("required")).toBe(true);
    expect(screen.getByLabelText("Kind").hasAttribute("required")).toBe(true);
    expect(screen.getByLabelText("Note").hasAttribute("required")).toBe(true);
    expect(screen.getByText("Name").className).toContain("after:content-['*']");
    expect(screen.getByText("E-mail").className).not.toContain("after:content");
  });

  it("focuses the first refused field when a refusal arrives, and not again while the user types in it", () => {
    const { rerender } = render(show({}));
    rerender(show({ country: "Not valid.", email: "Not valid." }));
    expect(document.activeElement).toBe(screen.getByLabelText("E-mail"));
    screen.getByLabelText("Country").focus();
    rerender(show({ country: "Still not valid.", email: "Still not valid." }));
    expect(document.activeElement).toBe(screen.getByLabelText("Country"));
  });
});

describe("ProblemAlert reference", () => {
  // Each test sets the clipboard it needs; the property goes back to what jsdom had, so a later test does not inherit it.
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  afterEach(() => {
    if (original === undefined) {
      Reflect.deleteProperty(navigator, "clipboard");
    } else {
      Object.defineProperty(navigator, "clipboard", original);
    }
  });

  const problem = {
    type: "t",
    title: "Request is not valid",
    status: 400,
    code: "Eolent.Validation",
    traceId: "abc123",
  };

  it("copies the trace id", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ProblemAlert problem={problem} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy reference" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    });
    expect(writeText).toHaveBeenCalledWith("abc123");
  });

  it("starts a new problem with an uncopied reference", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.resolve() },
      configurable: true,
    });
    const { rerender } = render(<ProblemAlert problem={problem} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy reference" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    });
    rerender(<ProblemAlert problem={{ ...problem, traceId: "def456" }} />);
    expect(screen.getByRole("button", { name: "Copy reference" })).toBeTruthy();
  });

  it("shows no Copy button where the Clipboard API is missing (an insecure context)", () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<ProblemAlert problem={problem} />);
    expect(screen.getByText(/abc123/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy reference" })).toBeNull();
  });
});

describe("Fields for numbers", () => {
  it("gives a decimal and an integer field a numeric keyboard and right-aligned digits", () => {
    render(
      <Fields
        prefix="n"
        specs={[
          { name: "price", label: "Price", type: "decimal" },
          { name: "days", label: "Days", type: "integer" },
          { name: "name", label: "Name" },
        ]}
        values={{ price: "", days: "", name: "" }}
        onChange={() => undefined}
        errors={{}}
      />,
    );
    expect(screen.getByLabelText("Price").getAttribute("inputmode")).toBe("decimal");
    expect(screen.getByLabelText("Days").getAttribute("inputmode")).toBe("numeric");
    expect(screen.getByLabelText("Price").className).toContain("text-right");
    expect(screen.getByLabelText("Name").getAttribute("inputmode")).toBeNull();
  });
});

describe("suggestions of a text field", () => {
  it("lists the suggestions for the browser to narrow while the field stays free text", () => {
    const onChange = vi.fn();
    render(
      <Fields
        prefix="f"
        specs={[
          {
            name: "country",
            label: "Country",
            suggestions: [
              { value: "CZ", label: "Czechia" },
              { value: "DE", label: "Germany" },
            ],
          },
        ]}
        values={{ country: "" }}
        errors={{}}
        onChange={onChange}
      />,
    );
    const input = screen.getByLabelText<HTMLInputElement>("Country");
    expect(input.getAttribute("list")).toBe("f-country-suggestions");
    const options = document.querySelectorAll("#f-country-suggestions option");
    expect([...options].map((option) => option.getAttribute("value"))).toEqual(["CZ", "DE"]);
    fireEvent.change(input, { target: { value: "XX" } });
    expect(onChange).toHaveBeenCalledWith("country", "XX");
  });
});

describe("useIsoSuggestions", () => {
  it("names the countries, currencies and languages in the culture of the user, sorted by name", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <I18nProvider translator={createTranslator({ culture: "cs", messages: {}, fallback: shellMessages })}>
        {children}
      </I18nProvider>
    );
    const { result } = renderHook(() => useIsoSuggestions(), { wrapper });
    expect(result.current.countries.find((item) => item.value === "DE")?.label).toBe("Německo");
    expect(result.current.languages.find((item) => item.value === "cs")?.label).toBe("čeština");
    expect(result.current.currencies.some((item) => item.value === "EUR")).toBe(true);
    expect(result.current.countries.length).toBeGreaterThan(240);
    const labels = result.current.countries.map((item) => item.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "cs")));
  });
});

describe("Fields in two columns", () => {
  const specs = [
    { name: "name", label: "Name" },
    { name: "city", label: "City" },
    { name: "note", label: "Note", type: "textarea" as const },
    { name: "web", label: "Web", wide: true },
  ];
  const values = { name: "", city: "", note: "", web: "" };

  it("lays the fields in a grid of two, a textarea and a wide field taking the row", () => {
    render(
      <Fields prefix="f" specs={specs} values={values} onChange={() => undefined} errors={{}} columns={2} />,
    );
    const cell = (label: string) => screen.getByLabelText(label).parentElement;
    expect(cell("Name")?.parentElement?.className).toContain("sm:grid-cols-2");
    expect(cell("Name")?.className).not.toContain("col-span-full");
    expect(cell("Note")?.className).toContain("col-span-full");
    expect(cell("Web")?.className).toContain("col-span-full");
  });

  it("keeps one column unless asked", () => {
    render(<Fields prefix="f" specs={specs} values={values} onChange={() => undefined} errors={{}} />);
    expect(screen.getByLabelText("Name").parentElement?.parentElement?.className ?? "").not.toContain(
      "grid-cols-2",
    );
  });
});

describe("checkbox and datetime fields", () => {
  it("shows a checkbox that holds true or false as text, and a datetime-local input", () => {
    const onChange = vi.fn();
    render(
      <Fields
        prefix="t"
        specs={[
          { name: "active", label: "Active", type: "checkbox" },
          { name: "at", label: "At", type: "datetime" },
        ]}
        values={{ active: "false", at: "2026-11-26T10:30" }}
        errors={{}}
        onChange={onChange}
      />,
    );
    const box = screen.getByLabelText("Active");
    expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith("active", "true");
    const at = screen.getByLabelText<HTMLInputElement>("At");
    expect(at.type).toBe("datetime-local");
    expect(at.value).toBe("2026-11-26T10:30");
  });

  it("marks a checkbox that the backend refused", () => {
    render(
      <Fields
        prefix="t"
        specs={[{ name: "active", label: "Active", type: "checkbox" }]}
        values={{ active: "" }}
        errors={{ active: "Must be set" }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Active").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Must be set")).toBeTruthy();
  });
});

describe("the number and boolean helpers", () => {
  it("send numbers as JSON numbers, keep text that is not a number, and map empty to null", () => {
    expect(numberOrNull("12,5")).toBe(12.5);
    expect(numberOrNull("abc")).toBe("abc");
    expect(numberOrNull("  ")).toBeNull();
    expect(integerOrNull("42")).toBe(42);
    expect(integerOrNull("4.2")).toBe("4.2");
    expect(integerOrNull(undefined)).toBeNull();
    expect(booleanOrNull("true")).toBe(true);
    expect(booleanOrNull("false")).toBe(false);
    expect(booleanOrNull("")).toBeNull();
    expect(booleanOrNull("yes")).toBe("yes");
  });
});

describe("client-side validation", () => {
  const english = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
  const specs: readonly FieldSpec[] = [
    { name: "name", label: "Name", required: true, maxLength: 5 },
    { name: "qty", label: "Quantity", type: "integer" },
    { name: "price", label: "Price", type: "decimal" },
    { name: "email", label: "E-mail", type: "email" },
    { name: "ticket", label: "Ticket", format: "guid" },
    { name: "done", label: "Done", type: "checkbox", required: true },
  ];
  const check = (values: Values) => validateValues(specs, values, english.t);

  it("says a required field is empty, also when it holds only spaces, and accepts a value", () => {
    expect(check({ name: "" }).name).toBe("This field is required.");
    expect(check({ name: "   " }).name).toBe("This field is required.");
    expect(check({ name: "Ann" }).name).toBeUndefined();
  });

  it("counts the longest value in UTF-16 code units, as the backend does, so an emoji counts two", () => {
    expect(check({ name: "abcde" }).name).toBeUndefined();
    expect(check({ name: "abcdef" }).name).toBe("Use at most 5 characters.");
    expect(check({ name: "😀😀" }).name).toBeUndefined();
    expect(check({ name: "😀😀😀" }).name).toBe("Use at most 5 characters.");
  });

  it("checks the form of whole numbers, numbers (a comma is allowed), e-mail addresses and identifiers, and lets an empty optional field be", () => {
    const base = { name: "Ann" };
    expect(
      check({
        ...base,
        qty: "12",
        price: "12,50",
        email: "a@b.cz",
        ticket: "0198c4a2-6f1e-7b3a-9c52-3d5e8f1a2b4c",
      }),
    ).toEqual({});
    expect(check({ ...base, qty: "", price: "", email: "", ticket: "" })).toEqual({});
    expect(check({ ...base, qty: "1.5" }).qty).toBe("Enter a whole number, for example 12.");
    expect(check({ ...base, qty: "abc" }).qty).toBeDefined();
    // The form of integerOrNull: a leading + would be sent as text.
    expect(check({ ...base, qty: "+5" }).qty).toBe("Enter a whole number, for example 12.");
    expect(check({ ...base, qty: "-5" }).qty).toBeUndefined();
    expect(check({ ...base, price: "12.5.1" }).price).toBe("Enter a number, for example 12.50.");
    expect(check({ ...base, email: "not-an-email" }).email).toBe(
      "Enter an e-mail address, for example name@example.com.",
    );
    expect(check({ ...base, ticket: "123" }).ticket).toBe(
      "Enter an identifier of the form 0198c4a2-6f1e-7b3a-9c52-3d5e8f1a2b4c.",
    );
  });

  it('has no rule for a checkbox, and only "required" for a select, a date and a date-time', () => {
    expect(check({ name: "Ann", done: "" }).done).toBeUndefined();
    const dated: readonly FieldSpec[] = [
      { name: "due", label: "Due", type: "date", required: true },
      { name: "at", label: "At", type: "datetime", required: true },
      { name: "kind", label: "Kind", type: "select", required: true },
      { name: "opt", label: "Optional", type: "date" },
    ];
    expect(Object.keys(validateValues(dated, {}, english.t))).toEqual(["due", "at", "kind"]);
    expect(
      validateValues(dated, { due: "2026-11-27", at: "2026-11-27T10:00", kind: "a" }, english.t),
    ).toEqual({});
  });

  it("checks only the named fields when it is asked to, as for a patch of the fields the person changed", () => {
    expect(Object.keys(validateValues(specs, { name: "", qty: "x" }, english.t, ["qty"]))).toEqual(["qty"]);
    expect(validateValues(specs, { name: "", qty: "1" }, english.t, [])).toEqual({});
  });

  it("reports the first broken rule of each field", () => {
    expect(check({ name: "x".repeat(9), email: "x" }).name).toBe("Use at most 5 characters.");
  });

  it("speaks the language of the translator", () => {
    const czech = createTranslator({
      culture: "cs",
      messages: {},
      fallback: { ...shellMessages, ...shellMessagesCs },
    });
    expect(validateValues(specs, { name: "" }, czech.t).name).toBe("Toto pole je povinné.");
  });

  function Form(props: { readonly onSend: (values: Values) => void }) {
    const [values, setValues] = useState<Values>({ name: "", qty: "" });
    const validation = useValidation(specs);
    return (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (validation.check(values)) {
            props.onSend(values);
          }
        }}
      >
        <Fields
          prefix="f"
          specs={specs}
          values={values}
          errors={validation.errors}
          onChange={(name, value) => {
            const next = { ...values, [name]: value };
            setValues(next);
            validation.edit(name, next);
          }}
        />
        <button type="submit">Send</button>
      </form>
    );
  }

  it("sends nothing while a rule is broken, shows the messages, focuses the first refused field, and lets the message go when the value is right", () => {
    const onSend = vi.fn();
    render(
      <I18nProvider translator={english}>
        <Form onSend={onSend} />
      </I18nProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).not.toHaveBeenCalled();
    const name = screen.getByLabelText(/Name/);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("This field is required.")).toBeTruthy();
    expect(screen.getByText("Enter a whole number, for example 12.")).toBeTruthy();
    expect(document.activeElement).toBe(name);
    // Typing a right value clears that field's message; the other stays until it is put right as well.
    name.focus();
    fireEvent.change(name, { target: { value: "Ann" } });
    expect(screen.queryByText("This field is required.")).toBeNull();
    // The field that was put right keeps the focus: it does not jump to the next refused field.
    expect(document.activeElement).toBe(name);
    expect(screen.getByText("Enter a whole number, for example 12.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledOnce();
  });

  it("does not mark a field the person has not been refused for while typing", () => {
    render(
      <I18nProvider translator={english}>
        <Form onSend={() => undefined} />
      </I18nProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: "abc" } });
    expect(screen.queryByText("Enter a whole number, for example 12.")).toBeNull();
  });
});
