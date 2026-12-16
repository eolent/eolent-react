// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Suspense, lazy, useState } from "react";
import type { ComponentType } from "react";
import { createAccess, createModuleRegistry } from "@eolent/core";
import {
  ErrorBoundary,
  I18nProvider,
  Shell,
  createTranslator,
  shellMessages,
  useUnsavedChanges,
} from "./index.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const access = createAccess({ tenantId: "t", permissions: [], features: {} });

function Editing(): React.ReactNode {
  const [text, setText] = useState("");
  useUnsavedChanges(text !== "");
  return (
    <input
      aria-label="text"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
      }}
    />
  );
}

function shellWith(
  page: ComponentType,
  check: { current: string; reload?: () => void; intervalSeconds?: number },
) {
  const r = createModuleRegistry<ComponentType>();
  r.register({ name: "App", routes: [{ id: "app.page", path: "/page", component: page }], menu: [] });
  return render(
    <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
      <Shell
        registry={r}
        access={access}
        path="/page"
        onNavigate={() => undefined}
        title="Eolent"
        versionCheck={check}
      />
    </I18nProvider>,
  );
}

function deployed(version: unknown, ok = true) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify({ version }), { status: ok ? 200 : 404 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const flush = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("the new version notice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("shows when the deployed id differs, reads the file without caching, and Reload calls reload", async () => {
    const fetchMock = deployed("b2");
    const reload = vi.fn();
    shellWith(() => <p>page</p>, { current: "b1", reload, intervalSeconds: 60 });
    expect(screen.queryByText("A new version of this application is available.")).toBeNull();
    await flush(61_000);
    expect(screen.getByText("A new version of this application is available.")).toBeTruthy();
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toMatch(/^http:\/\/localhost(:\d+)?\/version\.json\?t=\d+$/);
    expect(call[1].cache).toBe("no-store");
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("shows nothing for the same id, a missing file, a file of another shape or a failed read", async () => {
    for (const make of [
      () => deployed("b1"),
      () => deployed("b2", false),
      () => deployed(7),
      () => {
        vi.stubGlobal(
          "fetch",
          vi.fn(() => Promise.reject(new Error("offline"))),
        );
      },
    ]) {
      make();
      const view = shellWith(() => <p>page</p>, { current: "b1", intervalSeconds: 60 });
      await flush(61_000);
      expect(screen.queryByText("A new version of this application is available.")).toBeNull();
      view.unmount();
    }
  });

  it("stays dismissed for that version and returns for the next one", async () => {
    let id = "b2";
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ version: id })))),
    );
    shellWith(() => <p>page</p>, { current: "b1", intervalSeconds: 60 });
    await flush(61_000);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText("A new version of this application is available.")).toBeNull();
    await flush(61_000);
    expect(screen.queryByText("A new version of this application is available.")).toBeNull();
    id = "b3";
    await flush(61_000);
    expect(screen.getByText("A new version of this application is available.")).toBeTruthy();
  });

  it("does not read the file while the tab is hidden, and reads it when the tab is visible again", async () => {
    const fetchMock = deployed("b1");
    shellWith(() => <p>page</p>, { current: "b1", intervalSeconds: 60 });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await flush(300_000);
    expect(fetchMock).not.toHaveBeenCalled();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await flush(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never sends a request to another origin", async () => {
    const fetchMock = deployed("b2");
    const r = createModuleRegistry<ComponentType>();
    r.register({
      name: "App",
      routes: [{ id: "app.page", path: "/page", component: () => <p>page</p> }],
      menu: [],
    });
    render(
      <I18nProvider translator={createTranslator({ culture: "en", messages: {}, fallback: shellMessages })}>
        <Shell
          registry={r}
          access={access}
          path="/page"
          onNavigate={() => undefined}
          title="Eolent"
          versionCheck={{ current: "b1", url: "https://other.example/version.json", intervalSeconds: 60 }}
        />
      </I18nProvider>,
    );
    await flush(61_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a reload with a dirty form registered is asked by the browser (beforeunload)", async () => {
    deployed("b2");
    shellWith(Editing, { current: "b1", reload: vi.fn(), intervalSeconds: 60 });
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "draft" } });
    await flush(61_000);
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it("a failed lazy chunk leaves the dirty form mounted, shows the notice, and the reload still asks", async () => {
    deployed("b1");
    const Lazy = lazy((): Promise<{ default: ComponentType }> =>
      Promise.reject(new Error("Failed to fetch dynamically imported module")),
    );
    function PageWithDialog(): React.ReactNode {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Editing />
          <button
            onClick={() => {
              setOpen(true);
            }}
          >
            open
          </button>
          {open ? (
            <ErrorBoundary resetKey="part">
              <Suspense fallback={null}>
                <Lazy />
              </Suspense>
            </ErrorBoundary>
          ) : null}
        </>
      );
    }
    // React logs the error of the failed part; the test expects it.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    shellWith(PageWithDialog, { current: "b1", reload: vi.fn(), intervalSeconds: 60 });
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "draft" } });
    // The part is opened: its file fails to load. Vite fires this event for a failed file before the error reaches React; the part's own boundary shows its message.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "open" }));
      window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("A new version of this application is available.")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("text").value).toBe("draft");
    const ask = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(ask);
    expect(ask.defaultPrevented).toBe(true);
  });
});
