// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import { Providers, fakeClient as fakeClientOf, stubDialogs } from "../../test-support.tsx";
import { DeliveryPage } from "./delivery.tsx";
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

const delivery = {
  id: "r1",
  carrier: "Sample carrier",
  orderLineId: "11111111-1111-4111-8111-111111111111",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const readAndCreate = ["Sales.Deliveries.Read", "Sales.Deliveries.Create", "Sales.Deliveries.Update", "Sales.OrderLines.Read"];
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });

/** The answers of the pickers of this page: what they search and read by id. */
const pickerAnswers = {
  "GET /api/v1/orderlines": list([{ id: "11111111-1111-4111-8111-111111111111" }]),
  "GET /api/v1/orderlines/{orderlineId}": () => ({ id: "11111111-1111-4111-8111-111111111111" }),
};
const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });

function page(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={salesMessages.en}>
      <DeliveryPage />
    </Providers>,
  );
}

describe("the Delivery screens", () => {
  it("lists the deliveries", async () => {
    const { client } = fakeClient({ "GET /api/v1/deliveries": list([delivery]) });
    page(client, readAndCreate);
    expect(await screen.findByRole("link", { name: "Sample carrier" })).toBeTruthy();
  });
  it("shows the order line of a row by its name, as a link to its page", async () => {
    const { client } = fakeClient({ "GET /api/v1/deliveries": list([delivery]) });
    page(client, readAndCreate);
    await waitFor(() => {
      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/order-lines/11111111-1111-4111-8111-111111111111");
      expect(links.length).toBeGreaterThan(0);
      expect(links.every((l) => l.textContent === "Order line 11111111")).toBe(true);
    });
  });

  it("shows the order line of the open record by its name, as a link to its page", async () => {
    const { client } = fakeClient({
      "GET /api/v1/deliveries": list([delivery]),
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample carrier" }));
    const record = await screen.findByRole("region", { name: "Sample carrier" });
    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/order-lines/11111111-1111-4111-8111-111111111111");
    expect(link?.textContent).toBe("Order line 11111111");
  });

  it("reads no order line for a person who may not read them, and shows the id", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/deliveries": list([delivery]) });
    page(client, readAndCreate.filter((p) => p !== "Sales.OrderLines.Read"));
    expect((await screen.findAllByText("11111111-1111-4111-8111-111111111111")).length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.path === "/api/v1/orderlines/{orderlineId}")).toHaveLength(0);
  });

  it("sends nothing while a required field is empty, and says so under the field", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/deliveries": list([]) });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New delivery" }))[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    expect(fieldOf(/^Carrier/).getAttribute("aria-invalid")).toBe("true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("creates a delivery with one Idempotency-Key, the numbers as numbers, and shows a field error of the backend", async () => {
    const refused = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "t1",
      errors: [{ pointer: "/carrier", code: "Eolent.Validation.Required", detail: "Carrier is required." }] as never,
    });
    let attempts = 0;
    const { client, calls } = fakeClient({
      "GET /api/v1/deliveries": list([]),
      "POST /api/v1/deliveries": () => {
        attempts += 1;
        if (attempts === 1) {
          throw refused;
        }
        return delivery;
      },
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
    });
    page(client, readAndCreate);
    fireEvent.click((await screen.findAllByRole("button", { name: "New delivery" }))[0] as HTMLElement);
    fireEvent.change(await findField(/^Order\ line$/), { target: { value: "Sample" } });
    fireEvent.click(await screen.findByRole("option", { name: "Order line 11111111" }));
    fireEvent.change(fieldOf(/^Carrier/), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Carrier is required.")).toBeTruthy();
    fireEvent.change(fieldOf(/^Carrier/), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
    });
    const posts = calls.filter((c) => c.method === "POST");
    const first = posts[0]?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    const second = posts[1]?.options as { headers: Record<string, string> };
    expect(first.body.orderLineId).toBe("11111111-1111-4111-8111-111111111111");
    expect(first.headers["Idempotency-Key"]).toBeTruthy();
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);
  });

  it("changes a delivery with If-Match and sends only the field that changed", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/deliveries": list([delivery]),
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
      "PATCH /api/v1/deliveries/{deliveryId}": () => ({ ...delivery, carrier: "Edited", version: "v2" }),
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample carrier" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await findField(/^Carrier/);
    fireEvent.change(text, { target: { value: "Edited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    });
    const patch = calls.find((c) => c.method === "PATCH")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(patch.body).toEqual({ carrier: "Edited" });
    expect(patch.headers["If-Match"]).toBe('"v1"');
  });

  it("shows the open delivery as text, with no way to change it for a person who may only read", async () => {
    const { client } = fakeClient({
      "GET /api/v1/deliveries": list([delivery]),
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
    });
    page(client, ["Sales.Deliveries.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample carrier" }));
    const record = await screen.findByRole("region", { name: "Sample carrier" });
    expect(record.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("offers no create button to a person who may only read", async () => {
    const { client } = fakeClient({ "GET /api/v1/deliveries": list([delivery]) });
    page(client, ["Sales.Deliveries.Read"]);
    expect(await screen.findByRole("link", { name: "Sample carrier" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New delivery" })).toBeNull();
  });

  it("removes a delivery after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/deliveries": list([delivery]),
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
      "DELETE /api/v1/deliveries/{deliveryId}": () => undefined,
    });
    page(client, ["Sales.Deliveries.Read", "Sales.Deliveries.Delete"]);
    fireEvent.click(await screen.findByRole("link", { name: "Sample carrier" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove delivery" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ deliveryId: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/deliveries": list([delivery]),
      "GET /api/v1/deliveries/{deliveryId}": () => delivery,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "Sample carrier" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Sample carrier" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
});
