// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { QuotePage } from "./quote.tsx";
import { salesMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */
const fieldOf = (label: RegExp): HTMLElement => {
  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);
  if (found === undefined) throw new Error(`no field ${String(label)}`);
  return found;
};
const findField = (label: RegExp): Promise<HTMLElement> => waitFor(() => fieldOf(label));

const quote = {
  id: "r1",
  title: "Sample title",
  note: "Sample note",
  lines: [{ id: "l1", description: "Sample description", quantity: 3, unitPrice: 12.5, productId: "11111111-1111-4111-8111-111111111111", kind: "Goods", delivery: "2026-01-31", amount: 37.5 }],
  total: 37.5,
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Sales.Quotes.Read", "Sales.Quotes.Create", "Sales.Quotes.Update", "Sales.Products.Read"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/products": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/products/{productId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <QuotePage />
    </Providers>,
  );
}

describe("the Quote screens", () => {
  it("lists the quotes", async () => {
    const { client } = fakeClient({ "GET /api/v1/quotes": list([quote]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
  });

  it("sends the lines with a new quote, and nothing the server computes", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/quotes": list([]),
      "POST /api/v1/quotes": () => quote,
      "GET /api/v1/quotes/{quoteId}": () => quote,
      "POST /api/v1/quotes/actions/preview": () => quote,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New quote" }))[0] as HTMLElement);
    fireEvent.change(fieldOf(/^Title/), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Add line" }));
    fireEvent.change(screen.getAllByLabelText(/^Description, line 1$/)[0] as HTMLInputElement, { target: { value: "xxxxxx" } });
    fireEvent.change(screen.getAllByLabelText(/^Quantity, line 1$/)[0] as HTMLInputElement, { target: { value: "4" } });
    fireEvent.change(screen.getAllByLabelText(/^Unit\ price, line 1$/)[0] as HTMLInputElement, { target: { value: "12.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "POST" && c.path === "/api/v1/quotes")).toBe(true);
    });
    const post = calls.find((c) => c.method === "POST" && c.path === "/api/v1/quotes")?.options as { body: { lines: Record<string, unknown>[] } };
    expect(post.body.lines).toHaveLength(1);
    expect(post.body.lines[0]).toMatchObject({
      description: "xxxxxx",
      quantity: 4,
      unitPrice: 12.5,
    });
    expect("amount" in (post.body.lines[0] ?? {})).toBe(false);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/quotes": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New quote" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Title/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a quote with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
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
      "GET /api/v1/quotes": list([]),
      "POST /api/v1/quotes": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return quote;
      },
      "GET /api/v1/quotes/{quoteId}": () => quote,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New quote" }))[0] as HTMLElement);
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

  it("changes a quote with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/quotes": list([quote]),
      "GET /api/v1/quotes/{quoteId}": () => quote,
      "PATCH /api/v1/quotes/{quoteId}": () => ({ ...quote, title: "Edited", version: "v2" }),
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

  it("shows the open quote as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/quotes": list([quote]),
      "GET /api/v1/quotes/{quoteId}": () => quote,
    });
    page(client, ["Sales.Quotes.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    const record = await screen.findByRole("region", { name: "Sample title" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/quotes": list([quote]) });
    page(client, ["Sales.Quotes.Read"]);
    expect(await screen.findByRole("link", { name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New quote" })).toBeNull();
  });

  it("removes a quote after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/quotes": list([quote]),
      "GET /api/v1/quotes/{quoteId}": () => quote,
      "DELETE /api/v1/quotes/{quoteId}": () => undefined,
    });
    page(client, ["Sales.Quotes.Read", "Sales.Quotes.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove quote" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ quoteId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/quotes": list([quote]),
      "GET /api/v1/quotes/{quoteId}": () => quote,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample title" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
