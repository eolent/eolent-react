// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { AgreementPage } from "./agreement.tsx";
import { contractsMessages } from "./index.ts";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";

function pageAs(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[], userId: string) {
  render(
    <Providers client={client} permissions={permissions} messages={contractsMessages.en}>
      <AccessProvider access={createAccess({ tenantId: "00000000-0000-0000-0000-000000000000", permissions: [...permissions], features: {}, userId })}>
        <AgreementPage />
      </AccessProvider>
    </Providers>,
  );
}
import { ToastProvider } from "@eolent/shell";

afterEach(cleanup);
stubDialogs();

/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */
const fieldOf = (label: RegExp): HTMLElement => {
  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);
  if (found === undefined) throw new Error(`no field ${String(label)}`);
  return found;
};
const findField = (label: RegExp): Promise<HTMLElement> => waitFor(() => fieldOf(label));

const agreement = {
  id: "r1",
  title: "Sample title",
  ownerUserId: "33333333-3333-4333-8333-333333333333",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Contracts.Agreements.Read", "Contracts.Agreements.Create", "Contracts.Agreements.Update"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/users/{userId}": () => ({
    id: "33333333-3333-4333-8333-333333333333",
    email: "owner@example.com",
    displayName: "Sample Owner",
  }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={contractsMessages.en}>
      <AgreementPage />
    </Providers>,
  );
}

describe("the Agreement screens", () => {
  it("lists the agreements", async () => {
    const { client } = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
  });

  it("searches the list for what is typed in the search box", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(client, readAndCreate);
    fireEvent.change(await screen.findByRole("textbox", { name: "Search" }), { target: { value: "sample" } });
    await waitFor(() => {
      expect(calls.some((call) => (call.options?.query as { q?: string } | undefined)?.q === "sample")).toBe(true);
    });
  });
  it("shows the owner of each row by the name the users read gives, and by the id without it", async () => {
    const { client } = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(client, [...readAndCreate, "Identity.Users.Read"]);
    expect(await screen.findByText("Sample Owner")).toBeTruthy();
    cleanup();
    const without = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(without.client, readAndCreate);
    expect(await screen.findByText("33333333-3333-4333-8333-333333333333")).toBeTruthy();
    expect(without.calls.filter((c) => c.path === "/api/v1/users/{userId}")).toHaveLength(0);
  });

  it("offers the Mine and All choice only to a person who may read every record and is known, and Mine keeps their own rows", async () => {
    const other = { ...agreement, id: "r2", title: "Other row", ownerUserId: "55555555-5555-4555-8555-555555555555" };
    const { client } = fakeClient({ "GET /api/v1/agreements": list([agreement, other]) });
    pageAs(client, [...readAndCreate, "Contracts.Agreements.ReadAll"], "33333333-3333-4333-8333-333333333333");
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Other row" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "Other row" })).toBeNull();
    });
    expect(screen.getByRole("link", { name: "Sample title" })).toBeTruthy();
    cleanup();
    const unknown = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(unknown.client, [...readAndCreate, "Contracts.Agreements.ReadAll"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Records" })).toBeNull();
    cleanup();
    const own = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    pageAs(own.client, readAndCreate, "33333333-3333-4333-8333-333333333333");
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Records" })).toBeNull();
  });

  it("shows the owner of the open record as text and never as an input", async () => {
    const { client } = fakeClient({
      "GET /api/v1/agreements": list([agreement]),
      "GET /api/v1/agreements/{agreementId}": () => agreement,
    });
    page(client, [...readAndCreate, "Identity.Users.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const region = await screen.findByRole("region", { name: "Sample title" });
    await waitFor(() => {
      expect(region.textContent).toContain("Sample Owner");
    });
    expect(screen.queryAllByLabelText(/^Owner$/).filter((element) => element.closest("table, details") === null)).toHaveLength(0);
  });

  it("asks for no owner when a record is made: the server sets it", async () => {
    const { client } = fakeClient({ "GET /api/v1/agreements": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New agreement" }))[0] as HTMLElement);
    await screen.findAllByRole("button", { name: "Create" });
    expect(screen.queryAllByLabelText(/^Owner$/).filter((element) => element.closest("table, details") === null)).toHaveLength(0);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/agreements": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New agreement" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Title/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates an agreement with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/title", code: "Eolent.Validation.Required", detail: "Title is required." }] as never,
    });
    let attempts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": list([]),
      "POST /api/v1/agreements": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return agreement;
      },
      "GET /api/v1/agreements/{agreementId}": () => agreement,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New agreement" }))[0] as HTMLElement);
    fireEvent.change(fieldOf(/^Title/), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Title is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Title/), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
    });
    const posts = calls.filter((c) => c.method === "POST");
    const first = posts[0]?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    const second = posts[1]?.options as { headers: Record<string, string> };
    expect("ownerUserId" in first.body).toBe(false);
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes an agreement with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": list([agreement]),
      "GET /api/v1/agreements/{agreementId}": () => agreement,
      "PATCH /api/v1/agreements/{agreementId}": () => ({ ...agreement, title: "Edited", version: "v2" }),
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await findField(/^Title/);
    fireEvent.change(text, { target: { value: "Edited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((c) => c.method === "PATCH")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(patch.body).toEqual({ title: "Edited" });
    expect(patch.headers["If-Match"]).toBe('"v1"');
  });

  it("shows the open agreement as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/agreements": list([agreement]),
      "GET /api/v1/agreements/{agreementId}": () => agreement,
    });
    page(client, ["Contracts.Agreements.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/agreements": list([agreement]) });
    page(client, ["Contracts.Agreements.Read"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New agreement" })).toBeNull();
  });

  it("removes an agreement after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": list([agreement]),
      "GET /api/v1/agreements/{agreementId}": () => agreement,
      "DELETE /api/v1/agreements/{agreementId}": () => undefined,
    });
    page(client, ["Contracts.Agreements.Read", "Contracts.Agreements.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove agreement" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ agreementId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/agreements": list([agreement]),
      "GET /api/v1/agreements/{agreementId}": () => agreement,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  function softPage(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
    render(
      <Providers client={client} permissions={permissions} messages={contractsMessages.en}>
        <ToastProvider>
          <AgreementPage />
        </ToastProvider>
      </Providers>,
    );
  }
  const deletedAgreement = { ...agreement, deletedAt: "2026-11-27T10:00:00Z", deletedBy: "22222222-2222-4222-8222-222222222222" };
  const listOf = (options: Record<string, unknown> | undefined) => ({
    items: (options?.filter as { deleted?: string } | undefined)?.deleted === "true" ? [deletedAgreement] : [agreement],
    nextCursor: null,
  });
  const restoreCall = { method: "POST", path: "/api/v1/agreements/{agreementId}/actions/restore" };
  const called = (calls: readonly { method: string; path: string }[], call: { method: string; path: string }) =>
    calls.some((c) => c.method === call.method && c.path === call.path);

  it("offers Undo after a removal to a person who may restore, asks nothing first, and Undo restores the record", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": listOf,
      "GET /api/v1/agreements/{agreementId}": () => agreement,
      "DELETE /api/v1/agreements/{agreementId}": () => undefined,
      "POST /api/v1/agreements/{agreementId}/actions/restore": () => agreement,
    });
    softPage(client, ["Contracts.Agreements.Read", "Contracts.Agreements.Delete", "Contracts.Agreements.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    const restore = calls.find((c) => c.method === "POST")?.options as { path: Record<string, string> };
    expect(restore.path).toEqual({ agreementId: "r1" });
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it("asks first and offers no Undo and no Deleted view to a person who may not restore or purge", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": listOf,
      "GET /api/v1/agreements/{agreementId}": () => agreement,
      "DELETE /api/v1/agreements/{agreementId}": () => undefined,
    });
    softPage(client, ["Contracts.Agreements.Read", "Contracts.Agreements.Delete"]);
    expect(screen.queryByRole("button", { name: "Deleted" })).toBeNull();
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove agreement" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("shows the Deleted view to a person who may restore or purge, with Restore and Purge on its rows", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/agreements": listOf,
      "POST /api/v1/agreements/{agreementId}/actions/restore": () => agreement,
      "POST /api/v1/agreements/{agreementId}/actions/purge": () => undefined,
    });
    softPage(client, ["Contracts.Agreements.Read", "Contracts.Agreements.Restore", "Contracts.Agreements.Purge"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deleted" }));
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    expect(calls.some((c) => (c.options?.filter as { deleted?: string } | undefined)?.deleted === "true")).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Purge" }));
    expect(called(calls, { method: "POST", path: "/api/v1/agreements/{agreementId}/actions/purge" })).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Purge for good" }));
    await waitFor(() => {
      expect(called(calls, { method: "POST", path: "/api/v1/agreements/{agreementId}/actions/purge" })).toBe(true);
    });
  });

  it("shows a notice with Restore for a deleted record opened by its address, and the plain not found to anyone else", async () => {
    const notFound = new ApiError({
      type: "urn:eolent:error:Eolent.NotFound",
      title: "Not found",
      status: 404,
      code: "Eolent.NotFound",
      traceId: "t1",
    });
    const answers = {
      "GET /api/v1/agreements": listOf,
      "GET /api/v1/agreements/{agreementId}": () => {
        throw notFound;
      },
      "POST /api/v1/agreements/{agreementId}/actions/restore": () => agreement,
    };
    const first = fakeClient(answers);
    softPage(first.client, ["Contracts.Agreements.Read", "Contracts.Agreements.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByText("This record was deleted")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(first.calls, restoreCall)).toBe(true);
    });
    cleanup();
    const second = fakeClient(answers);
    softPage(second.client, ["Contracts.Agreements.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByText("Not found")).toBeTruthy();
    expect(screen.queryByText("This record was deleted")).toBeNull();
  });
});
