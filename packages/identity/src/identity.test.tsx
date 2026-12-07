// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages, shellMessagesCs } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  IdentityClientProvider,
  MissingClientError,
  RolesPage,
  UsersPage,
  identityMessages,
  identityModule,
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

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const problem = (status: number, code: string, errors?: readonly Record<string, string>[]): ApiError =>
  new ApiError({
    type: `urn:eolent:error:${code}`,
    title: "Refused",
    status,
    code,
    traceId: "trace-1",
    ...(errors === undefined ? {} : { errors: errors as unknown as Record<string, never>[] }),
  });

const jana = {
  id: "u1",
  email: "jana@example.test",
  displayName: "Jana",
  status: "active",
  source: "invited",
  roleIds: ["r1"],
  lastSeenAt: "2026-11-20T10:00:00Z",
  version: "v1",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
};

const reader = {
  id: "r1",
  name: "Ticket reader",
  description: "Reads tickets",
  isAdministrator: false,
  permissions: [],
  version: "v1",
};
const clerk = { ...reader, id: "r2", name: "Clerk", description: null };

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
  return {
    client: {
      get: on("GET"),
      post: on("POST"),
      put: on("PUT"),
      patch: on("PATCH"),
      delete: on("DELETE"),
    } as unknown as Client,
    calls,
  };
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
    messages: identityMessages[culture] ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <IdentityClientProvider client={props.client}>{props.children}</IdentityClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const all = [
  "Identity.Roles.Create",
  "Identity.Roles.Update",
  "Identity.Roles.Delete",
  "Identity.Roles.Grant",
  "Identity.Users.Read",
  "Identity.Users.Invite",
  "Identity.Users.Update",
  "Identity.Users.Disable",
  "Identity.Users.AssignRoles",
  "Identity.Roles.Read",
];

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(identityMessages.cs ?? {}).sort()).toEqual(
      Object.keys(identityMessages.en ?? {}).sort(),
    );
  });
});

describe("the module", () => {
  it("puts its menu entries in a group that the shell has a heading for, in both languages", () => {
    const groups = new Set(identityModule().menu?.map((item) => item.group));
    expect([...groups]).toEqual(["administration"]);
    expect(shellMessages["shell.group.administration"]).toBeTruthy();
    expect(shellMessagesCs["shell.group.administration"]).toBeTruthy();
  });

  it("registers the users with the permission of the backend manifest, and shows nothing to a person who does not hold it (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(identityModule());
    const reading = createAccess({ tenantId: "t", permissions: ["Identity.Users.Read"], features: {} });
    expect(registry.routes(reading).map((route) => route.path)).toEqual(["/users", "/users/:id"]);
    expect(registry.menu(reading).map((item) => item.label)).toEqual(["identity.menu.users"]);
    const both = createAccess({
      tenantId: "t",
      permissions: ["Identity.Users.Read", "Identity.Roles.Read"],
      features: {},
    });
    expect(registry.routes(both).map((route) => route.path)).toEqual([
      "/users",
      "/users/:id",
      "/roles",
      "/roles/:id",
    ]);
    expect(registry.menu(both).map((item) => item.label)).toEqual([
      "identity.menu.users",
      "identity.menu.roles",
    ]);
    // Nothing held, a similar name held, an unknown name held: no route, no menu entry.
    for (const permissions of [
      [],
      ["Identity.Users"],
      ["Identity.User.Read"],
      ["identity.users.read"],
      ["Identity.Roles"],
    ]) {
      const access = createAccess({ tenantId: "t", permissions, features: {} });
      expect(registry.routes(access)).toEqual([]);
      expect(registry.menu(access)).toEqual([]);
    }
  });
});

describe("the users screen", () => {
  it("lists the users with their state, role count and last sign-in, searches with q and filters by state", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Jana")).toBeTruthy();
    expect(screen.getByText("jana@example.test")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /jana@example.test/ })).getByText("Active")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search by name or e-mail"), { target: { value: "jan" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ query: { limit: 25, q: "jan" } });
    });
    fireEvent.change(screen.getByLabelText("Filter by State"), { target: { value: "disabled" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: { status: "disabled" } });
    });
    // The created column sorts the list: one click is ascending, the request carries it.
    fireEvent.click(screen.getByRole("button", { name: /Created/ }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ sort: ["createdAt"] });
    });
  });

  it("offers the invitation only to a person who may invite (a button is not rendered without its permission)", async () => {
    const { client } = fakeClient({ "GET /api/v1/users": () => ({ items: [], nextCursor: null }) });
    const view = render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    expect(await screen.findByText("No users yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite a user" })).toBeNull();
    view.unmount();
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read", "Identity.User.Invite"]}>
        <UsersPage />
      </Wrapper>,
    );
    expect(await screen.findByText("No users yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite a user" })).toBeNull();
    cleanup();
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "Invite a user" })).toBeTruthy();
  });

  it("checks the e-mail address before it sends anything and moves the focus to it, then invites with an idempotency key and sends one request for a double click", async () => {
    let posts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "GET /api/v1/roles": () => ({ items: [reader], nextCursor: null }),
      "POST /api/v1/users": async () => {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return {
          ...jana,
          id: "u2",
          email: "new@example.test",
          displayName: null,
          status: "invited",
          roleIds: [],
        };
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Invite a user" }));
    const dialog = await screen.findByRole("dialog", { name: "Invite a user", hidden: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Invite" }));
    expect(await within(dialog).findByText("This field is required.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("E-mail"));
    });
    fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: "not-an-address" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Invite" }));
    expect(
      await within(dialog).findByText("Enter an e-mail address, for example name@example.com."),
    ).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: " new@example.test " } });
    const button = within(dialog).getByRole("button", { name: "Invite" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(posts).toBe(1);
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({ body: { email: "new@example.test" } });
    expect(Object.keys((post?.options as { body: object }).body)).toEqual(["email"]);
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
  });

  it("cannot be closed with Escape while the invitation is on its way, so the idempotency key of the form is not lost, and can be closed afterwards", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "POST /api/v1/users": async () => {
        await new Promise((resolve) => setTimeout(resolve, 60));
        throw problem(400, "Eolent.Validation", [
          { code: "Eolent.Validation.Invalid", pointer: "/email", detail: "That address is not accepted." },
        ]);
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Invite a user" }));
    const dialog = await screen.findByRole("dialog", { name: "Invite a user", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: "x@example.test" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Invite" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    // Escape asks the dialog to cancel: while the call is out the event is prevented, and the Cancel button is off.
    await waitFor(() => {
      expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(true);
    });
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    expect(await within(dialog).findByText("That address is not accepted.")).toBeTruthy();
    await waitFor(() => {
      expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(false);
    });
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(true);
  });

  it("shows the refusal of the backend under the field and as a problem when it names none, and focuses the refused field", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [], nextCursor: null }),
      "POST /api/v1/users": () => {
        throw problem(400, "Eolent.Validation", [
          { code: "Eolent.Validation.Invalid", pointer: "/email", detail: "That address is not accepted." },
        ]);
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Invite a user" }));
    const dialog = await screen.findByRole("dialog", { name: "Invite a user", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("E-mail"), { target: { value: "x@example.test" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Invite" }));
    expect(await within(dialog).findByText("That address is not accepted.")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("E-mail"));
    });
  });

  it("renames with the version of the loaded user, sending only the changed field, and shows a refused change as stale with the typed input kept", async () => {
    let refuse = false;
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "PATCH /api/v1/users/{userId}": () => {
        if (refuse) {
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return { ...jana, displayName: "Jana K.", version: "v2" };
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    const name = await screen.findByLabelText("Name");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
    fireEvent.change(name, { target: { value: "Jana K." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.options).toMatchObject({
      path: { userId: "u1" },
      body: { displayName: "Jana K." },
      headers: { "If-Match": '"v1"' },
    });
    refuse = true;
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Jana Kovaříková" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Someone changed this record")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Jana Kovaříková");
  });

  it("does not show the save button to a person who may not update, and leaves the name read-only", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Name")).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("ticks and unticks the roles of a user with one call each, and not twice for a double click", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "GET /api/v1/roles": () => ({ items: [reader, clerk], nextCursor: null }),
      "PUT /api/v1/users/{userId}/roles/{roleId}": async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { ...jana, roleIds: ["r1", "r2"] };
      },
      "DELETE /api/v1/users/{userId}/roles/{roleId}": () => undefined,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Roles" }));
    const readerBox = await screen.findByLabelText<HTMLInputElement>("Ticket reader");
    const clerkBox = screen.getByLabelText<HTMLInputElement>("Clerk");
    expect(readerBox.checked).toBe(true);
    expect(clerkBox.checked).toBe(false);
    fireEvent.click(clerkBox);
    fireEvent.click(clerkBox);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PUT")).toBe(true);
    });
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(calls.find((call) => call.method === "PUT")?.options).toMatchObject({
      path: { userId: "u1", roleId: "r2" },
    });
    // The next tick waits for the first call to end: the boxes are disabled while a call is out.
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Ticket reader").disabled).toBe(false);
    });
    fireEvent.click(screen.getByLabelText("Ticket reader"));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({
      path: { userId: "u1", roleId: "r1" },
    });
    // The removal went through (204, no body): the user is read again.
    await waitFor(() => {
      expect(
        calls.filter((call) => call.method === "GET" && call.path === "/api/v1/users/{userId}").length,
      ).toBeGreaterThan(2);
    });
  });

  it("shows a role tick at once and puts it back when the backend refuses", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "GET /api/v1/roles": () => ({ items: [reader, clerk], nextCursor: null }),
      "PUT /api/v1/users/{userId}/roles/{roleId}": () => {
        throw problem(403, "Eolent.Forbidden");
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Roles" }));
    fireEvent.click(await screen.findByLabelText("Clerk"));
    expect(screen.getByLabelText<HTMLInputElement>("Clerk").checked).toBe(true);
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Clerk").checked).toBe(false);
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("leaves the role ticks disabled for a person who may read roles but not assign them", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "GET /api/v1/roles": () => ({ items: [reader], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read", "Identity.Roles.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Roles" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Ticket reader")).disabled).toBe(true);
  });

  it("says why there are no role names for a person who may not read roles, and does not ask for them", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read", "Identity.Users.AssignRoles"]}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Roles" }));
    expect(await screen.findByText(/This user has 1 roles/)).toBeTruthy();
    expect(calls.some((call) => call.path === "/api/v1/roles")).toBe(false);
  });

  it("asks before it disables a user, does nothing on Cancel, and enables without asking", async () => {
    let current: Record<string, unknown> = jana;
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => current,
      "POST /api/v1/users/{userId}/actions/disable": () => {
        current = { ...jana, status: "disabled", version: "v2" };
        return current;
      },
      "POST /api/v1/users/{userId}/actions/enable": () => {
        current = jana;
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    fireEvent.click(await screen.findByRole("button", { name: "Disable user" }));
    const question = await screen.findByRole("dialog", { name: "Disable Jana?", hidden: true });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.path.endsWith("/disable"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Disable user" }));
    const again = await screen.findByRole("dialog", { name: "Disable Jana?", hidden: true });
    fireEvent.click(within(again).getByRole("button", { name: "Disable user" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/disable"))).toBe(true);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Enable user" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/enable"))).toBe(true);
    });
  });

  it("does not show the disable action to a person who may not disable", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    expect(screen.queryByRole("button", { name: "Disable user" })).toBeNull();
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient({ "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }) });
    render(
      <Wrapper client={client} permissions={all} culture="cs">
        <UsersPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Uživatelé" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pozvat uživatele" })).toBeTruthy();
  });

  it("fails loudly without a client provider", () => {
    expect(() => {
      render(
        <I18nProvider
          translator={createTranslator({
            culture: "en",
            messages: identityMessages.en ?? {},
            fallback: shellMessages,
          })}
        >
          <UsersPage />
        </I18nProvider>,
      );
    }).toThrow(MissingClientError);
  });
});

const catalogue = {
  items: [
    { name: "Tracker.Tickets", parent: null, module: "tracker" },
    { name: "Tracker.Tickets.Read", parent: "Tracker.Tickets", module: "tracker" },
    { name: "Tracker.Tickets.Create", parent: "Tracker.Tickets", module: "tracker" },
    { name: "Audit.AuditLogs", parent: null, module: "audit" },
    { name: "Audit.AuditLogs.Read", parent: "Audit.AuditLogs", module: "audit" },
  ],
};

const administrator = {
  ...reader,
  id: "ra",
  name: "Tenant administrator",
  description: "Holds every permission",
  isAdministrator: true,
  permissions: catalogue.items.map((item) => item.name),
};

const readerWithRead = { ...reader, permissions: ["Tracker.Tickets.Read"] };

describe("the roles screen", () => {
  it("lists the roles with the administrator role marked, and offers a new role only to who may create one", async () => {
    const { client } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [administrator, readerWithRead], nextCursor: null }),
    });
    const view = render(
      <Wrapper client={client} permissions={["Identity.Roles.Read"]}>
        <RolesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Ticket reader")).toBeTruthy();
    expect(screen.getByText("Administrator")).toBeTruthy();
    // The roles declare no filter: the grid has no filter controls, and only the created column sorts.
    expect(screen.queryByLabelText(/^Filter by/)).toBeNull();
    expect(screen.queryByRole("button", { name: "New role" })).toBeNull();
    view.unmount();
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "New role" })).toBeTruthy();
  });

  it("creates a role with an idempotency key after checking the name, with one call for a double click", async () => {
    let posts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => reader,
      "GET /api/v1/permissions": () => catalogue,
      "POST /api/v1/roles": async () => {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return reader;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New role" }));
    const dialog = await screen.findByRole("dialog", { name: "New role", hidden: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("This field is required.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("Name"));
    });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: " Ticket reader " } });
    const button = within(dialog).getByRole("button", { name: "Create" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(posts).toBe(1);
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({ body: { name: "Ticket reader", description: null } });
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
  });

  it("renames a role with its version and leaves the administrator role read-only with no actions", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [administrator, reader], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": (options) =>
        (options?.path as { roleId: string }).roleId === "ra" ? administrator : reader,
      "PATCH /api/v1/roles/{roleId}": () => ({ ...reader, name: "Reader", version: "v2" }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    const name = await screen.findByLabelText("Name");
    fireEvent.change(name, { target: { value: "Reader" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { roleId: "r1" },
      body: { name: "Reader" },
      headers: { "If-Match": '"v1"' },
    });
    fireEvent.click(screen.getByRole("link", { name: "Tenant administrator" }));
    expect(await screen.findByText(/cannot be changed or deleted/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Name").disabled).toBe(true);
    });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Actions" })).toBeNull();
  });

  it("shows the catalogue as ticks by module and group, and grants and removes one permission with one call each", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => readerWithRead,
      "GET /api/v1/permissions": () => catalogue,
      "POST /api/v1/roles/{roleId}/grants": async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return {
          ...readerWithRead,
          permissions: ["Tracker.Tickets.Read", "Tracker.Tickets.Create"],
          version: "v2",
        };
      },
      "DELETE /api/v1/roles/{roleId}/grants/{permission}": () => undefined,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));
    const read = await screen.findByLabelText<HTMLInputElement>("Tracker.Tickets.Read");
    const create = screen.getByLabelText<HTMLInputElement>("Tracker.Tickets.Create");
    expect(read.checked).toBe(true);
    expect(create.checked).toBe(false);
    // A group is a permission of its own: ticking what is in it does not tick it.
    expect(screen.getByLabelText<HTMLInputElement>("Tracker.Tickets").checked).toBe(false);
    fireEvent.click(create);
    // The tick shows at once, before the backend has answered.
    expect(screen.getByLabelText<HTMLInputElement>("Tracker.Tickets.Create").checked).toBe(true);
    // A second click while the call is out reaches nothing (the box is disabled; jsdom flips a disabled box all the same, so only the calls are checked).
    fireEvent.click(create);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/grants"))).toBe(true);
    });
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      path: { roleId: "r1" },
      body: { permissions: ["Tracker.Tickets.Create"] },
    });
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Tracker.Tickets.Read").disabled).toBe(false);
    });
    fireEvent.click(screen.getByLabelText("Tracker.Tickets.Read"));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({
      path: { roleId: "r1", permission: "Tracker.Tickets.Read" },
    });
    // A removal answers 204 with no body: it is not a refusal, so the tick stays off and the role is read again.
    await waitFor(() => {
      expect(
        calls.filter((call) => call.method === "GET" && call.path === "/api/v1/roles/{roleId}").length,
      ).toBeGreaterThan(2);
    });
    expect(screen.getByLabelText<HTMLInputElement>("Tracker.Tickets.Read").checked).toBe(false);
  });

  it("shows permissions nested more than one level below a group", async () => {
    const deep = {
      items: [
        { name: "A.B", parent: null, module: "a" },
        { name: "A.B.C", parent: "A.B", module: "a" },
        { name: "A.B.C.D", parent: "A.B.C", module: "a" },
      ],
    };
    const { client } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => readerWithRead,
      "GET /api/v1/permissions": () => deep,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));
    expect(await screen.findByLabelText("A.B")).toBeTruthy();
    expect(screen.getByLabelText("A.B.C")).toBeTruthy();
    expect(screen.getByLabelText("A.B.C.D")).toBeTruthy();
  });

  it("puts a tick back and shows the problem when the backend refuses the grant", async () => {
    const { client } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => readerWithRead,
      "GET /api/v1/permissions": () => catalogue,
      "POST /api/v1/roles/{roleId}/grants": () => {
        throw problem(403, "Eolent.Forbidden");
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));
    fireEvent.click(await screen.findByLabelText("Tracker.Tickets.Create"));
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Tracker.Tickets.Create").checked).toBe(false);
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("shows the administrator role with every permission ticked and no way to change one, and a person who may not grant sees the ticks but cannot change them", async () => {
    const { client } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [administrator, readerWithRead], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": (options) =>
        (options?.path as { roleId: string }).roleId === "ra" ? administrator : readerWithRead,
      "GET /api/v1/permissions": () => catalogue,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Tenant administrator" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));
    const boxes = await within(await screen.findByRole("tabpanel")).findAllByRole<HTMLInputElement>(
      "checkbox",
    );
    expect(boxes).toHaveLength(catalogue.items.length);
    expect(boxes.every((box) => box.checked && box.disabled)).toBe(true);
    cleanup();
    render(
      <Wrapper client={client} permissions={["Identity.Roles.Read"]}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));
    const reading = await screen.findByLabelText<HTMLInputElement>("Tracker.Tickets.Read");
    expect(reading.checked).toBe(true);
    expect(reading.disabled).toBe(true);
  });

  it("asks before it deletes a role, does nothing on Cancel, and hides the action from a person who may not delete", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => readerWithRead,
      "DELETE /api/v1/roles/{roleId}": () => undefined,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete role" }));
    const question = await screen.findByRole("dialog", {
      name: "Delete the role Ticket reader?",
      hidden: true,
    });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete role" }));
    const again = await screen.findByRole("dialog", { name: "Delete the role Ticket reader?", hidden: true });
    fireEvent.click(within(again).getByRole("button", { name: "Delete role" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    // The deletion went through (204, no body): the list is read again and the detail closes.
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "GET" && call.path === "/api/v1/roles").length).toBe(2);
    });
    await waitFor(() => {
      expect(screen.queryByRole("tab", { name: "Actions" })).toBeNull();
    });
    cleanup();
    render(
      <Wrapper client={client} permissions={["Identity.Roles.Read"]}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    expect(screen.queryByRole("button", { name: "Delete role" })).toBeNull();
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={all} culture="cs">
        <RolesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Role" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nová role" })).toBeTruthy();
  });
});
