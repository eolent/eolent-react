// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  MissingClientError,
  TenantsClientProvider,
  TenantsPage,
  tenantsMessages,
  tenantsModule,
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

const initech = {
  id: "t1",
  slug: "initech",
  name: "Initech",
  status: "active",
  suspendedAt: null,
  version: "v1",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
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
    messages: tenantsMessages[culture] ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <TenantsClientProvider client={props.client}>{props.children}</TenantsClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const all = [
  "Tenants.Tenants.Read",
  "Tenants.Tenants.Create",
  "Tenants.Tenants.Update",
  "Tenants.Tenants.Suspend",
  "Identity.TenantAdministrators.Invite",
];

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(tenantsMessages.cs ?? {}).sort()).toEqual(
      Object.keys(tenantsMessages.en ?? {}).sort(),
    );
  });
});

describe("the module", () => {
  it("registers with the host permission of the backend manifest and shows nothing to a person who does not hold it (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(tenantsModule());
    const reading = createAccess({ tenantId: "t", permissions: ["Tenants.Tenants.Read"], features: {} });
    expect(registry.routes(reading).map((route) => route.path)).toEqual(["/tenants", "/tenants/:id"]);
    expect(registry.menu(reading).map((item) => item.label)).toEqual(["tenants.menu.tenants"]);
    for (const permissions of [[], ["Tenants.Tenants"], ["Tenants.Tenant.Read"], ["tenants.tenants.read"]]) {
      const access = createAccess({ tenantId: "t", permissions, features: {} });
      expect(registry.routes(access)).toEqual([]);
      expect(registry.menu(access)).toEqual([]);
    }
  });
});

describe("the tenants screen", () => {
  it("lists the tenants with their state, searches with q and filters by state, and offers a new tenant only to who may create one", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
    });
    const view = render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read"]}>
        <TenantsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Initech")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /initech/i })).getByText("Active")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New tenant" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Search by name or slug"), { target: { value: "init" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ query: { limit: 25, q: "init" } });
    });
    fireEvent.change(screen.getByLabelText("Filter by State"), { target: { value: "suspended" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: { status: "suspended" } });
    });
    // The created column sorts the list: one click is ascending, the request carries it.
    fireEvent.click(screen.getByRole("button", { name: /Created/ }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ sort: ["createdAt"] });
    });
    view.unmount();
    render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "New tenant" })).toBeTruthy();
  });

  it("checks the slug and the name before it sends anything, then creates with an idempotency key and the administrator's address, once for a double click, and shows the id of the new tenant", async () => {
    let posts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
      "POST /api/v1/tenants": async () => {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return initech;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New tenant" }));
    const dialog = await screen.findByRole("dialog", { name: "New tenant", hidden: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect((await within(dialog).findAllByText("This field is required.")).length).toBe(2);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("Slug"));
    });
    fireEvent.change(within(dialog).getByLabelText("Slug"), { target: { value: "initech" } });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Initech" } });
    fireEvent.change(within(dialog).getByLabelText("First administrator's e-mail"), {
      target: { value: "admin@initech.test" },
    });
    const button = within(dialog).getByRole("button", { name: "Create" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(posts).toBe(1);
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({
      body: { slug: "initech", name: "Initech", administrator: { email: "admin@initech.test" } },
    });
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
    // The new tenant opens with its id, which the identity provider needs.
    expect(await screen.findByText("t1")).toBeTruthy();
    expect(screen.getByText(/must put this id into the tokens/)).toBeTruthy();
  });

  it("creates a tenant with no administrator when the address is left empty", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
      "POST /api/v1/tenants": () => initech,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New tenant" }));
    const dialog = await screen.findByRole("dialog", { name: "New tenant", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("Slug"), { target: { value: "initech" } });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Initech" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      body: { slug: "initech", name: "Initech", administrator: null },
    });
  });

  it("shows the refusal of the backend under the field and focuses it", async () => {
    const { client } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [], nextCursor: null }),
      "POST /api/v1/tenants": () => {
        throw problem(400, "Eolent.Validation", [
          { code: "Tenants.Slug.Taken", pointer: "/slug", detail: "That slug is taken." },
        ]);
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New tenant" }));
    const dialog = await screen.findByRole("dialog", { name: "New tenant", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("Slug"), { target: { value: "initech" } });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Initech" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("That slug is taken.")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByLabelText("Slug"));
    });
  });

  it("shows the tenant as a read view: its state beside the name, the id with a copy button and the reason it matters", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { client } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
    });
    render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read"]}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    const detail = await screen.findByRole("region", { name: "Initech Active" });
    expect(within(detail).getByText("initech")).toBeTruthy();
    expect(within(detail).getByText("t1")).toBeTruthy();
    expect(within(detail).getByText(/claim tenant_id/)).toBeTruthy();
    // No form: a value is never an input in the read view.
    expect(within(detail).queryByRole("textbox")).toBeNull();
    fireEvent.click(within(detail).getByRole("button", { name: "Copy Tenant id" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("t1");
    });
  });

  it("offers no copy button, and still shows the id, when there is no Clipboard API", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const { client } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
    });
    render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read"]}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    expect(await screen.findByText("t1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy Tenant id" })).toBeNull();
  });

  it("renames with the version of the loaded tenant, only the changed field, and keeps the typed input on a refused change", async () => {
    let refuse = false;
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
      "PATCH /api/v1/tenants/{tenantId}": () => {
        if (refuse) {
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return { ...initech, name: "Initech Ltd", version: "v2" };
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Initech Ltd" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.options).toMatchObject({
      path: { tenantId: "t1" },
      body: { name: "Initech Ltd" },
      headers: { "If-Match": '"v1"' },
    });
    expect(Object.keys((patch?.options as { body: object }).body)).toEqual(["name"]);
    refuse = true;
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Initech Group" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This record changed meanwhile")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Initech Group");
  });

  it("shows no Edit to a person who may not update", async () => {
    const { client } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
    });
    render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read"]}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    await screen.findByRole("region", { name: "Initech Active" });
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByLabelText("Name")).toBeNull();
  });

  it("invites an administrator with one call, treats the empty answer as done, and shows the part only to who may invite", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => initech,
      "POST /api/v1/tenants/{tenantId}/administrators": () => undefined,
    });
    const view = render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    const part = await screen.findByRole("region", { name: "Administrators" });
    fireEvent.click(within(part).getByRole("button", { name: "Invite administrator" }));
    expect(await screen.findByText("This field is required.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "boss@initech.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Invite administrator" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      path: { tenantId: "t1" },
      body: { email: "boss@initech.test" },
    });
    // 204 is a success: the address is cleared and the saved notice shows.
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("E-mail").value).toBe("");
    });
    expect(await screen.findByText("The invitation is saved.")).toBeTruthy();
    view.unmount();
    render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read", "Tenants.Tenants.Suspend"]}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    await screen.findByRole("button", { name: "Suspend tenant" });
    expect(screen.queryByRole("region", { name: "Administrators" })).toBeNull();
  });

  it("asks before it suspends, does nothing on Cancel, reactivates without asking, and hides the action from who may not suspend", async () => {
    let current: Record<string, unknown> = initech;
    const { client, calls } = fakeClient({
      "GET /api/v1/tenants": () => ({ items: [current], nextCursor: null }),
      "GET /api/v1/tenants/{tenantId}": () => current,
      "POST /api/v1/tenants/{tenantId}/actions/suspend": () => {
        current = { ...initech, status: "suspended", suspendedAt: "2026-11-27T10:00:00Z", version: "v2" };
        return current;
      },
      "POST /api/v1/tenants/{tenantId}/actions/reactivate": () => {
        current = { ...initech, version: "v3" };
        return current;
      },
    });
    const view = render(
      <Wrapper client={client} permissions={all}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    expect(screen.queryByRole("button", { name: "Reactivate tenant" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Suspend tenant" }));
    const question = await screen.findByRole("dialog", { name: "Suspend Initech?", hidden: true });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.path.endsWith("/suspend"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Suspend tenant" }));
    const again = await screen.findByRole("dialog", { name: "Suspend Initech?", hidden: true });
    fireEvent.click(within(again).getByRole("button", { name: "Suspend tenant" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/suspend"))).toBe(true);
    });
    expect(await screen.findByText("The tenant is suspended.")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Reactivate tenant" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/reactivate"))).toBe(true);
    });
    expect(await screen.findByText("The tenant is active again.")).toBeTruthy();
    view.unmount();
    current = initech;
    render(
      <Wrapper client={client} permissions={["Tenants.Tenants.Read"]}>
        <TenantsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Initech" }));
    await screen.findByRole("region", { name: "Initech Active" });
    expect(screen.queryByRole("button", { name: "Suspend tenant" })).toBeNull();
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient({ "GET /api/v1/tenants": () => ({ items: [initech], nextCursor: null }) });
    render(
      <Wrapper client={client} permissions={all} culture="cs">
        <TenantsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Tenanti" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nový tenant" })).toBeTruthy();
  });

  it("fails loudly without a client provider", () => {
    expect(() => {
      render(
        <I18nProvider
          translator={createTranslator({
            culture: "en",
            messages: tenantsMessages.en ?? {},
            fallback: shellMessages,
          })}
        >
          <TenantsPage />
        </I18nProvider>,
      );
    }).toThrow(MissingClientError);
  });
});
