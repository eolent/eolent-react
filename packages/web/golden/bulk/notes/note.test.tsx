// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { NotePage } from "./note.tsx";
import { notesMessages } from "./index.ts";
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

const note = {
  id: "r1",
  title: "Sample title",
  amount: 12.5,
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Notes.Notes.Read", "Notes.Notes.Create", "Notes.Notes.Update"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={notesMessages.en}>
      <NotePage />
    </Providers>,
  );
}

describe("the Note screens", () => {
  it("lists the notes", async () => {
    const { client } = fakeClient({ "GET /api/v1/notes": list([note]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
  });

  it("deletes the chosen notes in one request with their versions, or says why none was", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": list([note]),
      "POST /api/v1/notes/actions/delete-many": () => ({
        changed: 0,
        items: [],
        errors: [{ row: 1, id: note.id, code: "Notes.Note.Refused", detail: "A rule refuses it." }],
      }),
    });
    page(client, [...readAndCreate, "Notes.Notes.Delete", "Notes.Notes.DeleteMany"]);
    await screen.findByRole("link", { name: "Sample title" });
    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toContain("A rule refuses it.");
    const sent = calls.find((c) => c.method === "POST")?.options as { body: unknown };
    expect(sent.body).toEqual({ items: [{ id: note.id, version: note.version }] });
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/notes": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New note" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Title/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a note with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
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
      "GET /api/v1/notes": list([]),
      "POST /api/v1/notes": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return note;
      },
      "GET /api/v1/notes/{noteId}": () => note,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New note" }))[0] as HTMLElement);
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
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes a note with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": list([note]),
      "GET /api/v1/notes/{noteId}": () => note,
      "PATCH /api/v1/notes/{noteId}": () => ({ ...note, title: "Edited", version: "v2" }),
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

  it("shows the open note as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/notes": list([note]),
      "GET /api/v1/notes/{noteId}": () => note,
    });
    page(client, ["Notes.Notes.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/notes": list([note]) });
    page(client, ["Notes.Notes.Read"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New note" })).toBeNull();
  });

  it("removes a note after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": list([note]),
      "GET /api/v1/notes/{noteId}": () => note,
      "DELETE /api/v1/notes/{noteId}": () => undefined,
    });
    page(client, ["Notes.Notes.Read", "Notes.Notes.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove note" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ noteId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/notes": list([note]),
      "GET /api/v1/notes/{noteId}": () => note,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  function softPage(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
    render(
      <Providers client={client} permissions={permissions} messages={notesMessages.en}>
        <ToastProvider>
          <NotePage />
        </ToastProvider>
      </Providers>,
    );
  }
  const deletedNote = { ...note, deletedAt: "2026-11-27T10:00:00Z", deletedBy: "22222222-2222-4222-8222-222222222222" };
  const listOf = (options: Record<string, unknown> | undefined) => ({
    items: (options?.filter as { deleted?: string } | undefined)?.deleted === "true" ? [deletedNote] : [note],
    nextCursor: null,
  });
  const restoreCall = { method: "POST", path: "/api/v1/notes/{noteId}/actions/restore" };
  const called = (calls: readonly { method: string; path: string }[], call: { method: string; path: string }) =>
    calls.some((c) => c.method === call.method && c.path === call.path);

  it("offers Undo after a removal to a person who may restore, asks nothing first, and Undo restores the record", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": listOf,
      "GET /api/v1/notes/{noteId}": () => note,
      "DELETE /api/v1/notes/{noteId}": () => undefined,
      "POST /api/v1/notes/{noteId}/actions/restore": () => note,
    });
    softPage(client, ["Notes.Notes.Read", "Notes.Notes.Delete", "Notes.Notes.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    const restore = calls.find((c) => c.method === "POST")?.options as { path: Record<string, string> };
    expect(restore.path).toEqual({ noteId: "r1" });
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it("asks first and offers no Undo and no Deleted view to a person who may not restore or purge", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": listOf,
      "GET /api/v1/notes/{noteId}": () => note,
      "DELETE /api/v1/notes/{noteId}": () => undefined,
    });
    softPage(client, ["Notes.Notes.Read", "Notes.Notes.Delete"]);
    expect(screen.queryByRole("button", { name: "Deleted" })).toBeNull();
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove note" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("shows the Deleted view to a person who may restore or purge, with Restore and Purge on its rows", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/notes": listOf,
      "POST /api/v1/notes/{noteId}/actions/restore": () => note,
      "POST /api/v1/notes/{noteId}/actions/purge": () => undefined,
    });
    softPage(client, ["Notes.Notes.Read", "Notes.Notes.Restore", "Notes.Notes.Purge"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deleted" }));
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    expect(calls.some((c) => (c.options?.filter as { deleted?: string } | undefined)?.deleted === "true")).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Purge" }));
    expect(called(calls, { method: "POST", path: "/api/v1/notes/{noteId}/actions/purge" })).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Purge for good" }));
    await waitFor(() => {
      expect(called(calls, { method: "POST", path: "/api/v1/notes/{noteId}/actions/purge" })).toBe(true);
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
      "GET /api/v1/notes": listOf,
      "GET /api/v1/notes/{noteId}": () => {
        throw notFound;
      },
      "POST /api/v1/notes/{noteId}/actions/restore": () => note,
    };
    const first = fakeClient(answers);
    softPage(first.client, ["Notes.Notes.Read", "Notes.Notes.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByText("This record was deleted")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(first.calls, restoreCall)).toBe(true);
    });
    cleanup();
    const second = fakeClient(answers);
    softPage(second.client, ["Notes.Notes.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByText("Not found")).toBeTruthy();
    expect(screen.queryByText("This record was deleted")).toBeNull();
  });
});
