// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import { useState } from "react";
import { createAccess, createModuleRegistry } from "@eolent/core";
import type { Access, RecordSearch, SearchDefinition } from "@eolent/core";
import type { ComponentType } from "react";
import {
  ErrorBoundary,
  I18nProvider,
  ProblemAlert,
  Shell,
  createTranslator,
  loadTranslator,
  parseResources,
  ResourcesFormatError,
  RecordLink,
  ToastProvider,
  useToast,
  useDate,
  shellMessages,
  toastActionDuration,
  toastDuration,
  useCreateRequest,
  useRouteParams,
  useSearchState,
  useSelectedRecord,
  useUnsavedChanges,
} from "./index.ts";

afterEach(cleanup);

beforeAll(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

function Widgets(): React.ReactNode {
  return <p>widgets page</p>;
}
function Boom(): React.ReactNode {
  throw new ApiError({
    type: "t",
    title: "Conflict",
    status: 409,
    detail: "The widget changed.",
    code: "Eolent.Conflict",
    traceId: "trace-1",
  });
}

function registry(search?: readonly SearchDefinition[]) {
  const r = createModuleRegistry<ComponentType>();
  r.register({
    name: "Widgets",
    ...(search === undefined ? {} : { search }),
    routes: [
      { id: "widgets.list", path: "/widgets", component: Widgets, permission: "Widgets.Widgets.Read" },
      { id: "widgets.boom", path: "/boom", component: Boom },
      { id: "widgets.admin", path: "/admin", component: Widgets, permission: "Widgets.Widgets.Admin" },
    ],
    menu: [
      { id: "widgets.menu", label: "widgets.menu", route: "widgets.list", order: 1 },
      {
        id: "admin.menu",
        label: "admin.menu",
        route: "widgets.admin",
        permission: "Widgets.Widgets.Admin",
        order: 2,
      },
    ],
  });
  return r;
}

const reader: Access = createAccess({ tenantId: "t", permissions: ["Widgets.Widgets.Read"], features: {} });
const readerOfAcme: Access = createAccess({
  tenantId: "t",
  tenantName: "Acme",
  permissions: ["Widgets.Widgets.Read"],
  features: {},
});

function shell(
  path: string,
  access: Access | null = reader,
  onNavigate: (p: string) => void = () => undefined,
  search?: readonly SearchDefinition[],
) {
  const translator = createTranslator({
    culture: "en",
    messages: { "widgets.menu": "Widgets", "admin.menu": "Admin" },
    fallback: shellMessages,
  });
  return render(
    <I18nProvider translator={translator}>
      <Shell
        registry={registry(search)}
        access={access}
        path={path}
        onNavigate={onNavigate}
        title="Eolent"
        user={{ subject: "u1", name: "Una" }}
        onSignOut={() => undefined}
      />
    </I18nProvider>,
  );
}

describe("shell page chrome", () => {
  it("titles the document from the menu entry of the route", () => {
    shell("/widgets");
    expect(document.title).toBe("Widgets · Eolent");
  });

  it("keeps the product name alone as the title for a path without a menu entry", () => {
    shell("/boom");
    expect(document.title).toBe("Eolent");
  });

  it("has a skip link to the main content", () => {
    shell("/widgets");
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link.getAttribute("href")).toBe("#main");
    expect(document.getElementById("main")?.tagName).toBe("MAIN");
  });

  it("shows the application's own controls in the header", () => {
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    render(
      <I18nProvider translator={translator}>
        <Shell
          registry={registry()}
          access={reader}
          path="/widgets"
          onNavigate={() => undefined}
          title="Eolent"
          actions={<button type="button">Theme</button>}
        />
      </I18nProvider>,
    );
    // Nobody is signed in here, so the controls stay in the header.
    expect(screen.getByRole("banner").textContent).toContain("Theme");
  });

  it("keeps the application's controls and Sign out in the person's menu", () => {
    const onSignOut = vi.fn();
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    render(
      <I18nProvider translator={translator}>
        <Shell
          registry={registry()}
          access={readerOfAcme}
          path="/widgets"
          onNavigate={() => undefined}
          title="Eolent"
          user={{ subject: "u1", name: "Una Novak", email: "una@acme.test" }}
          onSignOut={onSignOut}
          actions={<button type="button">Theme</button>}
        />
      </I18nProvider>,
    );
    expect(screen.queryByRole("button", { name: "Theme" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Account menu: Una Novak" }));
    const panel = screen.getByRole("group", { name: "Account menu: Una Novak" });
    expect(within(panel).getByText("una@acme.test")).toBeTruthy();
    expect(within(panel).getByText("Tenant: Acme")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Theme" })).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("closes the person's menu with Escape, giving the focus back to its button, and with a click outside", () => {
    shell("/widgets");
    const button = screen.getByRole("button", { name: "Account menu: Una" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Account menu: Una" })).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("group", { name: "Account menu: Una" })).toBeNull();
  });
});

describe("shell on a narrow screen", () => {
  it("opens the menu with the header button and closes it after a choice or Escape", () => {
    const navigated: string[] = [];
    shell("/widgets", reader, (path) => navigated.push(path));
    const toggle = screen.getByRole("button", { name: "Menu" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("link", { name: "Widgets" }));
    expect(navigated).toEqual(["/widgets"]);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("moves focus into the open drawer, makes the page inert, and gives focus back on closing", () => {
    shell("/widgets");
    const toggle = screen.getByRole("button", { name: "Menu" });
    const main = document.getElementById("main");
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Widgets" }));
    expect(main?.hasAttribute("inert")).toBe(true);
    expect(screen.getByRole("banner").hasAttribute("inert")).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(main?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("link", { name: "Widgets" }));
    expect(document.activeElement).toBe(main);
  });

  it("restores the document title when the shell goes away", () => {
    document.title = "Sign in";
    const view = shell("/widgets");
    expect(document.title).toBe("Widgets · Eolent");
    view.unmount();
    expect(document.title).toBe("Sign in");
  });
});

function Records(): React.ReactNode {
  const [id, select] = useSelectedRecord("/records");
  const [typed, setTyped] = useState("");
  return (
    <div>
      <input
        aria-label="filter"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
      />
      <RecordLink
        base="/records"
        id="a b"
        onSelect={() => {
          select("a b");
        }}
      >
        open a b
      </RecordLink>
      <button
        type="button"
        onClick={() => {
          select(undefined);
        }}
      >
        close
      </button>
      <p>open: {id ?? "none"}</p>
      <p>param: {useRouteParams().id ?? "-"}</p>
    </div>
  );
}

function recordsShell(path: string, onNavigate: (path: string) => void) {
  const r = createModuleRegistry<ComponentType>();
  r.register({
    name: "Records",
    routes: [
      { id: "records.list", path: "/records", component: Records },
      { id: "records.one", path: "/records/:id", component: Records },
    ],
    menu: [{ id: "records.menu", label: "records.menu", route: "records.list" }],
  });
  const translator = createTranslator({
    culture: "en",
    messages: { "records.menu": "Records" },
    fallback: shellMessages,
  });
  const element = (p: string) => (
    <I18nProvider translator={translator}>
      <Shell registry={r} access={reader} path={p} onNavigate={onNavigate} title="Eolent" />
    </I18nProvider>
  );
  const view = render(element(path));
  return {
    ...view,
    at: (p: string) => {
      view.rerender(element(p));
    },
  };
}

describe("records in the address", () => {
  it("gives the page the parameter of its route and names the document after the list's entry", () => {
    recordsShell("/records/a%20b", () => undefined);
    expect(screen.getByText("open: a b")).toBeTruthy();
    expect(screen.getByText("param: a b")).toBeTruthy();
    expect(document.title).toBe("Records · Eolent");
    expect(screen.getByRole("link", { name: "Records" }).getAttribute("aria-current")).toBe("page");
  });

  it("navigates to the address of a record and back to the list, and keeps what the user typed on the page", () => {
    const navigated: string[] = [];
    const view = recordsShell("/records", (path) => navigated.push(path));
    fireEvent.change(screen.getByLabelText("filter"), { target: { value: "acme" } });
    fireEvent.click(screen.getByRole("link", { name: "open a b" }));
    expect(navigated).toEqual(["/records/a%20b"]);
    view.at("/records/a%20b");
    expect(screen.getByLabelText<HTMLInputElement>("filter").value).toBe("acme");
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(navigated).toEqual(["/records/a%20b", "/records"]);
  });

  it("clears a shown error when another record of the same page opens", () => {
    let fail = true;
    function Flaky(): React.ReactNode {
      if (fail) {
        throw new Error("boom");
      }
      return <p>fine</p>;
    }
    const r = createModuleRegistry<ComponentType>();
    r.register({
      name: "Flaky",
      routes: [
        { id: "flaky.list", path: "/flaky", component: Flaky },
        { id: "flaky.one", path: "/flaky/:id", component: Flaky },
      ],
    });
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    const element = (path: string) => (
      <I18nProvider translator={translator}>
        <Shell registry={r} access={reader} path={path} onNavigate={() => undefined} title="Eolent" />
      </I18nProvider>
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const view = render(element("/flaky/1"));
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    fail = false;
    view.rerender(element("/flaky/2"));
    expect(screen.getByText("fine")).toBeTruthy();
  });

  it("leaves a record link outside a shell to the browser: a plain link whose click is not held", () => {
    render(
      <RecordLink base="/tickets" id="t1">
        ticket one
      </RecordLink>,
    );
    const link = screen.getByRole("link", { name: "ticket one" });
    expect(link.getAttribute("href")).toBe("/tickets/t1");
    // fireEvent answers false when a handler called preventDefault.
    expect(fireEvent.click(link)).toBe(true);
  });

  it("moves to a record of another page without this page's query string when the link has no onSelect", () => {
    const navigated: string[] = [];
    function Other(): React.ReactNode {
      return (
        <RecordLink base="/tickets" id="t1">
          ticket one
        </RecordLink>
      );
    }
    const r = createModuleRegistry<ComponentType>();
    r.register({ name: "Other", routes: [{ id: "other.list", path: "/other", component: Other }] });
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    render(
      <I18nProvider translator={translator}>
        <Shell
          registry={r}
          access={reader}
          path="/other"
          search="?q=x"
          onNavigate={(path) => navigated.push(path)}
          title="Eolent"
        />
      </I18nProvider>,
    );
    const link = screen.getByRole("link", { name: "ticket one" });
    expect(link.getAttribute("href")).toBe("/tickets/t1");
    fireEvent.click(link);
    expect(navigated).toEqual(["/tickets/t1"]);
  });

  it("leaves a click with a modifier to the browser (open in a new tab)", () => {
    const navigated: string[] = [];
    recordsShell("/records", (path) => navigated.push(path));
    const link = screen.getByRole("link", { name: "open a b" });
    expect(link.getAttribute("href")).toBe("/records/a%20b");
    fireEvent.click(link, { ctrlKey: true });
    expect(navigated).toEqual([]);
  });
});

function Filtered(): React.ReactNode {
  const [{ q, status }, update] = useSearchState({ q: "", status: "active" });
  const [id, select] = useSelectedRecord("/filtered");
  // A second set of filters on the same page, as a grid next to a search box.
  const [, updateSort] = useSearchState({ sort: "" });
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          update({ q: "" });
          updateSort({ sort: "" });
        }}
      >
        clear both sets
      </button>
      <input
        aria-label="q"
        value={q}
        onChange={(event) => {
          update({ q: event.target.value });
        }}
      />
      <button
        type="button"
        onClick={() => {
          update({ q: "acme", status: "deactivated" });
        }}
      >
        both
      </button>
      <button
        type="button"
        onClick={() => {
          update({ q: "", status: "active" });
        }}
      >
        clear
      </button>
      <button
        type="button"
        onClick={() => {
          select("7");
        }}
      >
        open 7
      </button>
      <p>
        q={q} status={status} open={id ?? "none"}
      </p>
    </div>
  );
}

function filteredShell(path: string, search: string | undefined, onNavigate: (...args: unknown[]) => void) {
  const r = createModuleRegistry<ComponentType>();
  r.register({
    name: "Filtered",
    routes: [
      { id: "filtered.list", path: "/filtered", component: Filtered },
      { id: "filtered.one", path: "/filtered/:id", component: Filtered },
    ],
  });
  const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
  const element = (p: string, q: string | undefined) => (
    <I18nProvider translator={translator}>
      <Shell registry={r} access={reader} path={p} search={q} onNavigate={onNavigate} title="Eolent" />
    </I18nProvider>
  );
  const view = render(element(path, search));
  return {
    ...view,
    at: (p: string, q: string | undefined) => {
      view.rerender(element(p, q));
    },
  };
}

describe("filters in the address", () => {
  it("reads the filters from the query string, with the default for what is missing", () => {
    filteredShell("/filtered", "?q=acme", () => undefined);
    expect(screen.getByText("q=acme status=active open=none")).toBeTruthy();
  });

  it("keeps one change of another set of filters on the same page when both change in one event", () => {
    const moves: unknown[][] = [];
    filteredShell("/filtered", "?q=acme&sort=name", (...args) => moves.push(args));
    fireEvent.click(screen.getByRole("button", { name: "clear both sets" }));
    // The second call starts from what the first left, not from the address both read: nothing of the first is put back.
    expect(moves.at(-1)).toEqual(["/filtered", { replace: true }]);
  });

  it("changes several filters in one move, replacing the history entry, and leaves a default value out of the address", () => {
    const moves: unknown[][] = [];
    const view = filteredShell("/filtered", "", (...args) => moves.push(args));
    fireEvent.click(screen.getByRole("button", { name: "both" }));
    expect(moves).toEqual([["/filtered?q=acme&status=deactivated", { replace: true }]]);
    view.at("/filtered", "?q=acme&status=deactivated");
    expect(screen.getByText("q=acme status=deactivated open=none")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(moves[1]).toEqual(["/filtered", { replace: true }]);
  });

  it("keeps the filters while a record opens", () => {
    const moves: unknown[][] = [];
    filteredShell("/filtered", "?q=acme", (...args) => moves.push(args));
    fireEvent.click(screen.getByRole("button", { name: "open 7" }));
    expect(moves).toEqual([["/filtered/7?q=acme"]]);
  });

  it("keeps the filters as plain state when the host gives no query string", () => {
    const moves: unknown[][] = [];
    filteredShell("/filtered", undefined, (...args) => moves.push(args));
    fireEvent.change(screen.getByLabelText("q"), { target: { value: "x" } });
    expect(screen.getByText("q=x status=active open=none")).toBeTruthy();
    expect(moves).toEqual([]);
  });
});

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

describe("unsaved changes", () => {
  function editingShell(onNavigate: (...args: unknown[]) => void) {
    const r = createModuleRegistry<ComponentType>();
    r.register({
      name: "Editing",
      routes: [
        { id: "editing.page", path: "/editing", component: Editing },
        { id: "editing.other", path: "/other", component: () => <p>other</p> },
      ],
      menu: [
        { id: "editing.menu", label: "editing.menu", route: "editing.page" },
        { id: "editing.menu.other", label: "editing.other", route: "editing.other" },
      ],
    });
    const translator = createTranslator({
      culture: "en",
      messages: { "editing.menu": "Editing", "editing.other": "Other" },
      fallback: shellMessages,
    });
    return render(
      <I18nProvider translator={translator}>
        <Shell registry={r} access={reader} path="/editing" onNavigate={onNavigate} title="Eolent" />
      </I18nProvider>,
    );
  }

  it("moves at once while nothing is unsaved", () => {
    const moves: unknown[][] = [];
    editingShell((...args) => moves.push(args));
    fireEvent.click(screen.getByRole("link", { name: "Other" }));
    expect(moves).toEqual([["/other"]]);
  });

  it("asks before leaving a page with unsaved input; staying keeps the page, leaving moves", () => {
    const moves: unknown[][] = [];
    editingShell((...args) => moves.push(args));
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("link", { name: "Other" }));
    expect(moves).toEqual([]);
    expect(screen.getByRole("dialog", { name: "Leave without saving?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stay" }));
    expect(moves).toEqual([]);
    fireEvent.click(screen.getByRole("link", { name: "Other" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(moves).toEqual([["/other"]]);
  });

  it("does not ask once the input is put back", () => {
    const moves: unknown[][] = [];
    editingShell((...args) => moves.push(args));
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("link", { name: "Other" }));
    expect(moves).toEqual([["/other"]]);
  });

  it("asks the browser before the tab is closed", () => {
    editingShell(() => undefined);
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "x" } });
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});

function DateText(props: { readonly value: string | null }): React.ReactNode {
  return <p>{useDate()(props.value)}</p>;
}

describe("useDate", () => {
  const show = (culture: string, value: string | null) => {
    const translator = createTranslator({ culture, messages: {}, fallback: shellMessages });
    return render(
      <I18nProvider translator={translator}>
        <DateText value={value} />
      </I18nProvider>,
    );
  };

  it("writes a calendar date for the culture and keeps the day whatever the time zone", () => {
    show("en", "2026-11-25");
    expect(screen.getByText("Nov 25, 2026")).toBeTruthy();
    cleanup();
    show("cs", "2026-11-05");
    expect(screen.getByText("5. 11. 2026")).toBeTruthy();
  });

  it("answers nothing for no date and the text itself for what is not a date", () => {
    const { container } = show("en", null);
    expect(container.textContent).toBe("");
    cleanup();
    show("en", "tomorrow");
    expect(screen.getByText("tomorrow")).toBeTruthy();
  });
});

describe("menu groups", () => {
  const grouped = () => {
    const r = createModuleRegistry<ComponentType>();
    r.register({
      name: "Shop",
      routes: [
        { id: "shop.a", path: "/a", component: Widgets },
        { id: "shop.b", path: "/b", component: Widgets },
        { id: "shop.c", path: "/c", component: Widgets },
        { id: "shop.d", path: "/d", component: Widgets },
      ],
      menu: [
        { id: "shop.menu.a", label: "shop.a", route: "shop.a", order: 1, group: "sales" },
        { id: "shop.menu.b", label: "shop.b", route: "shop.b", order: 2, group: "settings" },
        { id: "shop.menu.c", label: "shop.c", route: "shop.c", order: 3, group: "sales" },
        { id: "shop.menu.d", label: "shop.d", route: "shop.d", order: 4 },
      ],
    });
    const translator = createTranslator({
      culture: "en",
      messages: { "shop.a": "A", "shop.b": "B", "shop.c": "C", "shop.d": "D" },
      fallback: shellMessages,
    });
    return render(
      <I18nProvider translator={translator}>
        <Shell registry={r} access={reader} path="/a" onNavigate={() => undefined} title="Eolent" />
      </I18nProvider>,
    );
  };

  it("lists the entries without a group first, then each group with its heading in the order of its first entry", () => {
    grouped();
    const nav = screen.getByRole("navigation", { name: "Main menu" });
    expect(Array.from(nav.querySelectorAll("a, p")).map((node) => node.textContent)).toEqual([
      "D",
      "Sales",
      "A",
      "C",
      "Settings",
      "B",
    ]);
    expect(screen.getByRole("group", { name: "Sales" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Settings" })).toBeTruthy();
  });
});

function Notifier(props: {
  readonly message: string;
  readonly undo?: (() => void) | undefined;
}): React.ReactNode {
  const toasts = useToast();
  const { undo } = props;
  return (
    <button
      type="button"
      onClick={() => {
        toasts.notify(
          props.message,
          "success",
          undo === undefined ? undefined : { label: "Undo", run: undo },
        );
      }}
    >
      tell
    </button>
  );
}

describe("toasts", () => {
  const withProvider = (message: string, undo?: () => void) => {
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    return render(
      <I18nProvider translator={translator}>
        <ToastProvider>
          <Notifier message={message} undo={undo} />
        </ToastProvider>
      </I18nProvider>,
    );
  };

  it("shows a message in a live region, closes it on request and by itself", () => {
    vi.useFakeTimers();
    try {
      withProvider("Saved");
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
      expect(screen.getByText("Saved")).toBeTruthy();
      expect(screen.getByText("Saved").closest("[aria-live]")?.getAttribute("aria-live")).toBe("polite");
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByText("Saved")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
      act(() => {
        vi.advanceTimersByTime(toastDuration);
      });
      expect(screen.queryByText("Saved")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("offers an action that runs once and closes the message, and keeps such a message longer", () => {
    vi.useFakeTimers();
    try {
      const undo = vi.fn();
      withProvider("Removed", undo);
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
      act(() => {
        vi.advanceTimersByTime(toastDuration);
      });
      expect(screen.getByText("Removed")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(undo).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Removed")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
      act(() => {
        vi.advanceTimersByTime(toastActionDuration);
      });
      expect(screen.queryByText("Removed")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the last three messages", () => {
    withProvider("One");
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
    }
    expect(screen.getAllByText("One")).toHaveLength(3);
  });

  it("does nothing outside a shell", () => {
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    render(
      <I18nProvider translator={translator}>
        <Notifier message="x" />
      </I18nProvider>,
    );
    expect(() => {
      fireEvent.click(screen.getByRole("button", { name: "tell" }));
    }).not.toThrow();
    expect(screen.queryByText("x")).toBeNull();
  });
});

describe("the go-to palette", () => {
  const open = (navigated: string[] = []) => {
    shell("/widgets", reader, (path) => navigated.push(path));
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    return screen.getByRole("combobox", { name: "Type the name of a page" });
  };

  it("opens with Ctrl K, lists the pages the caller may open, and narrows as the user types", () => {
    const box = open();
    // The admin page is not in the menu of a reader, so it is not in the palette either.
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Widgets"]);
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No page matches.")).toBeTruthy();
  });

  it("goes to the page of the entry with Enter, or with a click, and finds a name without its accents", () => {
    const navigated: string[] = [];
    const box = open(navigated);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(navigated).toEqual(["/widgets"]);
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    fireEvent.change(screen.getByRole("combobox", { name: "Type the name of a page" }), {
      target: { value: "WIDGÉTS" },
    });
    fireEvent.click(screen.getByRole("option", { name: "Widgets" }));
    expect(navigated).toEqual(["/widgets", "/widgets"]);
  });

  it("moves with the arrow keys and opens from the header button", () => {
    shell("/widgets");
    fireEvent.click(screen.getByRole("button", { name: /Go to/ }));
    const box = screen.getByRole("combobox", { name: "Type the name of a page" });
    expect(box.getAttribute("aria-activedescendant")).toContain("widgets.menu");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Widgets" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("the go-to palette with record searches", () => {
  const found = [
    { id: "c1", label: "Acme Ltd", detail: "12345678", path: "/widgets/c1" },
    { id: "c2", label: "Acme Holding", path: "/widgets/c2" },
  ];
  const widgetSearch = (find: RecordSearch): SearchDefinition => ({
    id: "widgets.search.widgets",
    label: "widgets.search.widgets",
    permission: "Widgets.Widgets.Read",
    useSearch: () => find,
  });
  const open = (find: RecordSearch, navigated: string[] = []) => {
    shell("/widgets", reader, (path) => navigated.push(path), [widgetSearch(find)]);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    return screen.getByRole("combobox", { name: "Type the name of a page or a record" });
  };

  it("searches after two characters and lists the records after the pages, with their kind and detail", async () => {
    const find = vi.fn<RecordSearch>(() => Promise.resolve(found));
    const box = open(find);
    fireEvent.change(box, { target: { value: "a" } });
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(find).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "acme" } });
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Acme Ltd12345678widgets.search.widgets",
      "Acme Holdingwidgets.search.widgets",
    ]);
    expect(find).toHaveBeenCalledTimes(1);
    expect(find.mock.calls[0]?.[0]).toBe("acme");
  });

  it("goes to the record that is chosen", async () => {
    const navigated: string[] = [];
    const box = open(() => Promise.resolve(found), navigated);
    fireEvent.change(box, { target: { value: "acme" } });
    fireEvent.click(await screen.findByRole("option", { name: /Acme Holding/ }));
    expect(navigated).toEqual(["/widgets/c2"]);
  });

  it("stops the request the user typed past, and says when a search failed", async () => {
    const signals: AbortSignal[] = [];
    const find: RecordSearch = (_query, signal) => {
      signals.push(signal);
      return new Promise(() => undefined);
    };
    const box = open(find);
    fireEvent.change(box, { target: { value: "ac" } });
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.getByText("Searching…")).toBeTruthy();
    fireEvent.change(box, { target: { value: "acm" } });
    expect(signals[0]?.aborted).toBe(true);
    cleanup();
    const failing = open(() => Promise.reject(new Error("down")));
    fireEvent.change(failing, { target: { value: "acme" } });
    expect(await screen.findByText("Some records could not be searched.")).toBeTruthy();
  });

  it("offers no search to a caller who may not use it", () => {
    const find = vi.fn<RecordSearch>(() => Promise.resolve(found));
    const denied = createAccess({ tenantId: "t", permissions: [], features: {} });
    shell("/widgets", denied, () => undefined, [widgetSearch(find)]);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.getByRole("combobox", { name: "Type the name of a page" })).toBeTruthy();
  });
});

function Creatable(): React.ReactNode {
  const [open, setOpen] = useState(false);
  useCreateRequest(() => {
    setOpen(true);
  });
  return <p>{open ? "dialog open" : "dialog closed"}</p>;
}

describe("the + Create menu", () => {
  const creatable = () => {
    const r = createModuleRegistry<ComponentType>();
    r.register({
      name: "Widgets",
      routes: [
        { id: "widgets.list", path: "/widgets", component: Creatable, permission: "Widgets.Widgets.Read" },
      ],
      create: [
        {
          id: "widgets.create",
          label: "widgets.new",
          route: "widgets.list",
          permission: "Widgets.Widgets.Create",
        },
      ],
    });
    return r;
  };
  const view = (access: Access, path: string, search: string | undefined, moves: unknown[][]) => {
    const translator = createTranslator({
      culture: "en",
      messages: { "widgets.new": "New widget" },
      fallback: shellMessages,
    });
    return render(
      <I18nProvider translator={translator}>
        <Shell
          registry={creatable()}
          access={access}
          path={path}
          search={search}
          onNavigate={(...args) => moves.push(args)}
          title="Eolent"
        />
      </I18nProvider>,
    );
  };
  const creator = createAccess({
    tenantId: "t",
    permissions: ["Widgets.Widgets.Read", "Widgets.Widgets.Create"],
    features: {},
  });

  it("lists what the caller may create and goes to the list page with the request to open its dialog", () => {
    const moves: unknown[][] = [];
    view(creator, "/widgets", "", moves);
    fireEvent.click(screen.getByRole("button", { name: "+ Create" }));
    fireEvent.click(screen.getByRole("option", { name: "New widget" }));
    expect(moves).toEqual([["/widgets?new=1"]]);
  });

  it("works for a host that gives no query string: the shell remembers which page is to open its dialog", () => {
    const moves: unknown[][] = [];
    view(creator, "/widgets", undefined, moves);
    expect(screen.getByText("dialog closed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ Create" }));
    fireEvent.click(screen.getByRole("option", { name: "New widget" }));
    expect(moves).toEqual([["/widgets"]]);
    expect(screen.getByText("dialog open")).toBeTruthy();
  });

  it("has no button for a caller who may create nothing", () => {
    view(reader, "/widgets", "", []);
    expect(screen.queryByRole("button", { name: "+ Create" })).toBeNull();
  });

  it("opens the dialog of the page once and takes the request out of the address", () => {
    const moves: unknown[][] = [];
    view(creator, "/widgets", "?new=1", moves);
    expect(screen.getByText("dialog open")).toBeTruthy();
    expect(moves).toEqual([["/widgets", { replace: true }]]);
  });

  it("does not open the dialog without the request", () => {
    view(creator, "/widgets", "", []);
    expect(screen.getByText("dialog closed")).toBeTruthy();
  });
});

describe("translator", () => {
  it("formats ICU messages with plurals and arguments, falls back and shows a missing key", () => {
    const missing: string[] = [];
    const { t } = createTranslator({
      culture: "en",
      messages: {
        items: "{count, plural, one {# item} other {# items}}",
        hello: "Hello, {name}",
        bad: "{unclosed",
      },
      fallback: { only: "fallback text" },
      onMissing: (key) => missing.push(key),
    });
    expect(t("items", { count: 1 })).toBe("1 item");
    expect(t("items", { count: 3 })).toBe("3 items");
    expect(t("hello", { name: "Una" })).toBe("Hello, Una");
    expect(t("hello")).toBe("Hello, {name}");
    expect(t("bad")).toBe("{unclosed");
    expect(t("only")).toBe("fallback text");
    expect(t("nothing")).toBe("nothing");
    expect(t("nothing")).toBe("nothing");
    expect(missing).toEqual(["nothing"]);
  });

  it("refuses a culture that is not a language tag, and reports a message that is not ICU once", () => {
    expect(() => createTranslator({ culture: "not a culture", messages: {} })).toThrow(RangeError);
    expect(() => parseResources({ culture: "not a culture", messages: {} })).toThrow(ResourcesFormatError);
    const invalid: string[] = [];
    const { t } = createTranslator({
      culture: "en",
      messages: { bad: "{unclosed" },
      onInvalid: (key) => invalid.push(key),
    });
    expect(t("bad")).toBe("{unclosed");
    expect(t("bad")).toBe("{unclosed");
    expect(invalid).toEqual(["bad"]);
  });

  it("finds only own messages, never members of Object.prototype", () => {
    const { t } = createTranslator({ culture: "en", messages: {}, fallback: {} });
    for (const key of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      expect(t(key)).toBe(key);
    }
  });

  it("uses the culture's plural rules", () => {
    const { t } = createTranslator({
      culture: "cs",
      messages: {
        items: "{count, plural, one {# položka} few {# položky} many {# položky} other {# položek}}",
      },
    });
    expect(t("items", { count: 1 })).toBe("1 položka");
    expect(t("items", { count: 3 })).toBe("3 položky");
    expect(t("items", { count: 5 })).toBe("5 položek");
  });

  it("parses the resources body and refuses other shapes", async () => {
    expect(parseResources({ culture: "cs", messages: { a: "b" } }).culture).toBe("cs");
    for (const body of [
      null,
      {},
      { culture: "cs" },
      { culture: "cs", messages: [] },
      { culture: "cs", messages: { a: 1 } },
    ]) {
      expect(() => parseResources(body)).toThrow(ResourcesFormatError);
    }
    const translator = await loadTranslator(
      () => Promise.resolve({ culture: "cs", messages: { "shell.signOut": "Odhlásit" } }),
      "cs-CZ",
    );
    expect(translator.culture).toBe("cs");
    expect(translator.t("shell.signOut")).toBe("Odhlásit");
    expect(translator.t("shell.loading")).toBe("Loading…");
  });
});

describe("shell", () => {
  it("shows the menu the caller may see, the user and the current page", () => {
    shell("/widgets");
    expect(screen.getByText("widgets page")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Widgets" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
    // At the top of the drawer, which shows on phones only; the header has the person's menu, closed until it is asked for.
    expect(screen.getAllByText("Signed in as Una")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Account menu: Una" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("shows the tenant's name beside the title when the access has one", () => {
    shell("/widgets", readerOfAcme);
    expect(screen.getByRole("banner").textContent).toContain("Acme");
  });

  it("shows no tenant line in the person's menu in a single-tenant deployment, and shows it in multi", () => {
    const open = (access: Access) => {
      const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
      render(
        <I18nProvider translator={translator}>
          <Shell
            registry={registry()}
            access={access}
            path="/widgets"
            onNavigate={() => undefined}
            title="Eolent"
            user={{ subject: "u1", name: "Una Novak" }}
            onSignOut={() => undefined}
          />
        </I18nProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Account menu: Una Novak" }));
      return screen.getByRole("group", { name: "Account menu: Una Novak" });
    };
    const base = { tenantId: "t", tenantName: "Acme", permissions: ["Widgets.Widgets.Read"], features: {} };
    const single = open(createAccess({ ...base, tenancy: "single" }));
    expect(within(single).queryByText(/Tenant:/)).toBeNull();
    cleanup();
    expect(within(open(createAccess({ ...base, tenancy: "multi" }))).getByText("Tenant: Acme")).toBeTruthy();
  });

  it("shows no tenant name in a single-tenant deployment", () => {
    shell(
      "/widgets",
      createAccess({
        ...{ tenantId: "t", tenantName: "Acme", permissions: ["Widgets.Widgets.Read"], features: {} },
        tenancy: "single",
      }),
    );
    expect(screen.getByRole("banner").textContent).not.toContain("Acme");
  });

  it("navigates through the application's router on a plain click only", () => {
    const onNavigate = vi.fn();
    shell("/widgets", reader, onNavigate);
    fireEvent.click(screen.getByRole("link", { name: "Widgets" }), { ctrlKey: true });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Widgets" }));
    expect(onNavigate).toHaveBeenCalledWith("/widgets");
  });

  it("shows not found, no access and loading", () => {
    shell("/nowhere");
    expect(screen.getByText("Page not found")).toBeTruthy();
    expect(screen.getByText("There is nothing at /nowhere.")).toBeTruthy();
    cleanup();
    shell("/admin");
    expect(screen.getByText("No access")).toBeTruthy();
    expect(screen.queryByText("widgets page")).toBeNull();
    cleanup();
    shell("/widgets", null);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(screen.queryByText("widgets page")).toBeNull();
  });

  it("shows an API error of a page as problem details with the trace id, without crashing the shell", () => {
    const error = console.error;
    console.error = () => undefined;
    try {
      shell("/boom");
    } finally {
      console.error = error;
    }
    expect(screen.getByText("Conflict")).toBeTruthy();
    expect(screen.getByText("The widget changed.")).toBeTruthy();
    expect(screen.getByText("Reference: trace-1")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Widgets" })).toBeTruthy();
  });
});

describe("error boundary", () => {
  it("hides the message of an unexpected error and can try again", () => {
    let fail = true;
    function Flaky(): React.ReactNode {
      if (fail) {
        throw new Error("secret internals");
      }
      return <p>recovered</p>;
    }
    const onError = vi.fn();
    const error = console.error;
    console.error = () => undefined;
    try {
      render(
        <ErrorBoundary onError={onError}>
          <Flaky />
        </ErrorBoundary>,
      );
    } finally {
      console.error = error;
    }
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.queryByText(/secret internals/)).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("recovered")).toBeTruthy();
  });

  it("keeps the error while the reset key stays and renders the children again for a new key", () => {
    let fail = true;
    function Flaky(): React.ReactNode {
      if (fail) {
        throw new Error("secret internals");
      }
      return <p>recovered</p>;
    }
    const error = console.error;
    console.error = () => undefined;
    let view: ReturnType<typeof render>;
    try {
      view = render(
        <ErrorBoundary resetKey="/a">
          <Flaky />
        </ErrorBoundary>,
      );
    } finally {
      console.error = error;
    }
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    fail = false;
    view.rerender(
      <ErrorBoundary resetKey="/a">
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    view.rerender(
      <ErrorBoundary resetKey="/b">
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByText("recovered")).toBeTruthy();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });

  it("problem alert hides the made-up problem of a response that was not an Eolent error, and an empty trace id", () => {
    render(
      <ProblemAlert
        problem={{
          type: "t",
          title: "The response was not an Eolent error",
          status: 502,
          code: "Eolent.Unexpected",
          traceId: "",
          detail: "<html>proxy at 10.0.0.7</html>",
        }}
      />,
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.queryByText(/proxy/)).toBeNull();
    expect(screen.queryByText(/Reference/)).toBeNull();
  });

  it("problem alert omits the detail when there is none", () => {
    render(
      <ProblemAlert
        problem={{ type: "t", title: "Not found", status: 404, code: "Eolent.NotFound", traceId: "x" }}
      />,
    );
    expect(screen.getByText("Not found")).toBeTruthy();
    expect(screen.getByText("Reference: x")).toBeTruthy();
  });
});

describe("the current menu entry", () => {
  function navShell(path: string) {
    const r = createModuleRegistry<ComponentType>();
    const page = () => <p>page</p>;
    r.register({
      name: "Flows",
      routes: [
        { id: "flows.home", path: "/flows", component: page },
        { id: "flows.delegations", path: "/flows/delegations", component: page },
        { id: "flows.rules", path: "/flows/rules", component: page },
        { id: "flows.rule", path: "/flows/rules/:id", component: page },
        { id: "flows.settings", path: "/flows/settings/advanced", component: page },
        { id: "flows.lonely", path: "/other/deep/page", component: page },
      ],
      menu: [
        { id: "flows.m1", label: "m.home", route: "flows.home" },
        { id: "flows.m2", label: "m.delegations", route: "flows.delegations" },
        { id: "flows.m3", label: "m.rules", route: "flows.rules" },
      ],
    });
    const translator = createTranslator({
      culture: "en",
      messages: { "m.home": "Home", "m.delegations": "Delegations", "m.rules": "Rules" },
      fallback: shellMessages,
    });
    render(
      <I18nProvider translator={translator}>
        <Shell registry={r} access={reader} path={path} onNavigate={() => undefined} title="Eolent" />
      </I18nProvider>,
    );
    return (name: string) => screen.getByRole("link", { name }).getAttribute("aria-current") === "page";
  }

  it("marks the parent entry on its own page", () => {
    const isCurrent = navShell("/flows");
    expect([isCurrent("Home"), isCurrent("Delegations"), isCurrent("Rules")]).toEqual([true, false, false]);
  });

  it("does not mark the parent entry on the page of a more specific entry", () => {
    const isCurrent = navShell("/flows/delegations");
    expect([isCurrent("Home"), isCurrent("Delegations"), isCurrent("Rules")]).toEqual([false, true, false]);
  });

  it("marks the most specific entry for a record under it, not its parent", () => {
    const isCurrent = navShell("/flows/rules/42");
    expect([isCurrent("Home"), isCurrent("Delegations"), isCurrent("Rules")]).toEqual([false, false, true]);
  });

  it("keeps the parent entry current on a nested route that has no entry of its own", () => {
    const isCurrent = navShell("/flows/settings/advanced");
    expect([isCurrent("Home"), isCurrent("Delegations"), isCurrent("Rules")]).toEqual([true, false, false]);
  });

  it("does not take a path that only starts with the same letters for a child", () => {
    const isCurrent = navShell("/flowsx");
    expect([isCurrent("Home"), isCurrent("Delegations"), isCurrent("Rules")]).toEqual([false, false, false]);
  });
});
