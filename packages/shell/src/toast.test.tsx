// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { useChange } from "./data.tsx";
import { I18nProvider } from "./i18n.tsx";
import { ProblemAlert } from "./problem.tsx";
import { ToastProvider, toastDuration, useToast } from "./toast.tsx";
import { createTranslator, shellMessages } from "./translator.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const refusal = (code: string, title: string, status = 429): Problem => ({
  type: `urn:eolent:error:${code}`,
  title,
  detail: `Detail of ${code}.`,
  status,
  code,
  traceId: `trace-${code}`,
});

const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
  <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
    <ToastProvider>{children}</ToastProvider>
  </I18nProvider>
);

describe("a refusal toast", () => {
  it("shows the title, the detail and the reference, is an alert and stays until it is closed", () => {
    vi.useFakeTimers();
    const view = renderHook(() => useToast(), { wrapper });
    act(() => {
      view.result.current.problem(refusal("Sources.Refresh.TooSoon", "Polled a moment ago"));
    });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Polled a moment ago");
    expect(alert.textContent).toContain("Detail of Sources.Refresh.TooSoon.");
    expect(alert.textContent).toContain("trace-Sources.Refresh.TooSoon");
    act(() => {
      vi.advanceTimersByTime(toastDuration * 10);
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the generic title when the backend sent the key as the title, or the problem was made up", () => {
    const view = renderHook(() => useToast(), { wrapper });
    act(() => {
      view.result.current.problem(refusal("Sources.Refresh.TooSoon", "Sources.Refresh.TooSoon.Title"));
    });
    expect(screen.getByRole("alert").textContent).not.toContain("Sources.Refresh.TooSoon.Title");
    expect(screen.getByRole("alert").textContent).toContain("Something went wrong");
  });

  it("is never the toast that makes room: success toasts go first, then the oldest refusal", () => {
    const view = renderHook(() => useToast(), { wrapper });
    act(() => {
      view.result.current.problem(refusal("A.First", "First refusal"));
      view.result.current.notify("Saved one");
      view.result.current.notify("Saved two");
      view.result.current.notify("Saved three");
    });
    expect(screen.getByText("First refusal")).toBeTruthy();
    expect(screen.queryByText("Saved one")).toBeNull();
    act(() => {
      view.result.current.problem(refusal("A.Second", "Second refusal"));
      view.result.current.problem(refusal("A.Third", "Third refusal"));
      view.result.current.problem(refusal("A.Fourth", "Fourth refusal"));
    });
    expect(screen.getAllByRole("alert")).toHaveLength(3);
    expect(screen.queryByText("First refusal")).toBeNull();
    expect(screen.getByText("Fourth refusal")).toBeTruthy();
  });

  it("shows a new confirmation even when three refusals are open: the oldest refusal makes room", () => {
    const view = renderHook(() => useToast(), { wrapper });
    act(() => {
      view.result.current.problem(refusal("A.First", "First refusal"));
      view.result.current.problem(refusal("A.Second", "Second refusal"));
      view.result.current.problem(refusal("A.Third", "Third refusal"));
      view.result.current.notify("Removed", "success", { label: "Undo", run: () => undefined });
    });
    expect(screen.getByText("Removed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    expect(screen.queryByText("First refusal")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
  });
});

describe("useChange with failure: toast", () => {
  it("shows a refusal as a toast and leaves problem empty", async () => {
    const view = renderHook(() => useChange(), { wrapper });
    await act(async () => {
      await view.result.current.run(
        () => Promise.reject(new ApiError(refusal("Sources.Refresh.TooSoon", "Too soon"))),
        {
          failure: "toast",
        },
      );
    });
    expect(view.result.current.problem).toBeUndefined();
    expect(screen.getByRole("alert").textContent).toContain("Too soon");
  });

  it("keeps a 412 and field errors in problem, where a form needs them", async () => {
    const view = renderHook(() => useChange(), { wrapper });
    await act(async () => {
      await view.result.current.run(
        () => Promise.reject(new ApiError(refusal("Eolent.PreconditionFailed", "Stale", 412))),
        {
          failure: "toast",
        },
      );
    });
    expect(view.result.current.stale).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => {
      await view.result.current.run(
        () =>
          Promise.reject(
            new ApiError({
              ...refusal("Eolent.Validation", "Invalid", 400),
              errors: [
                { code: "Eolent.Validation.Required", pointer: "/name", detail: "Required." },
              ] as unknown as Record<string, never>[],
            }),
          ),
        { failure: "toast" },
      );
    });
    expect(view.result.current.fields).toEqual({ name: "Required." });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ProblemAlert title", () => {
  it("shows the generic title instead of a title that is its own key", () => {
    render(
      <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
        <ProblemAlert problem={refusal("Sources.Refresh.TooSoon", "Sources.Refresh.TooSoon.Title")} />
      </I18nProvider>,
    );
    expect(screen.queryByText("Sources.Refresh.TooSoon.Title")).toBeNull();
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("Detail of Sources.Refresh.TooSoon.")).toBeTruthy();
  });
});

describe("useChange with failure: toast and no ToastProvider", () => {
  it("keeps the refusal in problem, so it is not lost", async () => {
    const view = renderHook(() => useChange());
    await act(async () => {
      await view.result.current.run(
        () => Promise.reject(new ApiError(refusal("Sources.Refresh.TooSoon", "Too soon"))),
        {
          failure: "toast",
        },
      );
    });
    expect(view.result.current.problem?.code).toBe("Sources.Refresh.TooSoon");
  });
});
