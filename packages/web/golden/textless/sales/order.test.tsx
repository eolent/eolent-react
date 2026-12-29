// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { OrderPage } from "./order.tsx";
import { salesMessages } from "./index.ts";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";

function pageAs(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[], userId: string) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <AccessProvider access={createAccess({ tenantId: "00000000-0000-0000-0000-000000000000", permissions: [...permissions], features: {}, userId })}>
        <OrderPage />
      </AccessProvider>
    </Providers>,
  );
}

afterEach(cleanup);
stubDialogs();

/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */
const fieldOf = (label: RegExp): HTMLElement => {
  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);
  if (found === undefined) throw new Error(`no field ${String(label)}`);
  return found;
};
const findField = (label: RegExp): Promise<HTMLElement> => waitFor(() => fieldOf(label));

const order = {
  id: "r1",
  number: 3,
  orderedOn: "2026-01-31",
  productId: "11111111-1111-4111-8111-111111111111",
  ownerUserId: "33333333-3333-4333-8333-333333333333",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Sales.Orders.Read", "Sales.Orders.Create", "Sales.Orders.Update", "Sales.Products.Read"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/products": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/products/{productId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
  "GET /api/v1/users/{userId}": () => ({
    id: "33333333-3333-4333-8333-333333333333",
    email: "owner@example.com",
    displayName: "Sample Owner",
  }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <OrderPage />
    </Providers>,
  );
}

describe("the Order screens", () => {
  it("lists the orders", async () => {
    const { client } = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "3" })).toBeTruthy();
  });
  it("shows the product of a row by its name, as a link to its page", async () => {
    const { client } = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(client, readAndCreate);
    await waitFor(() => {
      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/products/11111111-1111-4111-8111-111111111111");
      expect(links.length).toBeGreaterThan(0);
      expect(links.every((l) => l.textContent === "Sample name")).toBe(true);
    });
  });

  it("shows the product of the open record by its name, as a link to its page", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    const record = await screen.findByRole("region", { name: "3" });
    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/products/11111111-1111-4111-8111-111111111111");
    expect(link?.textContent).toBe("Sample name");
  });

  it("reads no product for a person who may not read them, and shows the id", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(client, readAndCreate.filter((p) => p !== "Sales.Products.Read"));
    expect((await screen.findAllByText("11111111-1111-4111-8111-111111111111")).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.path === "/api/v1/products/{productId}")).toHaveLength(0);
  });
  it("shows the owner of each row by the name the users read gives, and by the id without it", async () => {
    const { client } = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(client, [...readAndCreate, "Identity.Users.Read"]);
    expect(await screen.findByText("Sample Owner")).toBeTruthy();
    cleanup();
    const without = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(without.client, readAndCreate);
    expect(await screen.findByText("33333333-3333-4333-8333-333333333333")).toBeTruthy();
    expect(without.calls.filter((c) => c.path === "/api/v1/users/{userId}")).toHaveLength(0);
  });

  it("offers the Mine and All choice only to a person who may read every record and is known, and Mine keeps their own rows", async () => {
    const other = { ...order, id: "r2", number: 99, ownerUserId: "55555555-5555-4555-8555-555555555555" };
    const { client } = fakeClient({ "GET /api/v1/orders": list([order, other]) });
    pageAs(client, [...readAndCreate, "Sales.Orders.ReadAll"], "33333333-3333-4333-8333-333333333333");
    expect(await screen.findByRole("link", { name: "3" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "99" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "99" })).toBeNull();
    });
    expect(screen.getByRole("link", { name: "3" })).toBeTruthy();
    cleanup();
    const unknown = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(unknown.client, [...readAndCreate, "Sales.Orders.ReadAll"]);
    expect(await screen.findByRole("link", { name: "3" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Records" })).toBeNull();
    cleanup();
    const own = fakeClient({ "GET /api/v1/orders": list([order]) });
    pageAs(own.client, readAndCreate, "33333333-3333-4333-8333-333333333333");
    expect(await screen.findByRole("link", { name: "3" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Records" })).toBeNull();
  });

  it("shows the owner of the open record as text and never as an input", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
    });
    page(client, [...readAndCreate, "Identity.Users.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    const region = await screen.findByRole("region", { name: "3" });
    await waitFor(() => {
      expect(region.textContent).toContain("Sample Owner");
    });
    expect(screen.queryAllByLabelText(/^Owner$/).filter((element) => element.closest("table, details") === null)).toHaveLength(0);
  });

  it("asks for no owner when a record is made: the server sets it", async () => {
    const { client } = fakeClient({ "GET /api/v1/orders": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New order" }))[0] as HTMLElement);
    await screen.findAllByRole("button", { name: "Create" });
    expect(screen.queryAllByLabelText(/^Owner$/).filter((element) => element.closest("table, details") === null)).toHaveLength(0);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/orders": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New order" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Number/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates an order with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/number", code: "Eolent.Validation.Required", detail: "Number is required." }] as never,
    });
    let attempts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/orders": list([]),
      "POST /api/v1/orders": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return order;
      },
      "GET /api/v1/orders/{orderId}": () => order,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New order" }))[0] as HTMLElement);
    fireEvent.change(fieldOf(/^Number/), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Number is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Number/), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
    });
    const posts = calls.filter((c) => c.method === "POST");
    const first = posts[0]?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    const second = posts[1]?.options as { headers: Record<string, string> };
    expect(first.body.number).toBe(4);
    expect("ownerUserId" in first.body).toBe(false);
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes an order with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
      "PATCH /api/v1/orders/{orderId}": () => ({ ...order, version: "v2" }),
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await findField(/^Number/);
    fireEvent.change(text, { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((c) => c.method === "PATCH")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(patch.body).toEqual({ number: 4 });
    expect(patch.headers["If-Match"]).toBe('"v1"');
  });

  it("shows the open order as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
    });
    page(client, ["Sales.Orders.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    const record = await screen.findByRole("region", { name: "3" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/orders": list([order]) });
    page(client, ["Sales.Orders.Read"]);
    expect(await screen.findByRole("link", { name: "3" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New order" })).toBeNull();
  });

  it("removes an order after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
      "DELETE /api/v1/orders/{orderId}": () => undefined,
    });
    page(client, ["Sales.Orders.Read", "Sales.Orders.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove order" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ orderId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orders": list([order]),
      "GET /api/v1/orders/{orderId}": () => order,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "3" }));
    expect(await screen.findByRole("heading", { level: 2, name: "3" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
