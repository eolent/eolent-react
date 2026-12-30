// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages, shellMessagesCs } from "@eolent/shell";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  DepartmentsPage,
  IdentityClientProvider,
  MissingClientError,
  PersonPicker,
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
  isEveryone: false,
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
  "Identity.Departments.Read",
  "Identity.Departments.Create",
  "Identity.Departments.Update",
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
    const withDepartments = createAccess({
      tenantId: "t",
      permissions: ["Identity.Departments.Read"],
      features: {},
    });
    expect(registry.routes(withDepartments).map((route) => route.path)).toEqual([
      "/departments",
      "/departments/:id",
    ]);
    expect(registry.menu(withDepartments).map((item) => item.label)).toEqual(["identity.menu.departments"]);
    expect(identityModule().menu?.find((item) => item.id === "identity.menu.departments")?.order).toBe(82);
    // Nothing held, a similar name held, an unknown name held: no route, no menu entry.
    for (const permissions of [
      [],
      ["Identity.Users"],
      ["Identity.User.Read"],
      ["identity.users.read"],
      ["Identity.Roles"],
      ["Identity.Departments"],
      ["Identity.Departments.Create"],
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
    // The answer comes when the test says so, not after a time that a slow machine has used up already.
    let answer = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "POST /api/v1/users": async () => {
        await held;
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
    answer();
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
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Jana K." } });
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
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Jana Kovaříková" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This record changed meanwhile")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Jana Kovaříková");
  });

  it("shows no Edit to a person who may not update", async () => {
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
    const detail = await screen.findByRole("region", { name: "Jana Active" });
    expect(within(detail).getByText("jana@example.test")).toBeTruthy();
    expect(within(detail).queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("does not offer the Everyone role among the roles to give to a user", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "GET /api/v1/roles": () => ({ items: [reader, clerk, everyone], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    expect(await screen.findByLabelText("Clerk")).toBeTruthy();
    expect(screen.queryByLabelText("Everyone")).toBeNull();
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
    expect((await screen.findByLabelText<HTMLInputElement>("Ticket reader")).disabled).toBe(true);
  });

  it("shows only the number of roles to a person who may not read roles, and does not ask for them", async () => {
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
    const detail = await screen.findByRole("region", { name: "Jana Active" });
    expect(within(detail).getByText("Roles").nextElementSibling?.textContent).toBe("1");
    expect(screen.queryByRole("region", { name: "Roles" })).toBeNull();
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
    await screen.findByRole("region", { name: "Jana Active" });
    expect(screen.queryByRole("button", { name: "Disable user" })).toBeNull();
  });

  it("shows who is awaiting a move as a badge, and filters the list with filter[awaitingMove]", async () => {
    const waiting = {
      ...jana,
      id: "u2",
      email: "petr@example.test",
      displayName: "Petr",
      awaitingMove: true,
    };
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [{ ...jana, awaitingMove: false }, waiting], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <UsersPage />
      </Wrapper>,
    );
    await screen.findByText("Petr");
    expect(
      within(screen.getByRole("row", { name: /petr@example.test/ })).getByText("Awaiting move"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("row", { name: /jana@example.test/ })).queryByText("Awaiting move"),
    ).toBeNull();
    const moveFilter = screen.getByLabelText("Filter by Awaiting a move");
    expect(within(moveFilter).getAllByRole("option")[0]?.textContent).toBe("Any");
    expect(within(screen.getByLabelText("Filter by State")).getAllByRole("option")[0]?.textContent).toBe(
      "Any state",
    );
    fireEvent.change(moveFilter, { target: { value: "true" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: { awaitingMove: "true" } });
    });
  });

  const resetPermissions = [...all, "Identity.Users.ResetSignIn", "Identity.Users.ResetSignIn.NewAddress"];

  it("resets the sign-in of one person after a plain warning, with the new address only when one is typed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => ({ ...jana, awaitingMove: true }),
      "POST /api/v1/users/{userId}/actions/reset-sign-in": () => ({ ...jana, status: "invited" }),
    });
    render(
      <Wrapper client={client} permissions={resetPermissions}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reset sign-in" }));
    const question = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    expect(
      within(question).getByText(/Whoever controls the e-mail address can then sign in as this person/),
    ).toBeTruthy();
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.path.endsWith("/reset-sign-in"))).toBe(false);
    // Without an address: an empty body.
    fireEvent.click(screen.getByRole("button", { name: "Reset sign-in" }));
    const again = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    fireEvent.click(within(again).getByRole("button", { name: "Reset sign-in" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/reset-sign-in"))).toHaveLength(1);
    });
    expect(calls.find((call) => call.path.endsWith("/reset-sign-in"))?.options).toMatchObject({
      path: { userId: "u1" },
      body: {},
    });
    // With an address, typed in the question.
    fireEvent.click(await screen.findByRole("button", { name: "Reset sign-in" }));
    const third = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    fireEvent.change(within(third).getByLabelText("New e-mail address"), {
      target: { value: " jana@new.example.test " },
    });
    fireEvent.click(within(third).getByRole("button", { name: "Reset sign-in" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/reset-sign-in"))).toHaveLength(2);
    });
    expect(calls.filter((call) => call.path.endsWith("/reset-sign-in"))[1]?.options).toMatchObject({
      body: { email: "jana@new.example.test" },
    });
  });

  it("offers no address to a caller without the new-address permission (even holding the two role permissions), and no reset without its permission or for a disabled user", async () => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    const view = render(
      <Wrapper client={client} permissions={["Identity.Users.Read", "Identity.Users.ResetSignIn"]}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reset sign-in" }));
    const question = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    expect(within(question).queryByLabelText("New e-mail address")).toBeNull();
    view.unmount();
    const roleHolder = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    const second = render(
      <Wrapper
        client={roleHolder.client}
        permissions={[
          "Identity.Users.Read",
          "Identity.Users.ResetSignIn",
          "Identity.Roles.Grant",
          "Identity.Users.AssignRoles",
        ]}
      >
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reset sign-in" }));
    const held = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    expect(within(held).queryByLabelText("New e-mail address")).toBeNull();
    second.unmount();
    const without = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
    });
    render(
      <Wrapper client={without.client} permissions={all}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    await screen.findByRole("region", { name: "Jana Active" });
    expect(screen.queryByRole("button", { name: "Reset sign-in" })).toBeNull();
  });

  it("does not offer the reset for a disabled user", async () => {
    const disabled = { ...jana, status: "disabled" };
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [disabled], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => disabled,
    });
    render(
      <Wrapper client={client} permissions={resetPermissions}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    await screen.findByRole("button", { name: "Enable user" });
    expect(screen.queryByRole("button", { name: "Reset sign-in" })).toBeNull();
  });

  it.each([
    [403, "Eolent.PermissionNotHeld", "You do not hold every permission this person has."],
    [409, "Identity.Users.ResetSelf", "You cannot reset your own sign-in."],
    [409, "Identity.Users.ResetDisabled", "Enable the user first."],
    [409, "Identity.Roles.LastAdministrator", "This is the last active administrator."],
    [409, "Identity.Users.EmailTaken", "Another user has this address."],
  ])("shows the refusal %i %s as the backend words it", async (status, code, detail) => {
    const { client } = fakeClient({
      "GET /api/v1/users": () => ({ items: [jana], nextCursor: null }),
      "GET /api/v1/users/{userId}": () => jana,
      "POST /api/v1/users/{userId}/actions/reset-sign-in": () => {
        throw new ApiError({
          type: `urn:eolent:error:${code}`,
          title: "Refused",
          status,
          code,
          detail,
          traceId: "trace-1",
        });
      },
    });
    render(
      <Wrapper client={client} permissions={resetPermissions}>
        <UsersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Jana" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reset sign-in" }));
    const question = await screen.findByRole("dialog", { name: "Reset the sign-in of Jana?", hidden: true });
    fireEvent.click(within(question).getByRole("button", { name: "Reset sign-in" }));
    expect(await screen.findByText(detail)).toBeTruthy();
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
    expect(screen.getByRole("columnheader", { name: /Čeká na přesun/ })).toBeTruthy();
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
  isEveryone: false,
  permissions: catalogue.items.map((item) => item.name),
};

const everyone = {
  ...reader,
  id: "e0000000-0000-4000-8000-000000000001",
  name: "Everyone",
  description: "Held by every active user",
  isEveryone: true,
  permissions: ["Tracker.Tickets.Read"],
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
      "GET /api/v1/permissions": () => catalogue,
      "PATCH /api/v1/roles/{roleId}": () => ({ ...reader, name: "Reader", version: "v2" }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Reader" } });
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
    expect(screen.getByRole("region", { name: "Tenant administrator Administrator" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete role" })).toBeNull();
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
    const boxes = await within(
      await screen.findByRole("region", { name: "Permissions" }),
    ).findAllByRole<HTMLInputElement>("checkbox");
    expect(boxes).toHaveLength(catalogue.items.length);
    expect(boxes.every((box) => box.checked && box.disabled)).toBe(true);
    cleanup();
    render(
      <Wrapper client={client} permissions={["Identity.Roles.Read"]}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    const reading = await screen.findByLabelText<HTMLInputElement>("Tracker.Tickets.Read");
    expect(reading.checked).toBe(true);
    expect(reading.disabled).toBe(true);
  });

  it("shows the Everyone role read-only with its permissions: no edit, delete or tick, whoever the person is", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({ items: [readerWithRead, everyone], nextCursor: null }),
      "GET /api/v1/roles/{roleId}": () => everyone,
      "GET /api/v1/permissions": () => catalogue,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Everyone" }));
    const permissions = await screen.findByRole("region", { name: "Permissions" });
    const boxes = await within(permissions).findAllByRole<HTMLInputElement>("checkbox");
    expect(boxes.every((box) => box.disabled)).toBe(true);
    expect(within(permissions).getByLabelText<HTMLInputElement>("Tracker.Tickets.Read").checked).toBe(true);
    expect(within(permissions).getByLabelText<HTMLInputElement>("Tracker.Tickets.Create").checked).toBe(
      false,
    );
    expect(screen.getByText(/held by every active user/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete role" })).toBeNull();
    fireEvent.click(within(permissions).getByLabelText("Tracker.Tickets.Create"));
    expect(calls.some((call) => call.method === "POST" || call.method === "DELETE")).toBe(false);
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
      expect(screen.queryByRole("region", { name: "Ticket reader" })).toBeNull();
    });
    cleanup();
    render(
      <Wrapper client={client} permissions={["Identity.Roles.Read"]}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Ticket reader" }));
    await screen.findByRole("region", { name: "Ticket reader" });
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

const sales = {
  id: "d1",
  name: "Sales",
  isActive: true,
  version: "v1",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
};
const members = { items: [{ id: "u1", email: "jana@example.test", displayName: "Jana" }] };
const petr = { ...jana, id: "u2", email: "petr@example.test", displayName: "Petr" };

describe("the departments screen", () => {
  it("lists the departments with their state, and offers a new one only to who may create one", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({
        items: [sales, { ...sales, id: "d2", name: "Archive", isActive: false }],
        nextCursor: null,
      }),
    });
    const view = render(
      <Wrapper client={client} permissions={["Identity.Departments.Read"]}>
        <DepartmentsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Sales")).toBeTruthy();
    expect(screen.getByText("Archive")).toBeTruthy();
    expect(screen.getByText("Inactive")).toBeTruthy();
    // The list declares no filter and no search: only the created column sorts.
    expect(screen.queryByLabelText(/^Filter by/)).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "New department" })).toBeNull();
    expect(calls[0]?.path).toBe("/api/v1/departments");
    view.unmount();
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "New department" })).toBeTruthy();
  });

  it("creates a department with an idempotency key after checking the name, with one call for a double click", async () => {
    let posts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => sales,
      "GET /api/v1/departments/{departmentId}/members": () => ({ items: [] }),
      "POST /api/v1/departments": async () => {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return sales;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New department" }));
    const dialog = await screen.findByRole("dialog", { name: "New department", hidden: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("This field is required.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: " Sales " } });
    const button = within(dialog).getByRole("button", { name: "Create" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(posts).toBe(1);
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({ body: { name: "Sales" } });
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
    // The new department opens.
    expect(await screen.findByRole("region", { name: /Sales/ })).toBeTruthy();
  });

  it("shows a taken name under the name field, on a create and on a rename", async () => {
    const taken = (): never => {
      throw problem(409, "Identity.Departments.NameTaken");
    };
    const { client } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => sales,
      "GET /api/v1/departments/{departmentId}/members": () => members,
      "POST /api/v1/departments": taken,
      "PATCH /api/v1/departments/{departmentId}": taken,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New department" }));
    const dialog = await screen.findByRole("dialog", { name: "New department", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "sales" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("A department with this name exists already.")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("Name"));
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    cleanup();
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "SALES" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A department with this name exists already.")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("SALES");
  });

  it("renames a department with its version, sending only the name", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => sales,
      "GET /api/v1/departments/{departmentId}/members": () => members,
      "PATCH /api/v1/departments/{departmentId}": () => ({ ...sales, name: "Key accounts", version: "v2" }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Key accounts" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { departmentId: "d1" },
      body: { name: "Key accounts" },
      headers: { "If-Match": '"v1"' },
    });
  });

  it("asks before it deactivates, does nothing on Cancel, and reactivates without asking", async () => {
    let current: Record<string, unknown> = sales;
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => current,
      "GET /api/v1/departments/{departmentId}/members": () => members,
      "PATCH /api/v1/departments/{departmentId}": (options) => {
        const isActive = (options?.body as { isActive: boolean }).isActive;
        current = { ...sales, isActive, version: isActive ? "v3" : "v2" };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    fireEvent.click(await screen.findByRole("button", { name: "Deactivate department" }));
    const question = await screen.findByRole("dialog", {
      name: "Deactivate the department Sales?",
      hidden: true,
    });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Deactivate department" }));
    const again = await screen.findByRole("dialog", {
      name: "Deactivate the department Sales?",
      hidden: true,
    });
    fireEvent.click(within(again).getByRole("button", { name: "Deactivate department" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { departmentId: "d1" },
      body: { isActive: false },
      headers: { "If-Match": '"v1"' },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Reactivate department" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH").length).toBe(2);
    });
    expect(calls.filter((call) => call.method === "PATCH")[1]?.options).toMatchObject({
      body: { isActive: true },
      headers: { "If-Match": '"v2"' },
    });
  });

  it("lists the members, adds one chosen from the users that are not members yet, and removes one, each with one call", async () => {
    let current = members.items;
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => sales,
      "GET /api/v1/departments/{departmentId}/members": () => ({ items: current }),
      "GET /api/v1/users": () => ({ items: [jana, petr], nextCursor: null }),
      "PUT /api/v1/departments/{departmentId}/members/{userId}": () => {
        current = [...current, { id: "u2", email: "petr@example.test", displayName: "Petr" }];
        return undefined;
      },
      "DELETE /api/v1/departments/{departmentId}/members/{userId}": () => {
        current = current.filter((member) => member.id !== "u1");
        return undefined;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    expect(await screen.findByText("jana@example.test")).toBeTruthy();
    // Jana is a member already: only Petr is offered.
    const picker = await screen.findByLabelText<HTMLSelectElement>("User to add");
    expect([...picker.options].map((option) => option.text)).toEqual([
      "Choose a user",
      "Petr (petr@example.test)",
    ]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Add member" }).disabled).toBe(true);
    fireEvent.change(picker, { target: { value: "u2" } });
    const add = screen.getByRole("button", { name: "Add member" });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Remove Petr" })).toBeTruthy();
    });
    expect(calls.filter((call) => call.method === "PUT").length).toBe(1);
    expect(calls.find((call) => call.method === "PUT")?.options).toMatchObject({
      path: { departmentId: "d1", userId: "u2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove Jana" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Remove Jana" })).toBeNull();
    });
    expect(calls.filter((call) => call.method === "DELETE").length).toBe(1);
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({
      path: { departmentId: "d1", userId: "u1" },
    });
  });

  it("shows the members read-only to a person who may not update, and no picker without the permission to read users", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
      "GET /api/v1/departments/{departmentId}": () => sales,
      "GET /api/v1/departments/{departmentId}/members": () => members,
      "GET /api/v1/users": () => ({ items: [jana, petr], nextCursor: null }),
    });
    const view = render(
      <Wrapper client={client} permissions={["Identity.Departments.Read", "Identity.Users.Read"]}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    expect(await screen.findByText("jana@example.test")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove Jana" })).toBeNull();
    expect(screen.queryByLabelText("User to add")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Deactivate department" })).toBeNull();
    view.unmount();
    render(
      <Wrapper client={client} permissions={["Identity.Departments.Read", "Identity.Departments.Update"]}>
        <DepartmentsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Sales" }));
    expect(await screen.findByRole("button", { name: "Remove Jana" })).toBeTruthy();
    expect(screen.queryByLabelText("User to add")).toBeNull();
    expect(calls.filter((call) => call.path === "/api/v1/users").length).toBe(0);
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient({
      "GET /api/v1/departments": () => ({ items: [sales], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={all} culture="cs">
        <DepartmentsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Oddělení" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nové oddělení" })).toBeTruthy();
  });
});

const people = [
  { id: "11111111-aaaa-4aaa-8aaa-000000000001", displayName: "Jana Nováková" },
  { id: "22222222-bbbb-4bbb-8bbb-000000000002", displayName: "Petr Svoboda" },
  { id: "33333333-cccc-4ccc-8ccc-000000000003", displayName: null },
];

describe("PersonPicker", () => {
  const peopleClient = (more = false) =>
    fakeClient({
      "GET /api/v1/user-lookup": (options) => {
        const q = ((options?.query as { q?: string } | undefined)?.q ?? "").toLowerCase();
        return {
          items: people.filter((person) => q === "" || (person.displayName ?? "").toLowerCase().includes(q)),
          nextCursor: more ? "next" : null,
        };
      },
    });

  function Field(props: {
    readonly initial?: string;
    readonly onChange?: (id: string) => void;
    readonly fallback?: ReactNode | ((value: string) => ReactNode);
  }): ReactNode {
    const [value, setValue] = useState(props.initial ?? "");
    return (
      <PersonPicker
        id="owner"
        label="Owner"
        value={value}
        onChange={(id) => {
          setValue(id);
          props.onChange?.(id);
        }}
        fallback={props.fallback}
      />
    );
  }

  it("asks for 20 people, searches the name as typed and returns the id of the chosen one, shown by name", async () => {
    const { client, calls } = peopleClient();
    const chosen: string[] = [];
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field
          onChange={(id) => {
            chosen.push(id);
          }}
        />
      </Wrapper>,
    );
    const box = screen.getByLabelText<HTMLInputElement>("Owner");
    expect(box.getAttribute("role")).toBe("combobox");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    await screen.findByRole("option", { name: "Petr Svoboda" });
    expect(calls[0]?.path).toBe("/api/v1/user-lookup");
    expect(calls[0]?.options?.query).toEqual({ limit: 20 });
    fireEvent.change(box, { target: { value: "pet" } });
    await waitFor(() => {
      expect(calls.some((call) => (call.options?.query as { q?: string }).q === "pet")).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByRole("option", { name: "Jana Nováková" })).toBeNull();
    });
    expect(calls.every((call) => (call.options?.query as { limit: number }).limit === 20)).toBe(true);
    fireEvent.click(screen.getByRole("option", { name: "Petr Svoboda" }));
    expect(chosen).toEqual(["22222222-bbbb-4bbb-8bbb-000000000002"]);
    await waitFor(() => {
      expect(box.value).toBe("Petr Svoboda");
    });
  });

  it("waits for a pause in the typing: only the last text is searched", async () => {
    const { client, calls } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field />
      </Wrapper>,
    );
    const box = screen.getByLabelText("Owner");
    for (const text of ["j", "ja", "jan"]) {
      fireEvent.change(box, { target: { value: text } });
    }
    await screen.findByRole("option", { name: "Jana Nováková" });
    const queries = calls.map((call) => (call.options?.query as { q?: string }).q);
    expect(queries).toContain("jan");
    expect(queries).not.toContain("j");
    expect(queries).not.toContain("ja");
  });

  it("shows a person with no name as (no name) and the start of the id, and keeps the name of the chosen one", async () => {
    const { client } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field />
      </Wrapper>,
    );
    const box = screen.getByLabelText<HTMLInputElement>("Owner");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "(no name) 33333333" }));
    await waitFor(() => {
      expect(box.value).toBe("(no name) 33333333");
    });
  });

  it("shows the start of the id for a value it has not seen, until the search finds that person", async () => {
    const { client } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field initial="99999999-dddd-4ddd-8ddd-000000000009" />
      </Wrapper>,
    );
    const box = screen.getByLabelText<HTMLInputElement>("Owner");
    await waitFor(() => {
      expect(box.value).toBe("Person 99999999");
    });
  });

  it("names a value that is among the first matches by its name", async () => {
    const { client } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field initial="11111111-aaaa-4aaa-8aaa-000000000001" />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Owner").value).toBe("Jana Nováková");
    });
  });

  it("keeps the name of a value that was set before the first search when the typed text no longer matches it", async () => {
    const { client } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field initial="11111111-aaaa-4aaa-8aaa-000000000001" />
      </Wrapper>,
    );
    const box = screen.getByLabelText<HTMLInputElement>("Owner");
    await waitFor(() => {
      expect(box.value).toBe("Jana Nováková");
    });
    fireEvent.change(box, { target: { value: "pet" } });
    await screen.findByRole("option", { name: "Petr Svoboda" });
    fireEvent.blur(box);
    await waitFor(() => {
      expect(box.value).toBe("Jana Nováková");
    });
  });

  it("says that the matches are only the first ones when the backend has a next page", async () => {
    const { client } = peopleClient(true);
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]}>
        <Field />
      </Wrapper>,
    );
    fireEvent.keyDown(screen.getByLabelText("Owner"), { key: "ArrowDown" });
    await screen.findByRole("option", { name: "Petr Svoboda" });
    expect(screen.getByText(/type more of the name/)).toBeTruthy();
  });

  it("draws the fallback, and calls nothing, for a caller without Identity.People.Read", () => {
    const { client, calls } = peopleClient();
    render(
      <Wrapper client={client} permissions={["Identity.Users.Read"]}>
        <Field initial="abc" fallback={(id) => <p>Typed id: {id}</p>} />
      </Wrapper>,
    );
    expect(screen.getByText("Typed id: abc")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(calls.length).toBe(0);
  });

  it("draws nothing without the permission and without a fallback, and speaks Czech", async () => {
    const { client } = peopleClient();
    const view = render(
      <Wrapper client={client} permissions={[]}>
        <Field />
      </Wrapper>,
    );
    expect(view.container.textContent).toBe("");
    view.unmount();
    render(
      <Wrapper client={client} permissions={["Identity.People.Read"]} culture="cs">
        <Field />
      </Wrapper>,
    );
    fireEvent.keyDown(screen.getByLabelText("Owner"), { key: "ArrowDown" });
    expect(await screen.findByRole("listbox", { name: "Najít osobu" })).toBeTruthy();
    await screen.findByRole("option", { name: "(bez jména) 33333333" });
  });
});

describe("the permission Identity.People.Read in the roles screen", () => {
  it("is its own group, not a member of Identity.Users, and is ticked and locked on the Everyone role", async () => {
    const withPeople = {
      items: [
        { name: "Identity.Users", parent: null, module: "identity" },
        { name: "Identity.Users.Read", parent: "Identity.Users", module: "identity" },
        { name: "Identity.People.Read", parent: null, module: "identity" },
      ],
    };
    const { client, calls } = fakeClient({
      "GET /api/v1/roles": () => ({
        items: [{ ...everyone, permissions: ["Identity.People.Read"] }],
        nextCursor: null,
      }),
      "GET /api/v1/roles/{roleId}": () => ({ ...everyone, permissions: ["Identity.People.Read"] }),
      "GET /api/v1/permissions": () => withPeople,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <RolesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Everyone" }));
    const permissions = await screen.findByRole("region", { name: "Permissions" });
    const people = await within(permissions).findByLabelText<HTMLInputElement>("Identity.People.Read");
    expect(people.checked).toBe(true);
    expect(people.disabled).toBe(true);
    expect(within(permissions).getByLabelText<HTMLInputElement>("Identity.Users.Read").checked).toBe(false);
    // It sits in a fieldset of its own: the group Identity.Users does not contain it.
    const group = people.closest("fieldset");
    expect(group?.contains(within(permissions).getByLabelText("Identity.Users"))).toBe(false);
    expect(group?.contains(within(permissions).getByLabelText("Identity.Users.Read"))).toBe(false);
    fireEvent.click(people);
    expect(calls.some((call) => call.method === "POST" || call.method === "DELETE")).toBe(false);
  });
});
