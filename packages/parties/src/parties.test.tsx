// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { ErpClient } from "@eolent/api-client/erp";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  CompaniesPage,
  MembershipsPage,
  PartiesClientProvider,
  PeoplePage,
  RelationshipNamesPage,
  partiesMessages,
  partiesModule,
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

const acme = {
  id: "c1",
  name: "Acme",
  kind: "legalEntity",
  registrationNumber: "12345678",
  taxNumber: null,
  country: "CZ",
  email: null,
  phone: null,
  language: null,
  note: null,
  status: "active",
  isErased: false,
  addresses: [],
  version: "v1",
  createdAt: "2026-11-25T10:00:00Z",
  updatedAt: "2026-11-25T10:00:00Z",
};

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: ErpClient;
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
    } as unknown as ErpClient,
    calls,
  };
}

function Wrapper(props: {
  readonly client: ErpClient;
  readonly permissions: readonly string[];
  readonly children: ReactNode;
}): ReactNode {
  const translator = createTranslator({
    culture: "en",
    messages: partiesMessages.en ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <AccessProvider access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}>
        <PartiesClientProvider client={props.client}>{props.children}</PartiesClientProvider>
      </AccessProvider>
    </I18nProvider>
  );
}

const all = [
  "Parties.Companies.Read",
  "Parties.Companies.Create",
  "Parties.Companies.Update",
  "Parties.Companies.Deactivate",
  "Parties.Erase",
  "Parties.People.Read",
  "Parties.People.Create",
  "Parties.People.Update",
  "Parties.People.ConfirmDistinct",
];

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(partiesMessages.cs ?? {}).sort()).toEqual(
      Object.keys(partiesMessages.en ?? {}).sort(),
    );
  });
});

describe("the module", () => {
  it("registers in a registry with the permissions of the backend manifest, and every menu entry has a route", () => {
    const registry = createModuleRegistry();
    registry.register(partiesModule());
    const access = createAccess({ tenantId: "t", permissions: ["Parties.Companies.Read"], features: {} });
    expect(registry.routes(access).map((route) => route.path)).toEqual(["/companies", "/companies/:id"]);
    expect(registry.menu(access).map((item) => item.label)).toEqual(["parties.menu.companies"]);
    expect(registry.routes().length).toBe(6);
  });
});

describe("the companies screen", () => {
  it("lists the companies, searches with q and the state filter, and offers a new company only to who may create one", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
    });
    const view = render(
      <Wrapper client={client} permissions={["Parties.Companies.Read"]}>
        <CompaniesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Acme")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New company" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Search by name, number or e-mail"), { target: { value: "acm" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({
        query: { limit: 25, q: "acm" },
        filter: { status: "active" },
      });
    });
    fireEvent.change(screen.getByLabelText("Filter by State"), { target: { value: "active,deactivated" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: { status: "active,deactivated" } });
    });
    // The created column sorts the list: one click is ascending, the request carries it.
    fireEvent.click(screen.getByRole("button", { name: /Created/ }));
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ sort: ["createdAt"] });
    });
    view.unmount();
    render(
      <Wrapper client={client} permissions={all}>
        <CompaniesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "New company" })).toBeTruthy();
  });

  it("saves only the changed fields, with the version of the loaded company, and shows a refused change as stale with the typed input kept", async () => {
    let refuse = false;
    let current: Record<string, unknown> = acme;
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => current,
      "PATCH /api/v1/companies/{companyId}": () => {
        if (refuse) {
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return { ...acme, name: "Acme Ltd", version: "v2" };
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    const name = await screen.findByLabelText("Name");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
    fireEvent.change(name, { target: { value: "Acme Ltd" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Registration number" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.options).toMatchObject({
      path: { companyId: "c1" },
      body: { name: "Acme Ltd", registrationNumber: null },
      headers: { "If-Match": '"v1"' },
    });
    expect(Object.keys((patch?.options as { body: object }).body)).toEqual(["name", "registrationNumber"]);

    refuse = true;
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Acme Group" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Someone changed this record")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Acme Group");

    // Load the current version: the form stays mounted with what was typed, a field that was left alone takes the value somebody else saved, and the next save sends the new version.
    current = { ...acme, version: "v3", phone: "+420 111" };
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Load the current version" }));
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Phone").value).toBe("+420 111");
    });
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Acme Group");
    expect(screen.queryByText("Someone changed this record")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH").length).toBe(3);
    });
    const last = calls.filter((call) => call.method === "PATCH")[2];
    expect(last?.options).toMatchObject({ headers: { "If-Match": '"v3"' }, body: { name: "Acme Group" } });
    expect(Object.keys((last?.options as { body: object }).body)).toEqual(["name"]);
  });

  it("creates a company with an idempotency key, nulls for empty fields and the error of a field under it", async () => {
    let attempt = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => acme,
      "POST /api/v1/companies": () => {
        attempt += 1;
        if (attempt === 1) {
          throw problem(400, "Eolent.Validation", [
            { code: "Eolent.Validation.Required", pointer: "/name", detail: "A name is required." },
          ]);
        }
        return acme;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New company" }));
    const dialog = await screen.findByRole("dialog", { name: "New company", hidden: true });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByText("A name is required.")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Acme" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST").length).toBe(2);
    });
    const [first, second] = calls.filter((call) => call.method === "POST");
    expect(first?.options).toMatchObject({
      body: { name: null, kind: "legalEntity", registrationNumber: null },
    });
    expect(second?.options).toMatchObject({ body: { name: "Acme" } });
    // A retry after a refusal reuses the key, so it cannot create twice.
    expect((first?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBe(
      (second?.options as { headers: Record<string, string> }).headers["Idempotency-Key"],
    );
  });

  it("asks for the name before it erases, and sends the erase with the version and a key", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => acme,
      "POST /api/v1/companies/{companyId}/erase": () => ({ ...acme, isErased: true }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    // Each action says what it does, so that Deactivate and Erase are not mistaken for each other.
    expect(await screen.findByText(/Nothing is deleted, and it can be reactivated/)).toBeTruthy();
    expect(screen.getByText(/Removes the personal data for good/)).toBeTruthy();
    // The sentence also describes its button for assistive technology.
    const describedBy = screen.getByRole("button", { name: "Erase" }).getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy)?.textContent).toContain("Removes the personal data for good");
    fireEvent.click(await screen.findByRole("button", { name: "Erase" }));
    const dialog = await screen.findByRole("dialog", { name: "Erase Acme", hidden: true });
    const confirm = within(dialog).getByRole<HTMLButtonElement>("button", { name: "Erase" });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Name to confirm"), { target: { value: "Acme" } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/erase"))).toBe(true);
    });
    expect(calls.find((call) => call.path.endsWith("/erase"))?.options).toMatchObject({
      path: { companyId: "c1" },
      headers: { "If-Match": '"v1"' },
    });
  });
});

describe("deactivating a company", () => {
  it("asks first, does nothing on Cancel, and sends the deactivate with the version after Deactivate", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => acme,
      "POST /api/v1/companies/{companyId}/deactivate": () => ({ ...acme, status: "deactivated" }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Actions" }));
    fireEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    const question = await screen.findByRole("dialog", { name: "Deactivate Acme?", hidden: true });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.path.endsWith("/deactivate"))).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    const again = await screen.findByRole("dialog", { name: "Deactivate Acme?", hidden: true });
    fireEvent.click(within(again).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/deactivate"))).toBe(true);
    });
    expect(calls.find((call) => call.path.endsWith("/deactivate"))?.options).toMatchObject({
      path: { companyId: "c1" },
      headers: { "If-Match": '"v1"' },
    });
  });
});

describe("the hierarchy tab of a company", () => {
  const boss = {
    id: "m1",
    companyId: "c1",
    personId: "p1",
    relationshipNameId: "n1",
    position: "Director",
    validFrom: "2026-01-01",
    validTo: null,
    reportsToMembershipId: null,
    isCurrent: true,
    version: "v1",
    createdAt: "x",
    updatedAt: "x",
  };
  const report = { ...boss, id: "m2", personId: "p2", position: "Clerk", reportsToMembershipId: "m1" };
  const answers = (): Record<string, (options: Record<string, unknown> | undefined) => unknown> => ({
    "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
    "GET /api/v1/companies/{companyId}": () => acme,
    // The report comes first in the answer: the tree still puts the manager above.
    "GET /api/v1/companies/{companyId}/hierarchy": () => ({ items: [report, boss] }),
    "GET /api/v1/relationship-names": () => ({
      items: [{ id: "n1", code: "employee", isActive: true, texts: { en: "Employee" }, version: "v1" }],
      nextCursor: null,
    }),
    "GET /api/v1/people/{personId}": (options) => ({
      id: (options?.path as { personId: string }).personId,
      firstName: "Jan",
      lastName: (options?.path as { personId: string }).personId === "p1" ? "Nowak" : "Svoboda",
    }),
  });

  it("indents each membership under the one it reports to, and asks for a day or the whole history", async () => {
    const { client, calls } = fakeClient(answers());
    render(
      <Wrapper client={client} permissions={["Parties.Companies.Read", "Parties.Memberships.Read"]}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Reporting" }));
    const list = await screen.findByRole("list", { name: "Reporting" });
    await waitFor(() => {
      expect(
        within(list)
          .getAllByRole("listitem")
          .map((item) => item.getAttribute("data-depth")),
      ).toEqual(["0", "1"]);
    });
    await waitFor(() => {
      expect(within(list).getAllByRole("listitem")[0]?.textContent).toContain("Nowak Jan, Director");
    });
    expect(within(list).getAllByRole("listitem")[1]?.textContent).toContain("Svoboda Jan, Clerk");
    expect(calls.find((call) => call.path.endsWith("/hierarchy"))?.options).toMatchObject({
      path: { companyId: "c1" },
      query: {},
    });
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "all" } });
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/hierarchy")).at(-1)?.options).toMatchObject({
        query: { asOf: "all" },
      });
    });
    const before = calls.filter((call) => call.path.endsWith("/hierarchy")).length;
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "day" } });
    // No day yet: nothing is asked, and the list says so instead of showing today's tree.
    expect(await screen.findByText("Choose a day to see who reported to whom on it.")).toBeTruthy();
    expect(calls.filter((call) => call.path.endsWith("/hierarchy")).length).toBe(before);
    expect(screen.queryByRole("list", { name: "Reporting" })).toBeNull();
    fireEvent.change(await screen.findByLabelText("Day"), { target: { value: "2026-03-01" } });
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/hierarchy")).at(-1)?.options).toMatchObject({
        query: { asOf: "2026-03-01" },
      });
    });
  });

  it("has no Reporting tab for who may not read memberships", async () => {
    const { client } = fakeClient(answers());
    render(
      <Wrapper client={client} permissions={["Parties.Companies.Read"]}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    await screen.findByRole("tab", { name: "Details" });
    expect(screen.queryByRole("tab", { name: "Reporting" })).toBeNull();
  });
});

describe("the people screen", () => {
  const jan = {
    id: "p1",
    firstName: "Jan",
    lastName: "Nowak",
    title: null,
    email: null,
    phone: null,
    language: null,
    note: null,
    status: "active",
    isErased: false,
    linkedCompanyId: null,
    companyIds: [],
    version: "v1",
    createdAt: "x",
    updatedAt: "x",
  };

  it("offers the confirmation of a namesake only after the backend says the name exists, and only to who may confirm", async () => {
    let first = true;
    const { client, calls } = fakeClient({
      "GET /api/v1/people": () => ({ items: [jan], nextCursor: null }),
      "GET /api/v1/people/{personId}": () => jan,
      "POST /api/v1/people": () => {
        if (first) {
          first = false;
          throw problem(400, "Eolent.Validation", [
            {
              code: "Parties.Person.NameExists",
              pointer: "/lastName",
              detail: "A person with this name exists.",
            },
          ]);
        }
        return jan;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <PeoplePage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New person" }));
    const dialog = await screen.findByRole("dialog", { name: "New person", hidden: true });
    expect(within(dialog).queryByLabelText("This is a different person with the same name")).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("First name"), { target: { value: "Jan" } });
    fireEvent.change(within(dialog).getByLabelText("Last name"), { target: { value: "Nowak" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    fireEvent.click(await within(dialog).findByLabelText("This is a different person with the same name"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST").length).toBe(2);
    });
    expect(calls.filter((call) => call.method === "POST")[1]?.options).toMatchObject({
      body: { firstName: "Jan", lastName: "Nowak", confirmDistinct: true },
    });
  });
});

describe("the memberships screen", () => {
  const membership = {
    id: "m1",
    companyId: "c1",
    personId: "p1",
    relationshipNameId: "n1",
    position: "Director",
    validFrom: "2026-01-01",
    validTo: null,
    reportsToMembershipId: null,
    isCurrent: true,
    version: "v1",
    createdAt: "x",
    updatedAt: "x",
  };
  const answers = (
    names: unknown,
  ): Record<string, (options: Record<string, unknown> | undefined) => unknown> => ({
    "GET /api/v1/memberships": () => ({ items: [membership], nextCursor: null }),
    "GET /api/v1/companies": () => ({ items: [{ ...acme, status: "deactivated" }], nextCursor: null }),
    "GET /api/v1/companies/{companyId}": () => ({ ...acme, status: "deactivated" }),
    "GET /api/v1/people": () => ({
      items: [{ id: "p1", firstName: "Jan", lastName: "Nowak" }],
      nextCursor: null,
    }),
    "GET /api/v1/people/{personId}": () => ({ id: "p1", firstName: "Jan", lastName: "Nowak" }),
    "GET /api/v1/relationship-names": () => names,
  });

  it("names a membership of a deactivated company and a deactivated relationship name, and offers only the active names for a new one", async () => {
    const { client, calls } = fakeClient(
      answers({
        items: [
          { id: "n1", code: "director", isActive: false, texts: { en: "Director" }, version: "v1" },
          { id: "n2", code: "owner", isActive: true, texts: { en: "Owner" }, version: "v1" },
        ],
        nextCursor: null,
      }),
    );
    render(
      <Wrapper client={client} permissions={["Parties.Memberships.Read", "Parties.Memberships.Create"]}>
        <MembershipsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("Director, Director")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByText("Acme").some((element) => element.tagName === "TD")).toBe(true);
    });
    expect(calls.some((call) => call.path === "/api/v1/companies/{companyId}")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "New membership" }));
    const dialog = await screen.findByRole("dialog", { name: "New membership", hidden: true });
    const options = within(within(dialog).getByLabelText("Relationship"))
      .getAllByRole("option", { hidden: true })
      .map((option) => option.textContent);
    expect(options).toEqual(["", "Owner"]);
  });

  it("shows the failure of the lookups with a retry instead of empty selects", async () => {
    const { client } = fakeClient({
      ...answers({ items: [] }),
      "GET /api/v1/people": () => {
        throw problem(503, "Eolent.Unavailable");
      },
    });
    render(
      <Wrapper client={client} permissions={["Parties.Memberships.Read"]}>
        <MembershipsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("a change that was refused because the record changed", () => {
  it("editing a person keeps what was typed through a reload and sends the new version", async () => {
    const jan = {
      id: "p1",
      firstName: "Jan",
      lastName: "Nowak",
      title: null,
      email: null,
      phone: null,
      language: null,
      note: null,
      status: "active",
      isErased: false,
      linkedCompanyId: null,
      companyIds: [],
      version: "v1",
      createdAt: "x",
      updatedAt: "x",
    };
    let current: Record<string, unknown> = jan;
    let refuse = true;
    const { client, calls } = fakeClient({
      "GET /api/v1/people": () => ({ items: [jan], nextCursor: null }),
      "GET /api/v1/people/{personId}": () => current,
      "PATCH /api/v1/people/{personId}": () => {
        if (refuse) {
          refuse = false;
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <PeoplePage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Nowak Jan" }));
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Dr." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    current = { ...jan, version: "v2", email: "jan@example.com" };
    fireEvent.click(await screen.findByRole("button", { name: "Load the current version" }));
    await waitFor(() => {
      expect(screen.getByRole<HTMLInputElement>("textbox", { name: "E-mail" }).value).toBe("jan@example.com");
    });
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Dr.");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH").length).toBe(2);
    });
    expect(calls.filter((call) => call.method === "PATCH")[1]?.options).toMatchObject({
      headers: { "If-Match": '"v2"' },
      body: { title: "Dr." },
    });
  });

  it("a form of a user without the permission to change does not submit", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => acme,
    });
    render(
      <Wrapper client={client} permissions={["Parties.Companies.Read"]}>
        <CompaniesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
    const name = await screen.findByLabelText<HTMLInputElement>("Name");
    expect(name.disabled).toBe(true);
    const form = name.closest("form");
    if (form === null) {
      throw new Error("no form");
    }
    fireEvent.submit(form);
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("renaming a relationship name sends the new version after the reload and keeps what was typed", async () => {
    let version = "v1";
    let refuse = true;
    const { client, calls } = fakeClient({
      "GET /api/v1/relationship-names": () => ({
        items: [{ id: "n1", code: "owner", isActive: true, texts: { en: "Owner" }, version }],
        nextCursor: null,
      }),
      "PATCH /api/v1/relationship-names/{relationshipNameId}": () => {
        if (refuse) {
          refuse = false;
          version = "v2";
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return { id: "n1", code: "owner", isActive: true, texts: { en: "Boss" }, version: "v3" };
      },
    });
    render(
      <Wrapper client={client} permissions={["Parties.RelationshipNames.Manage"]}>
        <RelationshipNamesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("Name in en"), { target: { value: "Boss" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Load the current version" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "GET").length).toBe(2);
    });
    await waitFor(() => {
      expect(within(dialog).getByLabelText<HTMLInputElement>("Name in en").value).toBe("Boss");
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH").length).toBe(2);
    });
    const [first, second] = calls.filter((call) => call.method === "PATCH");
    expect(first?.options).toMatchObject({ headers: { "If-Match": '"v1"' } });
    expect(second?.options).toMatchObject({
      headers: { "If-Match": '"v2"' },
      body: { texts: { en: "Boss", cs: null } },
    });
  });

  it("ending a membership reads only that membership again, keeps the typed day and sends the new version", async () => {
    const membership = {
      id: "m1",
      companyId: "c1",
      personId: "p1",
      relationshipNameId: "n1",
      position: null,
      validFrom: "2026-01-01",
      validTo: null,
      reportsToMembershipId: null,
      isCurrent: true,
      version: "v1",
      createdAt: "x",
      updatedAt: "x",
    };
    let refuse = true;
    const { client, calls } = fakeClient({
      "GET /api/v1/memberships": () => ({ items: [membership], nextCursor: null }),
      "GET /api/v1/memberships/{membershipId}": () => ({ ...membership, version: "v2" }),
      "GET /api/v1/companies": () => ({ items: [acme], nextCursor: null }),
      "GET /api/v1/people": () => ({
        items: [{ id: "p1", firstName: "Jan", lastName: "Nowak" }],
        nextCursor: null,
      }),
      "GET /api/v1/relationship-names": () => ({
        items: [{ id: "n1", code: "owner", isActive: true, texts: { en: "Owner" }, version: "v1" }],
      }),
      "POST /api/v1/memberships/{membershipId}/end": () => {
        if (refuse) {
          refuse = false;
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return { ...membership, validTo: "2026-06-30", version: "v3" };
      },
    });
    render(
      <Wrapper client={client} permissions={["Parties.Memberships.Read", "Parties.Memberships.End"]}>
        <MembershipsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "End" }));
    const dialog = await screen.findByRole("dialog", { name: "End", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("To"), { target: { value: "2026-06-30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Load the current version" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path === "/api/v1/memberships/{membershipId}")).toBe(true);
    });
    expect(within(dialog).getByLabelText<HTMLInputElement>("To").value).toBe("2026-06-30");
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/end")).length).toBe(2);
    });
    expect(calls.filter((call) => call.path.endsWith("/end"))[1]?.options).toMatchObject({
      headers: { "If-Match": '"v2"' },
      body: { validTo: "2026-06-30" },
    });
  });
});

describe("the record searches of the palette", () => {
  it("finds companies and people with the backend's q and gives the path of their pages", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme Ltd" }], nextCursor: null }),
      "GET /api/v1/people": () => ({
        items: [{ id: "p1", firstName: "Una", lastName: "Novak", email: "una@example.com" }],
        nextCursor: null,
      }),
    });
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
      <Wrapper client={client} permissions={[]}>
        {children}
      </Wrapper>
    );
    const [companies, people] = partiesModule().search ?? [];
    const signal = new AbortController().signal;
    const company = renderHook(() => companies?.useSearch(), { wrapper }).result.current;
    const person = renderHook(() => people?.useSearch(), { wrapper }).result.current;
    expect(await company?.("acme", signal)).toEqual([{ id: "c1", label: "Acme Ltd", path: "/companies/c1" }]);
    expect(await person?.("una", signal)).toEqual([
      { id: "p1", label: "Una Novak", detail: "una@example.com", path: "/people/p1" },
    ]);
    expect(calls.map((call) => call.options?.query)).toEqual([
      { limit: 5, q: "acme" },
      { limit: 5, q: "una" },
    ]);
    expect(companies?.permission).toBe("Parties.Companies.Read");
    expect(people?.permission).toBe("Parties.People.Read");
  });
});
