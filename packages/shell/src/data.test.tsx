// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { I18nProvider } from "./i18n.tsx";
import { ToastProvider } from "./toast.tsx";
import { createTranslator, shellMessages } from "./translator.ts";
import { createMessageCatalog, fieldErrors, hasErrorCode, useChange, useList, useResource } from "./data.tsx";

afterEach(cleanup);

type Items = readonly Record<string, string>[];
const problem = (status: number, code: string, errors?: Items): Problem => ({
  type: `urn:eolent:error:${code}`,
  title: "t",
  status,
  code,
  traceId: "trace",
  ...(errors === undefined ? {} : { errors: errors as unknown as Record<string, never>[] }),
});

describe("fieldErrors", () => {
  it("maps the pointer of each violation to its field, keeps the first for a field and falls back to the code", () => {
    const errors = fieldErrors(
      problem(400, "Eolent.Validation", [
        { code: "Eolent.Validation.Required", pointer: "/lastName", detail: "Last name is required." },
        { code: "Eolent.Validation.TooLong", pointer: "/lastName", detail: "ignored" },
        { code: "Eolent.Validation.Invalid", pointer: "/addresses/0/city" },
        { code: "Eolent.Validation.OutOfRange", parameter: "limit", detail: "Too big." },
        { code: "Parties.Company.Erased" },
      ]),
    );
    expect(errors).toEqual({
      lastName: "Last name is required.",
      "addresses/0/city": "Eolent.Validation.Invalid",
      limit: "Too big.",
    });
    expect(fieldErrors(undefined)).toEqual({});
  });
});

describe("useResource", () => {
  it("loads, reloads on request and ignores the answer of a load that was replaced", async () => {
    let calls = 0;
    const view = renderHook(
      ({ id }) => useResource(() => Promise.resolve(`${id}:${String(++calls)}`), [id]),
      { initialProps: { id: "a" } },
    );
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "a:1" });
    });
    act(() => {
      view.result.current.reload();
    });
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "a:2" });
    });
    view.rerender({ id: "b" });
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "b:3" });
    });
  });

  it("answers a failure as a problem, and a failure that is not an ApiError as the unexpected one", async () => {
    const api = renderHook(() =>
      useResource(() => Promise.reject(new ApiError(problem(404, "Eolent.NotFound"))), []),
    );
    await waitFor(() => {
      expect(api.result.current.result.state).toBe("failed");
    });
    expect((api.result.current.result as { problem: Problem }).problem.code).toBe("Eolent.NotFound");
    const other = renderHook(() => useResource(() => Promise.reject(new Error("boom")), []));
    await waitFor(() => {
      expect(other.result.current.result.state).toBe("failed");
    });
    expect((other.result.current.result as { problem: Problem }).problem.code).toBe("Eolent.Unexpected");
  });
});

describe("useList", () => {
  const pages: Record<string, { items: string[]; nextCursor: string | null }> = {
    first: { items: ["a", "b"], nextCursor: "c2" },
    c2: { items: ["c"], nextCursor: null },
  };
  const load = (cursor: string | undefined): Promise<{ items: string[]; nextCursor: string | null }> =>
    Promise.resolve(pages[cursor ?? "first"] ?? { items: [], nextCursor: null });

  it("loads the first page, appends the next with the cursor and stops when there is none", async () => {
    const view = renderHook(() => useList(load, []));
    await waitFor(() => {
      expect(view.result.current.items).toEqual(["a", "b"]);
    });
    expect(view.result.current.hasMore).toBe(true);
    act(() => {
      view.result.current.more();
    });
    await waitFor(() => {
      expect(view.result.current.items).toEqual(["a", "b", "c"]);
    });
    expect(view.result.current.hasMore).toBe(false);
  });

  it("starts again when the filter changes and keeps what was loaded when a page fails", async () => {
    let fail = false;
    const view = renderHook(
      ({ q }) =>
        useList(
          (cursor) =>
            fail && cursor !== undefined
              ? Promise.reject(new ApiError(problem(503, "Eolent.Unavailable")))
              : load(cursor),
          [q],
        ),
      { initialProps: { q: "x" } },
    );
    await waitFor(() => {
      expect(view.result.current.items).toEqual(["a", "b"]);
    });
    fail = true;
    act(() => {
      view.result.current.more();
    });
    await waitFor(() => {
      expect(view.result.current.problem?.code).toBe("Eolent.Unavailable");
    });
    expect(view.result.current.items).toEqual(["a", "b"]);
    fail = false;
    view.rerender({ q: "y" });
    await waitFor(() => {
      expect(view.result.current.problem).toBeUndefined();
      expect(view.result.current.items).toEqual(["a", "b"]);
    });
  });
});

describe("useChange tells the user what happened", () => {
  const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
    <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
      <ToastProvider>{children}</ToastProvider>
    </I18nProvider>
  );

  it("shows Saved after a change, Created after a create, its own text when given, and nothing for success null or a failure", async () => {
    const view = renderHook(() => useChange(), { wrapper });
    await act(async () => {
      await view.result.current.run(() => Promise.resolve(1));
    });
    expect(screen.getByText("Saved")).toBeTruthy();
    await act(async () => {
      await view.result.current.run(() => Promise.resolve(1), { create: true });
    });
    expect(screen.getByText("Created")).toBeTruthy();
    await act(async () => {
      await view.result.current.run(() => Promise.resolve(1), { success: "Invoice confirmed" });
    });
    expect(screen.getByText("Invoice confirmed")).toBeTruthy();
    cleanup();
    const quiet = renderHook(() => useChange(), { wrapper });
    await act(async () => {
      await quiet.result.current.run(() => Promise.resolve(1), { success: null });
      await quiet.result.current.run(() => Promise.reject(new Error("nope")));
    });
    expect(screen.queryByText("Saved")).toBeNull();
  });
});

describe("useChange", () => {
  it("is pending while the call runs, ignores a second click, keeps the key for a retry and makes a new one after a success", async () => {
    const view = renderHook(() => useChange());
    const first = view.result.current.idempotencyKey;
    const seen: string[] = [];
    let release: (value: string) => void = () => undefined;
    let started: Promise<string | undefined> = Promise.resolve(undefined);
    act(() => {
      started = view.result.current.run(
        (key) => {
          seen.push(key);
          return new Promise<string>((resolve) => {
            release = resolve;
          });
        },
        { create: true },
      );
    });
    expect(view.result.current.pending).toBe(true);
    await act(async () => {
      await view.result.current.run(() => Promise.resolve("second click"));
    });
    expect(seen).toEqual([first]);
    await act(async () => {
      release("done");
      await started;
    });
    expect(view.result.current.pending).toBe(false);
    expect(view.result.current.idempotencyKey).not.toBe(first);
  });

  it("keeps the key and exposes the field errors after a refusal, and says when the resource went stale", async () => {
    const view = renderHook(() => useChange());
    const key = view.result.current.idempotencyKey;
    await act(async () => {
      await view.result.current.run(() =>
        Promise.reject(
          new ApiError(
            problem(400, "Eolent.Validation", [
              { code: "Eolent.Validation.Required", pointer: "/name", detail: "Required." },
            ]),
          ),
        ),
      );
    });
    expect(view.result.current.fields).toEqual({ name: "Required." });
    expect(view.result.current.idempotencyKey).toBe(key);
    expect(view.result.current.stale).toBe(false);
    await act(async () => {
      await view.result.current.run(() =>
        Promise.reject(new ApiError(problem(412, "Eolent.PreconditionFailed"))),
      );
    });
    expect(view.result.current.stale).toBe(true);
    act(() => {
      view.result.current.clear();
    });
    expect(view.result.current.problem).toBeUndefined();
  });
});

describe("more of the helpers", () => {
  it("finds a violation by its code", () => {
    const p = problem(400, "Eolent.Validation", [
      { code: "Parties.Person.NameExists", pointer: "/lastName" },
    ]);
    expect(hasErrorCode(p, "Parties.Person.NameExists")).toBe(true);
    expect(hasErrorCode(p, "Other")).toBe(false);
    expect(hasErrorCode(undefined, "Other")).toBe(false);
  });

  it("decodes the escapes of a JSON pointer in a field name", () => {
    const p = problem(400, "Eolent.Validation", [{ code: "c", pointer: "/a~1b/c~0d", detail: "x" }]);
    expect(fieldErrors(p)).toEqual({ "a/b/c~d": "x" });
  });

  it("a change that is not a create keeps its idempotency key after a success", async () => {
    const view = renderHook(() => useChange());
    const key = view.result.current.idempotencyKey;
    await act(async () => {
      await view.result.current.run(() => Promise.resolve(1));
    });
    expect(view.result.current.idempotencyKey).toBe(key);
  });

  it("a reload keeps the value on screen until the new one arrives, so a form that shows it stays mounted", async () => {
    let n = 0;
    const view = renderHook(() => useResource(() => Promise.resolve(`v${String(++n)}`), []));
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "v1" });
    });
    act(() => {
      view.result.current.reload();
    });
    expect(view.result.current.result).toEqual({ state: "done", value: "v1" });
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "v2" });
    });
  });

  it("a resource never shows the value of the previous key while the next one loads", async () => {
    const view = renderHook(({ id }) => useResource(() => Promise.resolve(id), [id]), {
      initialProps: { id: "a" },
    });
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "a" });
    });
    view.rerender({ id: "b" });
    expect(view.result.current.result.state === "done" && view.result.current.result.value === "a").toBe(
      false,
    );
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ state: "done", value: "b" });
    });
  });
});

describe("the message catalog", () => {
  it("loads a language that is registered as a function when it is chosen, and shows English until then", async () => {
    const catalog = createMessageCatalog();
    const loadGerman = vi.fn(() => Promise.resolve({ default: { "parties.title": "Firmen" } }));
    catalog.register("parties", {
      en: { "parties.title": "Companies", "parties.only": "English only" },
      de: loadGerman,
    });
    expect(catalog.forCulture("de")["parties.title"]).toBe("Companies");
    expect(loadGerman).not.toHaveBeenCalled();
    await Promise.all([catalog.load("de-AT"), catalog.load("de")]);
    expect(catalog.forCulture("de-AT")).toEqual({
      "parties.title": "Firmen",
      "parties.only": "English only",
    });
    expect(catalog.forCulture("en")["parties.title"]).toBe("Companies");
    await catalog.load("de");
    expect(loadGerman).toHaveBeenCalledTimes(1);
  });

  it("leaves out a language that cannot be loaded or has a key outside its module, and tries again on the next load", async () => {
    const catalog = createMessageCatalog();
    let fail = true;
    catalog.register("parties", {
      en: { "parties.title": "Companies" },
      de: () =>
        fail ? Promise.reject(new Error("offline")) : Promise.resolve({ "parties.title": "Firmen" }),
      fr: () => Promise.resolve({ "invoicing.title": "Factures" }),
    });
    await catalog.load("de");
    await catalog.load("fr");
    expect(catalog.forCulture("de")["parties.title"]).toBe("Companies");
    expect(catalog.forCulture("fr")["parties.title"]).toBe("Companies");
    fail = false;
    await catalog.load("de");
    expect(catalog.forCulture("de")["parties.title"]).toBe("Firmen");
  });

  it("a registration that throws leaves the catalog as it was", () => {
    const catalog = createMessageCatalog();
    expect(() => {
      catalog.register("invoicing", { en: { "invoicing.ok": "ok", "parties.a": "not mine" } });
    }).toThrow(/does not start with "invoicing\."/);
    // Nothing of the failed registration was kept: the module can register again.
    expect(catalog.forCulture("en")).toEqual({});
    catalog.register("invoicing", { en: { "invoicing.ok": "ok" } });
  });

  it("serves a culture with the fallback to its language and to English, and refuses a key outside the prefix or one of another module", () => {
    const catalog = createMessageCatalog();
    catalog.register("parties", {
      en: { "parties.title": "Companies", "parties.only": "English only" },
      cs: { "parties.title": "Firmy" },
      "cs-CZ": { "parties.title": "Firmy (CZ)" },
    });
    expect(catalog.forCulture("cs")).toEqual({ "parties.title": "Firmy", "parties.only": "English only" });
    expect(catalog.forCulture("cs-CZ")["parties.title"]).toBe("Firmy (CZ)");
    expect(catalog.forCulture("de")["parties.title"]).toBe("Companies");
    expect(() => {
      catalog.register("invoicing", { en: { "parties.title": "x" } });
    }).toThrow(/does not start with "invoicing\."/);
    expect(() => {
      catalog.register("parties", { en: {} });
    }).toThrow(/registered already/);
  });
});

describe("a form that uses the change", () => {
  it("disables its submit button while the request is in flight", async () => {
    function Form(): React.ReactNode {
      const change = useChange();
      return (
        <button
          disabled={change.pending}
          onClick={() => {
            void change.run(() => new Promise<void>(() => undefined));
          }}
        >
          Save
        </button>
      );
    }
    render(<Form />);
    const button = screen.getByRole("button", { name: "Save" });
    act(() => {
      button.click();
    });
    await waitFor(() => {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
