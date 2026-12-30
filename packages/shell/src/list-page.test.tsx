// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createContext, use, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { ApiError } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import type { GridColumn } from "@eolent/ui";
import { I18nProvider } from "./i18n.tsx";
import { ListPage } from "./list-page.tsx";
import type { ListQuery } from "./list-page.tsx";
import { RecordLink } from "./router.tsx";
import { Shell } from "./shell.tsx";
import { createTranslator, shellMessages, shellMessagesCs } from "./translator.ts";

afterEach(cleanup);

interface Thing {
  readonly id: string;
  readonly name: string;
  readonly state: string;
}

type Query = ListQuery<"name", "state">;

const alpha: Thing = { id: "a1", name: "Alpha", state: "open" };
const beta: Thing = { id: "b2", name: "Beta", state: "closed" };
const things: readonly Thing[] = [alpha, beta];

interface Harness {
  readonly queries: Query[];
  /** Things made by the page's dialog, listed after the others. */
  readonly added: Thing[];
  /** Gives the page `externalChanges`. */
  externalChanges?: boolean;
  /** The answer of the next calls; a function of the query. */
  answer: (query: Query) => Promise<{ items: readonly Thing[]; nextCursor: string | null }>;
}

function makeHarness(): Harness {
  const harness: Harness = {
    queries: [],
    added: [],
    answer: (query) =>
      Promise.resolve({
        items: [...things, ...harness.added].filter(
          (thing) =>
            (query.q === undefined || thing.name.toLowerCase().includes(query.q.toLowerCase())) &&
            (query.filter.state === undefined || thing.state === query.filter.state),
        ),
        nextCursor: null,
      }),
  };
  return harness;
}

const gamma: Thing = { id: "g3", name: "Gamma", state: "open" };

// Defined once, so its identity is stable, as a screen keeps it with useCallback.
const columns = (open: (id: string) => void): readonly GridColumn<Thing>[] => [
  {
    id: "name",
    header: "Name",
    sortable: true,
    cell: (thing) => (
      <RecordLink
        base="/things"
        id={thing.id}
        onSelect={() => {
          open(thing.id);
        }}
      >
        {thing.name}
      </RecordLink>
    ),
  },
  {
    id: "state",
    header: "State",
    filter: {
      kind: "select",
      options: [
        { value: "open", label: "Open" },
        { value: "closed", label: "Closed" },
      ],
    },
    cell: (thing) => thing.state,
  },
];

function Things(props: { readonly harness: Harness }): ReactNode {
  const { harness } = props;
  return (
    <ListPage<Thing, "name", "state">
      title="Things"
      description="Everything there is."
      {...(harness.externalChanges === true ? { externalChanges: true } : {})}
      sortable={["name"]}
      filterable={["state"]}
      searchable
      base="/things"
      load={(query) => {
        harness.queries.push(query);
        return harness.answer(query);
      }}
      columns={columns}
      getRowId={(thing) => thing.id}
      empty={{ none: "No things yet." }}
      actions={(controls) => (
        <>
          <button type="button">Refresh now</button>
          <button
            type="button"
            onClick={() => {
              // As a collection action does after its success: the list is loaded again.
              harness.added.push(gamma);
              controls.reload();
            }}
          >
            Sync everything
          </button>
        </>
      )}
      gridLabels={{ any: "Every state" }}
      dialogs={(controls) => (
        <button
          type="button"
          onClick={() => {
            // As a create dialog does: the new record is in the list and open.
            harness.added.push(gamma);
            controls.reload();
            controls.setSelected(gamma.id);
          }}
        >
          Make Gamma
        </button>
      )}
      detail={(id, close) => (
        <section aria-label="Open thing">
          <h2>Thing {id}</h2>
          <button type="button" onClick={close}>
            Close
          </button>
        </section>
      )}
    />
  );
}

// The route's page reads the test's harness from a context, so the component is defined once at the top level.
const HarnessContext = createContext<Harness | undefined>(undefined);

function ThingsRoute(): ReactNode {
  const harness = use(HarnessContext);
  if (harness === undefined) {
    throw new Error("No harness");
  }
  return <Things harness={harness} />;
}

/** A shell whose address follows its own moves, like an application's router. */
function App(props: {
  readonly harness: Harness;
  readonly moves: string[];
  readonly start?: string;
  readonly culture?: "cs";
}): ReactNode {
  const [address, setAddress] = useState(props.start ?? "/things");
  const [path, search = ""] = address.split("?");
  // Made once: a new page component on every render would mount the page afresh.
  const [registry] = useState(() => {
    const made = createModuleRegistry<ComponentType>();
    made.register({
      name: "Things",
      routes: [
        { id: "things.list", path: "/things", component: ThingsRoute },
        { id: "things.one", path: "/things/:id", component: ThingsRoute },
      ],
    });
    return made;
  });
  const translator = createTranslator({
    culture: props.culture ?? "en",
    messages: {},
    fallback: props.culture === "cs" ? { ...shellMessages, ...shellMessagesCs } : shellMessages,
  });
  return (
    <HarnessContext value={props.harness}>
      <I18nProvider translator={translator}>
        <Shell
          registry={registry}
          access={createAccess({ tenantId: "t", permissions: [], features: {} })}
          path={path ?? "/things"}
          search={search === "" ? "" : `?${search}`}
          onNavigate={(to) => {
            props.moves.push(to);
            setAddress(to);
          }}
          title="Eolent"
        />
      </I18nProvider>
    </HarnessContext>
  );
}

describe("ListPage", () => {
  it("says that changes of the other application are not shown, only when externalChanges is set", async () => {
    const notice = "Changes made in the other application are not shown until the list is loaded again.";
    render(<App harness={makeHarness()} moves={[]} />);
    await screen.findByText("Alpha");
    expect(screen.queryByText(notice)).toBeNull();
    cleanup();
    render(<App harness={{ ...makeHarness(), externalChanges: true }} moves={[]} />);
    expect(await screen.findByText(notice)).toBeTruthy();
  });

  it("lays the page out: the title with its actions, the description, the search box and the grid", async () => {
    render(<App harness={makeHarness()} moves={[]} />);
    expect(screen.getByRole("heading", { level: 1, name: "Things" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh now" })).toBeTruthy();
    expect(screen.getByText("Everything there is.")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Search" })).toBeTruthy();
    expect(await screen.findByText("Alpha")).toBeTruthy();
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("searches as the user types, after a pause, and keeps q in the address", async () => {
    const harness = makeHarness();
    const moves: string[] = [];
    render(<App harness={harness} moves={moves} />);
    await screen.findByText("Beta");
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "alp" } });
    // Nothing is sent while the user is still typing.
    expect(moves).toEqual([]);
    await waitFor(() => {
      expect(moves).toEqual(["/things?q=alp"]);
    });
    await waitFor(() => {
      expect(screen.queryByText("Beta")).toBeNull();
    });
    expect(harness.queries.at(-1)?.q).toBe("alp");
    // A search is a filter: Clear filters empties the box and the address.
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(moves.at(-1)).toBe("/things");
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Search" }).value).toBe("");
  });

  it("drops a search typed but not yet sent when Clear filters is pressed", async () => {
    const moves: string[] = [];
    render(<App harness={makeHarness()} moves={moves} start="/things?filter[state]=open" />);
    await screen.findByText("Alpha");
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "bet" } });
    // Cleared before the pause ends: the typed text must not come back.
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(moves).toEqual(["/things"]);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Search" }).value).toBe("");
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(moves).toEqual(["/things"]);
  });

  it("gives load the sort and the filters of the address, as the API names them", async () => {
    const harness = makeHarness();
    render(<App harness={harness} moves={[]} start="/things?sort=-name&filter[state]=closed" />);
    expect(await screen.findByText("Beta")).toBeTruthy();
    expect(screen.queryByText("Alpha")).toBeNull();
    expect(harness.queries.at(-1)).toEqual({ sort: ["-name"], filter: { state: "closed" } });
  });

  it("says nothing is there yet without a filter, and that nothing matches with one", async () => {
    const harness = makeHarness();
    harness.answer = () => Promise.resolve({ items: [], nextCursor: null });
    render(<App harness={harness} moves={[]} />);
    expect(await screen.findByText("No things yet.")).toBeTruthy();
    cleanup();
    render(<App harness={harness} moves={[]} start="/things?q=zzz" />);
    expect(await screen.findByText("Nothing matches these filters.")).toBeTruthy();
  });

  it("shows a failed page as the problem of the list, with Try again", async () => {
    const harness = makeHarness();
    const working = harness.answer;
    harness.answer = () =>
      Promise.reject(
        new ApiError({
          type: "about:blank",
          title: "The list is not available",
          status: 503,
          code: "Things.Unavailable",
          traceId: "trace-1",
        }),
      );
    render(<App harness={harness} moves={[]} />);
    expect(await screen.findByText("The list is not available")).toBeTruthy();
    harness.answer = working;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Alpha")).toBeTruthy();
  });

  it("opens a record under the list at its own address, and closes it", async () => {
    const moves: string[] = [];
    render(<App harness={makeHarness()} moves={moves} />);
    fireEvent.click(await screen.findByRole("link", { name: "Beta" }));
    expect(moves.at(-1)).toBe("/things/b2");
    expect(await screen.findByText("Thing b2")).toBeTruthy();
    expect(screen.getByRole("row", { selected: true }).textContent).toContain("Beta");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(moves.at(-1)).toBe("/things");
    expect(screen.queryByText("Thing b2")).toBeNull();
  });

  it("scrolls to the opened record and focuses its heading, again when its name is pressed again, and gives the focus back", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    render(<App harness={makeHarness()} moves={[]} />);
    const link = await screen.findByRole("link", { name: "Beta" });
    link.focus();
    fireEvent.click(link);
    const heading = await screen.findByRole("heading", { name: "Thing b2" });
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
    expect(scrolled).toHaveBeenCalledTimes(1);
    link.focus();
    fireEvent.click(link);
    await waitFor(() => {
      expect(scrolled).toHaveBeenCalledTimes(2);
    });
    expect(document.activeElement).toBe(heading);
    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    fireEvent.click(close);
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("link", { name: "Beta" }));
    });
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("waits for the list before it moves to a record opened by its address, and leaves a person who types", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const harness = makeHarness();
    let answer: (() => void) | undefined;
    harness.answer = () =>
      new Promise((resolve) => {
        answer = () => {
          resolve({ items: things, nextCursor: null });
        };
      });
    render(<App harness={harness} moves={[]} start="/things/b2" />);
    await screen.findByRole("heading", { name: "Thing b2" });
    expect(scrolled).not.toHaveBeenCalled();
    const search = screen.getByRole("textbox", { name: "Search" });
    search.focus();
    await act(async () => {
      answer?.();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(scrolled).toHaveBeenCalledTimes(1);
    });
    expect(document.activeElement).toBe(search);
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("loads the next page with the cursor the backend gave", async () => {
    const harness = makeHarness();
    harness.answer = (query) =>
      Promise.resolve(
        query.cursor === undefined
          ? { items: [alpha], nextCursor: "page-2" }
          : { items: [beta], nextCursor: null },
      );
    render(<App harness={harness} moves={[]} />);
    await screen.findByText("Alpha");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Load more" }));
      await Promise.resolve();
    });
    expect(await screen.findByText("Beta")).toBeTruthy();
    expect(harness.queries.at(-1)?.cursor).toBe("page-2");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("gives its actions the page controls: a function of them loads the list again", async () => {
    render(<App harness={makeHarness()} moves={[]} />);
    expect(await screen.findByText("Alpha")).toBeTruthy();
    expect(screen.queryByText("Gamma")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sync everything" }));
    expect(await screen.findByText("Gamma")).toBeTruthy();
  });

  it("gives the dialogs reload and setSelected: a made record is listed and opened at its address", async () => {
    const moves: string[] = [];
    render(<App harness={makeHarness()} moves={moves} />);
    await screen.findByText("Alpha");
    fireEvent.click(screen.getByRole("button", { name: "Make Gamma" }));
    expect(await screen.findByRole("link", { name: "Gamma" })).toBeTruthy();
    expect(screen.getByText("Thing g3")).toBeTruthy();
    expect(moves).toContain("/things/g3");
  });

  it("takes gridLabels over the shell's labels of the grid", async () => {
    render(<App harness={makeHarness()} moves={[]} />);
    await screen.findByText("Alpha");
    const filter = screen.getByLabelText<HTMLSelectElement>("Filter by State");
    expect(filter.options[0]?.textContent).toBe("Every state");
  });

  it("has its labels in Czech", async () => {
    render(<App harness={makeHarness()} moves={[]} culture="cs" />);
    expect(screen.getByRole("textbox", { name: "Hledat" })).toBeTruthy();
    await screen.findByText("Alpha");
  });
});
