// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { OrderLinePage } from "./order-line.tsx";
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

const orderLine = {
  id: "r1",
  quantity: 12.5,
  orderId: "11111111-1111-4111-8111-111111111111",
  productId: "11111111-1111-4111-8111-111111111111",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Sales.OrderLines.Read", "Sales.OrderLines.Create", "Sales.OrderLines.Update", "Sales.Orders.Read", "Sales.Products.Read"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/orders": list([{ id: "11111111-1111-4111-8111-111111111111", number: "Sample number" }]),
  "GET /api/v1/orders/{orderId}": () => ({ id: "11111111-1111-4111-8111-111111111111", number: "Sample number" }),
  "GET /api/v1/products": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/products/{productId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <OrderLinePage />
    </Providers>,
  );
}

describe("the OrderLine screens", () => {
  it("lists the order lines", async () => {
    const { client } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Order line r1" })).toBeTruthy();
  });
  it("shows the order of a row by its name, as a link to its page", async () => {
    const { client } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, readAndCreate);
    await waitFor(() => {
      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/orders/11111111-1111-4111-8111-111111111111");
      expect(links.length).toBeGreaterThan(0);
      expect(links.every((l) => l.textContent === "Sample number")).toBe(true);
    });
  });

  it("shows the order of the open record by its name, as a link to its page", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    const record = await screen.findByRole("region", { name: "Order line r1" });
    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/orders/11111111-1111-4111-8111-111111111111");
    expect(link?.textContent).toBe("Sample number");
  });

  it("reads no order for a person who may not read them, and shows the id", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, readAndCreate.filter((p) => p !== "Sales.Orders.Read"));
    expect((await screen.findAllByText("11111111-1111-4111-8111-111111111111")).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.path === "/api/v1/orders/{orderId}")).toHaveLength(0);
  });

  it("shows the product of a row by its name, as a link to its page", async () => {
    const { client } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, readAndCreate);
    await waitFor(() => {
      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/products/11111111-1111-4111-8111-111111111111");
      expect(links.length).toBeGreaterThan(0);
      expect(links.every((l) => l.textContent === "Sample name")).toBe(true);
    });
  });

  it("shows the product of the open record by its name, as a link to its page", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    const record = await screen.findByRole("region", { name: "Order line r1" });
    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/products/11111111-1111-4111-8111-111111111111");
    expect(link?.textContent).toBe("Sample name");
  });

  it("reads no product for a person who may not read them, and shows the id", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, readAndCreate.filter((p) => p !== "Sales.Products.Read"));
    expect((await screen.findAllByText("11111111-1111-4111-8111-111111111111")).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.path === "/api/v1/products/{productId}")).toHaveLength(0);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/orderlines": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New order line" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Quantity/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates an order line with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/quantity", code: "Eolent.Validation.Required", detail: "Quantity is required." }] as never,
    });
    let attempts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/orderlines": list([]),
      "POST /api/v1/orderlines": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return orderLine;
      },
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New order line" }))[0] as HTMLElement);
    fireEvent.change(await findField(/^Order$/), { target: { value: "Sample" } });
    fireEvent.click(await screen.findByRole("option", { name: "Sample number" }));
    fireEvent.change(await findField(/^Product$/), { target: { value: "Sample" } });
    fireEvent.click(await screen.findByRole("option", { name: "Sample name" }));
    fireEvent.change(fieldOf(/^Quantity/), { target: { value: "12.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Quantity is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Quantity/), { target: { value: "12.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
    });
    const posts = calls.filter((c) => c.method === "POST");
    const first = posts[0]?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    const second = posts[1]?.options as { headers: Record<string, string> };
    expect(first.body.orderId).toBe("11111111-1111-4111-8111-111111111111");
    expect(first.body.productId).toBe("11111111-1111-4111-8111-111111111111");
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes an order line with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
      "PATCH /api/v1/orderlines/{orderlineId}": () => ({ ...orderLine, version: "v2" }),
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await findField(/^Quantity/);
    fireEvent.change(text, { target: { value: "13.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((c) => c.method === "PATCH")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(patch.body).toEqual({ quantity: 13.5 });
    expect(patch.headers["If-Match"]).toBe('"v1"');
  });

  it("shows the open order line as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
    });
    page(client, ["Sales.OrderLines.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    const record = await screen.findByRole("region", { name: "Order line r1" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/orderlines": list([orderLine]) });
    page(client, ["Sales.OrderLines.Read"]);
    expect(await screen.findByRole("link", { name: "Order line r1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New order line" })).toBeNull();
  });

  it("removes an order line after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
      "DELETE /api/v1/orderlines/{orderlineId}": () => undefined,
    });
    page(client, ["Sales.OrderLines.Read", "Sales.OrderLines.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove order line" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ orderlineId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/orderlines": list([orderLine]),
      "GET /api/v1/orderlines/{orderlineId}": () => orderLine,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Order line r1" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Order line r1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
