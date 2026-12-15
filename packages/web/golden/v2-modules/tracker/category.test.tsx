// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { CategoryPage } from "./category.tsx";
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

const category = {
  id: "r1",
  code: "Sample code",
  name: "Sample name",
  sortOrder: 3,
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Tracker.Categories.Read", "Tracker.Categories.Create", "Tracker.Categories.Update"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={trackerMessages.en}>
      <CategoryPage />
    </Providers>,
  );
}

describe("the Category screens", () => {
  it("lists the categories", async () => {
    const { client } = fakeClient({ "GET /api/v1/categories": list([category]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample name" })).toBeTruthy();
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/categories": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New category" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Code/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a category with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/name", code: "Eolent.Validation.Required", detail: "Name is required." }] as never,
    });
    let attempts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/categories": list([]),
      "POST /api/v1/categories": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return category;
      },
      "GET /api/v1/categories/{categoryId}": () => category,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New category" }))[0] as HTMLElement);
    fireEvent.change(await findField(/^Code/), { target: { value: "xxxxxx" } });
    fireEvent.change(await findField(/^Sort\ order/), { target: { value: "4" } });
    fireEvent.change(fieldOf(/^Name/), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Name is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Name/), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
    });
    const posts = calls.filter((c) => c.method === "POST");
    const first = posts[0]?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    const second = posts[1]?.options as { headers: Record<string, string> };
    expect(first.body.sortOrder).toBe(4);
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes a category with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/categories": list([category]),
      "GET /api/v1/categories/{categoryId}": () => category,
      "PATCH /api/v1/categories/{categoryId}": () => ({ ...category, name: "Edited", version: "v2" }),
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample name" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await findField(/^Name/);
    fireEvent.change(text, { target: { value: "Edited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((c) => c.method === "PATCH")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(patch.body).toEqual({ name: "Edited" });
    expect(patch.headers["If-Match"]).toBe('"v1"');
  });

  it("shows the open category as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/categories": list([category]),
      "GET /api/v1/categories/{categoryId}": () => category,
    });
    page(client, ["Tracker.Categories.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample name" }));
    const record = await screen.findByRole("region", { name: "Sample name" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/categories": list([category]) });
    page(client, ["Tracker.Categories.Read"]);
    expect(await screen.findByRole("link", { name: "Sample name" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New category" })).toBeNull();
  });

  it("removes a category after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/categories": list([category]),
      "GET /api/v1/categories/{categoryId}": () => category,
      "DELETE /api/v1/categories/{categoryId}": () => undefined,
    });
    page(client, ["Tracker.Categories.Read", "Tracker.Categories.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample name" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove category" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ categoryId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/categories": list([category]),
      "GET /api/v1/categories/{categoryId}": () => category,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample name" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample name" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
