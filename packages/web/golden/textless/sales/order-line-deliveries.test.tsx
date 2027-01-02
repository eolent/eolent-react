// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { OrderLineDeliveries } from "./order-line-deliveries.tsx";
import { salesMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

const delivery = {
  id: "c1",
  carrier: "Sample carrier",
  orderLineId: "22222222-2222-4222-8222-222222222222",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });
const answers = {
  "GET /api/v1/deliveries": list([delivery]),
};

function section(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <OrderLineDeliveries orderLineId="22222222-2222-4222-8222-222222222222" />
    </Providers>,
  );
}

describe("the deliveries of an order line", () => {
  it("lists the deliveries whose order line id is the open one", async () => {
    const { client, calls } = fakeClient(answers);
    section(client, ["Sales.Deliveries.Read"]);
    expect(await screen.findByText("Sample carrier")).toBeTruthy();
    const read = calls.find((c) => c.method === "GET" && c.path === "/api/v1/deliveries")?.options as { filter: Record<string, string> };
    expect(read.filter).toEqual({ orderLineId: "22222222-2222-4222-8222-222222222222" });
  });

  it("shows nothing to a person who may not read them", () => {
    const { client, calls } = fakeClient(answers);
    section(client, []);
    expect(screen.queryByRole("region")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("adds a delivery to the open order line", async () => {
    const { client, calls } = fakeClient({
      ...answers,
      "POST /api/v1/deliveries": () => delivery,
    });
    section(client, ["Sales.Deliveries.Read", "Sales.Deliveries.Create"]);
    await screen.findByText("Sample carrier");
    fireEvent.change(await screen.findByLabelText(/^Carrier/, { selector: "input, select, textarea, button" }), { target: { value: "xxxxxx" } });
    fireEvent.click(screen.getByRole("button", { name: "New delivery" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    });
    const post = calls.find((c) => c.method === "POST")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(post.body.orderLineId).toBe("22222222-2222-4222-8222-222222222222");
    expect(post.headers["Idempotency-Key"]).toBeTruthy();
  });
});
