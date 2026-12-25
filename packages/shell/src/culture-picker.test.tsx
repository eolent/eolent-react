// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CulturePicker } from "./culture-picker.tsx";
import { supportedCultures } from "./cultures.ts";
import { I18nProvider } from "./i18n.tsx";
import { createTranslator, shellMessagesCs, shellMessages } from "./translator.ts";

afterEach(cleanup);

describe("the language picker", () => {
  it("lists every language by its own name, selects the current one and reports a choice", () => {
    const onChange = vi.fn();
    render(<CulturePicker culture="cs" onChange={onChange} />);
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Language" });
    expect(select.value).toBe("cs");
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(
      supportedCultures.map((c) => c.endonym),
    );
    fireEvent.change(select, { target: { value: "pt-BR" } });
    expect(onChange).toHaveBeenCalledWith("pt-BR");
  });

  it("shows the language a longer culture falls under, and English for one that is not listed", () => {
    const { rerender } = render(<CulturePicker culture="de-AT" onChange={() => undefined} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("de");
    rerender(<CulturePicker culture="sv" onChange={() => undefined} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("en");
    rerender(<CulturePicker culture="pt-PT" onChange={() => undefined} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("pt-BR");
    rerender(<CulturePicker culture="zh-CN" onChange={() => undefined} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("zh-Hans");
    rerender(<CulturePicker culture="zh-TW" onChange={() => undefined} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("en");
  });

  it("is labelled in the language of the page", () => {
    const translator = createTranslator({
      culture: "cs",
      messages: {},
      fallback: { ...shellMessages, ...shellMessagesCs },
    });
    render(
      <I18nProvider translator={translator}>
        <CulturePicker culture="cs" onChange={() => undefined} />
      </I18nProvider>,
    );
    expect(screen.getByRole("combobox", { name: "Jazyk" })).toBeTruthy();
  });
});
