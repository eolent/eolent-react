// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { WorkItemPage } from "./work-item.tsx";
import { trackerMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */
const fieldOf = (label: RegExp): HTMLElement => {
  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);
  if (found === undefined) throw new Error(`no field ${String(label)}`);
  return found;
};
const findField = (label: RegExp): Promise<HTMLElement> => waitFor(() => fieldOf(label));

const workItem = {
  id: "r1",
  title: "Sample title",
  estimate: 3,
  cost: 12.5,
  done: false,
  due: "2026-01-31",
  closedAt: "2026-01-31T12:00:00Z",
  ticketId: "11111111-1111-4111-8111-111111111111",
  notes: "Sample notes",
  email: "Sample email",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Tracker.WorkItems.Read", "Tracker.WorkItems.Create", "Tracker.WorkItems.Update"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/tickets": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/tickets/{ticketId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={trackerMessages.en}>
      <WorkItemPage />
    </Providers>,
  );
}

describe("the WorkItem screens", () => {
  it("lists the work items", async () => {
    const { client } = fakeClient({ "GET /api/v1/workitems": list([workItem]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/workitems": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New work item" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Title/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a work item with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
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
      "GET /api/v1/workitems": list([]),
      "POST /api/v1/workitems": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return workItem;
      },
      "GET /api/v1/workitems/{workitemId}": () => workItem,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New work item" }))[0] as HTMLElement);
    fireEvent.change(await findField(/^Estimate/), { target: { value: "4" } });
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
    expect(first.body.estimate).toBe(4);
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes a work item with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/workitems": list([workItem]),
      "GET /api/v1/workitems/{workitemId}": () => workItem,
      "PATCH /api/v1/workitems/{workitemId}": () => ({ ...workItem, title: "Edited", version: "v2" }),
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

  it("shows the open work item as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/workitems": list([workItem]),
      "GET /api/v1/workitems/{workitemId}": () => workItem,
    });
    page(client, ["Tracker.WorkItems.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/workitems": list([workItem]) });
    page(client, ["Tracker.WorkItems.Read"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New work item" })).toBeNull();
  });

  it("removes a work item after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/workitems": list([workItem]),
      "GET /api/v1/workitems/{workitemId}": () => workItem,
      "DELETE /api/v1/workitems/{workitemId}": () => undefined,
    });
    page(client, ["Tracker.WorkItems.Read", "Tracker.WorkItems.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove work item" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ workitemId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/workitems": list([workItem]),
      "GET /api/v1/workitems/{workitemId}": () => workItem,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
