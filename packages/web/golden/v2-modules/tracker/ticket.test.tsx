// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { TicketPage } from "./ticket.tsx";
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

const ticket = {
  id: "r1",
  title: "Sample title",
  status: "Open",
  priority: "Low",
  categoryId: "11111111-1111-4111-8111-111111111111",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Tracker.Tickets.Read", "Tracker.Tickets.Create", "Tracker.Tickets.Update", "Tracker.Categories.Read"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/categories": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/categories/{categoryId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={trackerMessages.en}>
      <TicketPage />
    </Providers>,
  );
}

describe("the Ticket screens", () => {
  it("lists the tickets", async () => {
    const { client } = fakeClient({ "GET /api/v1/tickets": list([ticket]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
  });
  it("shows the category of a row by its name, as a link to its page", async () => {
    const { client } = fakeClient({ "GET /api/v1/tickets": list([ticket]) });
    page(client, readAndCreate);
    await waitFor(() => {
      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/categories/11111111-1111-4111-8111-111111111111");
      expect(links.length).toBeGreaterThan(0);
      expect(links.every((l) => l.textContent === "Sample name")).toBe(true);
    });
  });

  it("shows the category of the open record by its name, as a link to its page", async () => {
    const { client } = fakeClient({
      "GET /api/v1/tickets": list([ticket]),
      "GET /api/v1/tickets/{ticketId}": () => ticket,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/categories/11111111-1111-4111-8111-111111111111");
    expect(link?.textContent).toBe("Sample name");
  });

  it("reads no category for a person who may not read them, and shows the id", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/tickets": list([ticket]) });
    page(client, readAndCreate.filter((p) => p !== "Tracker.Categories.Read"));
    expect((await screen.findAllByText("11111111-1111-4111-8111-111111111111")).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.path === "/api/v1/categories/{categoryId}")).toHaveLength(0);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/tickets": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New ticket" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Title/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a ticket with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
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
      "GET /api/v1/tickets": list([]),
      "POST /api/v1/tickets": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return ticket;
      },
      "GET /api/v1/tickets/{ticketId}": () => ticket,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New ticket" }))[0] as HTMLElement);
    fireEvent.change(await findField(/^Status/), { target: { value: "Open" } });
    await waitFor(() => {
      expect(fieldOf(/^Category$/).textContent).toContain("Sample name");
    });
    fireEvent.change(fieldOf(/^Category$/), { target: { value: "11111111-1111-4111-8111-111111111111" } });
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
    expect(first.body.categoryId).toBe("11111111-1111-4111-8111-111111111111");
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes a ticket with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tickets": list([ticket]),
      "GET /api/v1/tickets/{ticketId}": () => ticket,
      "PATCH /api/v1/tickets/{ticketId}": () => ({ ...ticket, title: "Edited", version: "v2" }),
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

  it("shows the open ticket as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/tickets": list([ticket]),
      "GET /api/v1/tickets/{ticketId}": () => ticket,
    });
    page(client, ["Tracker.Tickets.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/tickets": list([ticket]) });
    page(client, ["Tracker.Tickets.Read"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New ticket" })).toBeNull();
  });

  it("removes a ticket after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tickets": list([ticket]),
      "GET /api/v1/tickets/{ticketId}": () => ticket,
      "DELETE /api/v1/tickets/{ticketId}": () => undefined,
    });
    page(client, ["Tracker.Tickets.Read", "Tracker.Tickets.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove ticket" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ ticketId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/tickets": list([ticket]),
      "GET /api/v1/tickets/{ticketId}": () => ticket,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
