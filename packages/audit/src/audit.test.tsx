// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages, shellMessagesCs } from "@eolent/shell";
import type { ReactNode } from "react";
import { AuditClientProvider, AuditPage, MissingClientError, auditMessages, auditModule } from "./index.ts";

afterEach(cleanup);

/** The body of a table: the last of its row groups (the header is the first). */
function bodyOf(table: HTMLElement): HTMLElement {
  const body = within(table).getAllByRole("rowgroup").at(-1);
  if (body === undefined) {
    throw new Error("The table has no body.");
  }
  return body;
}

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const created = {
  id: "e1",
  occurredAt: "2026-11-27T10:15:30Z",
  tenantId: "t1",
  actor: { type: "user", id: "u1" },
  kind: "create",
  outcome: "succeeded",
  operation: "trackerTicketsCreate",
  resource: { type: "Tracker.Ticket", id: "k1" },
  traceId: "0123456789abcdef0123456789abcdef",
  changes: [
    { path: "/title", new: "Printer is on fire" },
    { path: "/status", old: "open", new: "closed" },
    { path: "/count", old: 1, new: 2 },
    { path: "/secret", redacted: true },
  ],
};
const denied = {
  id: "e2",
  occurredAt: "2026-11-27T10:16:00Z",
  tenantId: "t1",
  actor: { type: "user", id: "u2" },
  kind: "create",
  outcome: "denied",
  operation: "trackerTicketsCreate",
  traceId: "fedcba9876543210fedcba9876543210",
};
const system = {
  id: "e3",
  occurredAt: "2026-11-27T10:17:00Z",
  tenantId: null,
  actor: { type: "system" },
  kind: "action",
  outcome: "succeeded",
  traceId: "11111111111111111111111111111111",
};

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: Client;
  calls: Call[];
} {
  const calls: Call[] = [];
  const on =
    (method: string) =>
    (path: string, options?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method, path, options });
      const answer = answers[`${method} ${path}`];
      if (answer === undefined) {
        return Promise.reject(new Error(`unexpected ${method} ${path}`));
      }
      try {
        return Promise.resolve(answer(options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error("failed"));
      }
    };
  return { client: { get: on("GET") } as unknown as Client, calls };
}

function Wrapper(props: {
  readonly client: Client;
  readonly permissions: readonly string[];
  readonly culture?: "en" | "cs";
  readonly children: ReactNode;
}): ReactNode {
  const culture = props.culture ?? "en";
  const translator = createTranslator({
    culture,
    messages: auditMessages[culture] ?? {},
    // As an application does: the shell's Czech texts over its English ones for the culture cs.
    fallback: culture === "cs" ? { ...shellMessages, ...shellMessagesCs } : shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <AuditClientProvider client={props.client}>{props.children}</AuditClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const reading = ["Audit.AuditLogs.Read"];

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(auditMessages.cs ?? {}).sort()).toEqual(Object.keys(auditMessages.en ?? {}).sort());
  });
});

describe("the module", () => {
  it("registers with the permission of the backend manifest and shows nothing to a person who does not hold it (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(auditModule());
    const access = createAccess({ tenantId: "t", permissions: reading, features: {} });
    expect(registry.routes(access).map((route) => route.path)).toEqual(["/audit-logs", "/audit-logs/:id"]);
    expect(registry.menu(access).map((item) => item.label)).toEqual(["audit.menu.log"]);
    for (const permissions of [[], ["Audit.AuditLogs"], ["Audit.AuditLog.Read"], ["audit.auditlogs.read"]]) {
      const denied = createAccess({ tenantId: "t", permissions, features: {} });
      expect(registry.routes(denied)).toEqual([]);
      expect(registry.menu(denied)).toEqual([]);
    }
  });
});

describe("the audit screen", () => {
  it("lists the entries with who, what, the outcome and the record, a denied one marked, and a system actor named", async () => {
    const { client } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [created, denied, system], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    const table = await screen.findByRole("table");
    expect(within(table).getAllByText("trackerTicketsCreate")).toHaveLength(2);
    // The filter row also offers "Denied" and "Succeeded" as options: the badges are the cells of the body.
    const body = bodyOf(table);
    expect(within(body).getByText("Denied")).toBeTruthy();
    expect(within(body).getAllByText("Succeeded")).toHaveLength(2);
    expect(within(table).getByText("Tracker.Ticket")).toBeTruthy();
    expect(within(table).getByText("System")).toBeTruthy();
    // A person who may not read users sees the id as text, not as a link.
    expect(within(table).queryByRole("link", { name: "u1" })).toBeNull();
    expect(within(table).getByText("u1")).toBeTruthy();
  });

  it("links the person to their page for a viewer who may read users", async () => {
    const { client } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [created], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={[...reading, "Identity.Users.Read"]}>
        <AuditPage />
      </Wrapper>,
    );
    const link = await screen.findByRole<HTMLAnchorElement>("link", { name: "u1" });
    expect(link.getAttribute("href")).toBe("/users/u1");
  });

  it("sends the filters the person chose as the API names them, and nothing for an empty one", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    expect(await screen.findByText("No entries yet.")).toBeTruthy();
    // Newest first is the default order, sent as the sort option.
    expect(calls.at(-1)?.options).toMatchObject({ query: { limit: 25 }, sort: ["-occurredAt"], filter: {} });
    // The record id and the trace id columns start hidden: the columns menu shows them.
    expect(screen.queryByLabelText("Filter by Record id")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Record id" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Trace id" }));
    fireEvent.change(screen.getByLabelText("Filter by Outcome"), { target: { value: "denied" } });
    fireEvent.change(screen.getByLabelText("Filter by Kind"), { target: { value: "create" } });
    fireEvent.change(screen.getByLabelText("Filter by Operation"), {
      target: { value: " trackerTicketsCreate " },
    });
    fireEvent.change(screen.getByLabelText("Filter by Record"), { target: { value: "Tracker.Ticket" } });
    fireEvent.change(screen.getByLabelText("Filter by Record id"), { target: { value: "k1" } });
    fireEvent.change(screen.getByLabelText("Filter by Who"), { target: { value: "u2" } });
    fireEvent.change(screen.getByLabelText("Filter by Trace id"), { target: { value: "abc" } });
    fireEvent.change(screen.getByLabelText("When: from"), { target: { value: "2026-11-27T09:00" } });
    fireEvent.change(screen.getByLabelText("When: to"), { target: { value: "2026-11-27T11:00" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({
        filter: {
          outcome: "denied",
          kind: "create",
          operation: "trackerTicketsCreate",
          "resource.type": "Tracker.Ticket",
          "resource.id": "k1",
          "actor.id": "u2",
          traceId: "abc",
        },
      });
    });
    const filter = (calls.at(-1)?.options as { filter: Record<string, string> }).filter;
    // The bounds are the person's local times as instants.
    expect(filter["occurredAt[gte]"]).toBe(new Date("2026-11-27T09:00").toISOString());
    // The upper bound is the last millisecond of the chosen minute, so an entry at 11:00:30 is inside the range.
    expect(filter["occurredAt[lte]"]).toBe(
      new Date(new Date("2026-11-27T11:00").getTime() + 59_999).toISOString(),
    );
    // The call is made before its answer is shown.
    expect(await screen.findByText("No entry matches these filters.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: {} });
    });
  });

  it("sorts by time from the header: none, then oldest first, and starts again from the first page", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [created], nextCursor: "c1" }),
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    await screen.findByRole("table");
    const header = screen.getByRole("columnheader", { name: "When" });
    expect(header.getAttribute("aria-sort")).toBe("descending");
    // Only the time is sortable: the other headers have no sort button.
    expect(screen.queryByRole("button", { name: "Who" })).toBeNull();
    // The cycle goes ascending, descending, none: from the default descending order a click removes the sort, the next one sorts oldest first.
    fireEvent.click(screen.getByRole("button", { name: "When" }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ sort: [] });
    });
    expect(calls.at(-1)?.options).not.toHaveProperty("query.cursor");
    fireEvent.click(screen.getByRole("button", { name: "When" }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ sort: ["occurredAt"] });
    });
    expect(screen.getByRole("columnheader", { name: "When" }).getAttribute("aria-sort")).toBe("ascending");
  });

  it("pages the log with load more", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/audit-logs": (options) =>
        (options?.query as { cursor?: string }).cursor === undefined
          ? { items: [created], nextCursor: "next" }
          : { items: [denied], nextCursor: null },
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(screen.getByText("Denied")).toBeTruthy();
    });
    expect(calls.at(-1)?.options).toMatchObject({ query: { limit: 25, cursor: "next" } });
  });

  it("shows the problem of a refused list with a retry", async () => {
    const { client } = fakeClient({
      "GET /api/v1/audit-logs": () => {
        throw new ApiError({
          type: "urn:eolent:error:Eolent.Forbidden",
          title: "Not permitted",
          status: 403,
          code: "Eolent.Forbidden",
          traceId: "trace-1",
        });
      },
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: /retry|try again/i })).toBeTruthy();
  });

  it("opens one entry with its fields and the change set: values as they are, a redacted one without values, and a cut-off notice", async () => {
    const full = {
      ...created,
      onBehalfOf: { type: "user", id: "u9" },
      changesTruncated: true,
      suppressed: 3,
    };
    const { client, calls } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [created], nextCursor: null }),
      "GET /api/v1/audit-logs/{id}": () => full,
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: /Nov 27, 2026|27\. 11\. 2026|2026/ }));
    expect(await screen.findByText("Audit entry")).toBeTruthy();
    expect(calls.find((call) => call.path === "/api/v1/audit-logs/{id}")?.options).toMatchObject({
      path: { id: "e1" },
    });
    const entry = await screen.findByRole("region", { name: "Audit entry Succeeded" });
    expect(
      within(entry)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual([
      "When",
      "Who",
      "On behalf of",
      "Kind",
      "Operation",
      "Record",
      "Record id",
      "Trace id",
      "Tenant id",
      "Entry id",
    ]);
    // Read-only: no Edit, and no link to a user for a viewer who may not read users.
    expect(within(entry).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(entry).queryByRole("link")).toBeNull();
    const changes = within(within(entry).getByRole("region", { name: "Changes" }));
    expect(changes.getByText("/title")).toBeTruthy();
    expect(changes.getByText("Printer is on fire")).toBeTruthy();
    expect(changes.getByText("open")).toBeTruthy();
    expect(changes.getByText("closed")).toBeTruthy();
    expect(changes.getByText("1")).toBeTruthy();
    expect(changes.getByText("2")).toBeTruthy();
    expect(changes.getByText("changed (value not recorded)")).toBeTruthy();
    expect(changes.getByText("The change set was cut off: not every property is listed.")).toBeTruthy();
    expect(screen.getByText("3 similar entries were left out.")).toBeTruthy();
    expect(screen.getByText("On behalf of")).toBeTruthy();
    // The trace id column of the list starts hidden, so the one on the page is the entry's.
    expect(screen.getByText("0123456789abcdef0123456789abcdef")).toBeTruthy();
  });

  it("says that an entry has no change set when it has none", async () => {
    const { client } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [denied], nextCursor: null }),
      "GET /api/v1/audit-logs/{id}": () => denied,
    });
    render(
      <Wrapper client={client} permissions={reading}>
        <AuditPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: /2026/ }));
    expect(await screen.findByText("This entry records no change of a property.")).toBeTruthy();
    expect(screen.queryByText("On behalf of")).toBeNull();
  });

  it("links the user of an open entry to their page for a viewer who may read users, names an agent by its id and a system by its kind", async () => {
    for (const [actor, text, href] of [
      [{ type: "user", id: "u7" }, "u7", "/users/u7"],
      [{ type: "agent", id: "a7" }, "a7", null],
      [{ type: "system" }, "System", null],
    ] as const) {
      const { client } = fakeClient({
        "GET /api/v1/audit-logs": () => ({ items: [denied], nextCursor: null }),
        "GET /api/v1/audit-logs/{id}": () => ({ ...denied, actor }),
      });
      render(
        <Wrapper client={client} permissions={[...reading, "Identity.Users.Read"]}>
          <AuditPage />
        </Wrapper>,
      );
      fireEvent.click(await screen.findByRole("link", { name: /2026/ }));
      const entry = within(await screen.findByRole("region", { name: "Audit entry Denied" }));
      expect(entry.getByText(text)).toBeTruthy();
      expect(entry.queryByRole("link")?.getAttribute("href") ?? null).toBe(href);
      cleanup();
    }
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient({
      "GET /api/v1/audit-logs": () => ({ items: [denied], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={reading} culture="cs">
        <AuditPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Auditní záznam" })).toBeTruthy();
    const body = bodyOf(screen.getByRole("table"));
    expect(within(body).getByText("Odepřeno")).toBeTruthy();
    expect(screen.getByLabelText("Filtrovat podle: Výsledek")).toBeTruthy();
  });

  it("fails loudly without a client provider", () => {
    expect(() => {
      render(
        <I18nProvider
          translator={createTranslator({
            culture: "en",
            messages: auditMessages.en ?? {},
            fallback: shellMessages,
          })}
        >
          <AuditPage />
        </I18nProvider>,
      );
    }).toThrow(MissingClientError);
  });
});
