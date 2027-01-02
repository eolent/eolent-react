// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { OrderOrderLines } from "./order-order-lines.tsx";
import { salesMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

const orderLine = {
  id: "c1",
  quantity: 12.5,
  orderId: "22222222-2222-4222-8222-222222222222",
  productId: "11111111-1111-4111-8111-111111111111",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });
const answers = {
  "GET /api/v1/orderlines": list([orderLine]),
  "GET /api/v1/products": list([{ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }]),
  "GET /api/v1/products/{productId}": () => ({ id: "11111111-1111-4111-8111-111111111111", name: "Sample name" }),
};

function section(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <OrderOrderLines orderId="22222222-2222-4222-8222-222222222222" />
    </Providers>,
  );
}

describe("the order lines of an order", () => {
  it("lists the order lines whose order id is the open one", async () => {
    const { client, calls } = fakeClient(answers);
    section(client, ["Sales.OrderLines.Read"]);
    expect(await screen.findByText("Order line c1")).toBeTruthy();
    const read = calls.find((c) => c.method === "GET" && c.path === "/api/v1/orderlines")?.options as { filter: Record<string, string> };
    expect(read.filter).toEqual({ orderId: "22222222-2222-4222-8222-222222222222" });
  });

  it("names a row by its product, with a link to it and one to the row", async () => {
    const { client } = fakeClient(answers);
    section(client, ["Sales.OrderLines.Read", "Sales.Products.Read"]);
    const named = await screen.findAllByRole("link", { name: "Sample name" });
    expect(named.map((link) => link.getAttribute("href"))).toContain("/products/" + orderLine.productId);
    expect(screen.getByRole("link", { name: "Order line" }).getAttribute("href")).toBe("/order-lines/c1");
  });

  it("shows nothing to a person who may not read them", () => {
    const { client, calls } = fakeClient(answers);
    section(client, []);
    expect(screen.queryByRole("region")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("adds an order line to the open order", async () => {
    const { client, calls } = fakeClient({
      ...answers,
      "POST /api/v1/orderlines": () => orderLine,
    });
    section(client, ["Sales.OrderLines.Read", "Sales.OrderLines.Create", "Sales.Products.Read"]);
    await screen.findAllByRole("link", { name: "Sample name" });
    fireEvent.change(await screen.findByLabelText(/^Quantity/, { selector: "input, select, textarea, button" }), { target: { value: "12.5" } });
    fireEvent.change(await screen.findByLabelText(/^Product$/, { selector: "input, select, textarea, button" }), { target: { value: "Sample" } });
    fireEvent.click(await screen.findByRole("option", { name: "Sample name" }));
    fireEvent.click(screen.getByRole("button", { name: "New order line" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    });
    const post = calls.find((c) => c.method === "POST")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(post.body.orderId).toBe("22222222-2222-4222-8222-222222222222");
    expect(post.headers["Idempotency-Key"]).toBeTruthy();
  });
});
