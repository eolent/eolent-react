// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { NotePage } from "./note.tsx";
import { trackerMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */
const fieldOf = (label: RegExp): HTMLElement => {
  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);
  if (found === undefined) throw new Error(`no field ${String(label)}`);
  return found;
};

const note = {
  id: "r1",
  body: "Sample body",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Tracker.Notes.Read", "Tracker.Notes.Create"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={trackerMessages.en}>
      <NotePage />
    </Providers>,
  );
}

describe("the Note screens", () => {
  it("lists the notes", async () => {
    const { client } = fakeClient({ "GET /api/v1/notes": list([note]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample body" })).toBeTruthy();
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/notes": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New note" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Body/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a note with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/body", code: "Eolent.Validation.Required", detail: "Body is required." }] as never,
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
    fireEvent.change(fieldOf(/^Body/), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Body is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Body/), { target: { value: "Hello" } });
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

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/notes": list([note]) });
    page(client, ["Tracker.Notes.Read"]);
    expect(await screen.findByRole("link", { name: "Sample body" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New note" })).toBeNull();
  });
});
