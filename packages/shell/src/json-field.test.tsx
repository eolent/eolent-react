// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Fields, RecordFields, jsonOrNull, jsonText, useValidation, validateValues } from "./forms.tsx";
import type { FieldSpec, Values } from "./forms.tsx";
import { I18nProvider } from "./i18n.tsx";
import { createTranslator, shellMessages } from "./translator.ts";

afterEach(cleanup);

const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
const specs: readonly FieldSpec[] = [
  { name: "attributes", label: "Attributes", type: "json", maxLength: 20 },
];
const problem = (text: string): string | undefined =>
  validateValues(specs, { attributes: text }, translator.t).attributes;

function Form(props: { readonly errors?: Readonly<Record<string, string>> }) {
  const [values, setValues] = useState<Values>({ attributes: "" });
  const validation = useValidation(specs);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        validation.check(values);
      }}
    >
      <Fields
        prefix="p"
        specs={specs}
        values={values}
        errors={{ ...validation.errors, ...props.errors }}
        onChange={(name, value) => {
          setValues({ ...values, [name]: value });
        }}
      />
      <button type="submit">Save</button>
    </form>
  );
}

describe("a JSON field", () => {
  it("takes a JSON object within its limits, and an empty box", () => {
    expect(problem("")).toBeUndefined();
    expect(problem('{ "a" :  1 }')).toBeUndefined();
    expect(problem("{")).toContain("not valid JSON");
    for (const text of ["[1]", '"a"', "1", "null", "true"]) expect(problem(text)).toContain("JSON object");
    // Counted without white space: 20 characters pass, 21 do not.
    expect(problem('{ "a": "123456789012" }')).toBeUndefined();
    expect(problem('{"a":"1234567890123"}')).toContain("at most 20 characters");
    expect(problem('{"a":"\\u0000"}')).toContain("U+0000");
  });

  it("is nested at most 32 deep", () => {
    const deep = (levels: number): string => `${'{"a":'.repeat(levels)}1${"}".repeat(levels)}`;
    const wide: readonly FieldSpec[] = [{ name: "attributes", label: "Attributes", type: "json" }];
    expect(validateValues(wide, { attributes: deep(32) }, translator.t)).toEqual({});
    expect(validateValues(wide, { attributes: deep(33) }, translator.t).attributes).toContain("32 levels");
  });

  it("goes to the request as an object, and comes back as indented text", () => {
    expect(jsonOrNull(' {"a":1} ')).toEqual({ a: 1 });
    expect(jsonOrNull("  ")).toBeNull();
    expect(jsonOrNull("{")).toBe("{");
    expect(jsonText({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(jsonText(null)).toBe("");
  });

  it("is a labelled text area that says under itself what is wrong, also with a part of the value", () => {
    render(
      <I18nProvider translator={translator}>
        <Form />
      </I18nProvider>,
    );
    const box = screen.getByLabelText("Attributes");
    expect(box.tagName).toBe("TEXTAREA");
    fireEvent.change(box, { target: { value: "[1]" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(box.getAttribute("aria-describedby") ?? "")?.textContent).toContain(
      "JSON object",
    );
    cleanup();

    render(
      <I18nProvider translator={translator}>
        <Form errors={{ "attributes/colour": "Unknown colour." }} />
      </I18nProvider>,
    );
    expect(screen.getByText("colour: Unknown colour.")).toBeTruthy();
    expect(screen.getByLabelText("Attributes").getAttribute("aria-invalid")).toBe("true");
  });

  it("is shown formatted on the record, and a dash when it has no value", () => {
    const { rerender } = render(
      <I18nProvider translator={translator}>
        <RecordFields specs={specs} record={{ attributes: { colour: "red" } }} />
      </I18nProvider>,
    );
    const shown = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Attributes" });
    expect(shown.readOnly).toBe(true);
    expect(shown.value).toBe('{\n  "colour": "red"\n}');
    expect(screen.getByRole("button", { name: "Expand" })).toBeTruthy();
    rerender(
      <I18nProvider translator={translator}>
        <RecordFields specs={specs} record={{ attributes: null }} />
      </I18nProvider>,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("img", { name: /not set/i })).toBeTruthy();
  });
});
