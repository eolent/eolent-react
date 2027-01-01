// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { TranslatedFields, localizedText, translationsPatch } from "./translated.tsx";
import type { Translations } from "./translated.tsx";

afterEach(cleanup);

function Form(props: { readonly languages: readonly string[]; readonly start: Translations }): ReactNode {
  const [value, setValue] = useState(props.start);
  return (
    <>
      <TranslatedFields
        idPrefix="product"
        languages={props.languages}
        specs={[{ name: "name", label: "Name", maxLength: 200 }]}
        main={{ name: "Židle" }}
        value={value}
        onChange={setValue}
      />
      <output>{JSON.stringify(translationsPatch(props.start, value) ?? null)}</output>
    </>
  );
}

describe("the texts of the other languages", () => {
  it("offers every language but the main one, says where a text is missing and keeps what was typed", () => {
    render(<Form languages={["cs", "en", "de"]} start={{ en: { name: "Chair" } }} />);
    const choice = screen.getByLabelText<HTMLSelectElement>("Language");
    expect([...choice.options].map((o) => o.textContent)).toEqual(["English", "German (missing)"]);
    fireEvent.change(choice, { target: { value: "de" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Stuhl" } });
    expect(screen.getByRole("status").textContent).toBe('{"de":{"name":"Stuhl"}}');
    expect([...choice.options].map((o) => o.textContent)).toEqual(["English", "German"]);
  });

  it("chooses the language of a refused text, also after a refusal of a language it does not offer", () => {
    render(
      <TranslatedFields
        idPrefix="product"
        languages={["cs", "en", "de"]}
        specs={[{ name: "name", label: "Name" }]}
        main={{ name: "Židle" }}
        value={{}}
        onChange={() => undefined}
        problem={{
          type: "about:blank",
          title: "Validation failed",
          status: 400,
          code: "Eolent.Validation.Failed",
          traceId: "t",
          errors: [
            { code: "Eolent.Validation.Required", pointer: "/translations/cs/name" },
            { code: "Eolent.Validation.TooLong", pointer: "/translations/de/name" },
          ] as unknown as Record<string, never>[],
        }}
      />,
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Language").value).toBe("de");
  });

  it("shows nothing when the tenant keeps one language", () => {
    render(<Form languages={["cs"]} start={{}} />);
    expect(screen.queryByLabelText("Language")).toBeNull();
  });

  it("removes an emptied text with null and sends nothing when nothing changed", () => {
    expect(translationsPatch({ en: { name: "Chair" } }, { en: { name: "" } })).toEqual({
      en: { name: null },
    });
    expect(
      translationsPatch({ en: { name: "Chair" } }, { en: { name: "Chair" }, de: { name: " " } }),
    ).toBeUndefined();
  });

  it("leaves a language the form does not mention", () => {
    expect(
      translationsPatch({ en: { name: "Chair" }, de: { name: "Stuhl" } }, { en: { name: "Seat" } }),
    ).toEqual({
      en: { name: "Seat" },
    });
  });

  it("answers the localized text, else the main one", () => {
    expect(localizedText({ name: "Židle", localized: { language: "en", name: "Chair" } }, "name")).toBe(
      "Chair",
    );
    expect(localizedText({ name: "Židle" }, "name")).toBe("Židle");
    expect(localizedText({ name: "Židle", localized: { name: "" } }, "name")).toBe("Židle");
  });
});
