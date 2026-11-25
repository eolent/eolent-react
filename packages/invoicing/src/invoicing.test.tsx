// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { ErpClient } from "@eolent/api-client/erp";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  CustomerSettingsPage,
  InvoicingClientProvider,
  PriceListsPage,
  SellersPage,
  TaxRatesPage,
  invoicingMessages,
  invoicingModule,
  numberExample,
} from "./index.ts";

afterEach(cleanup);

beforeAll(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

/** The first of several matches (a heading and its submit button share a name). */
function first(elements: readonly HTMLElement[]): HTMLElement {
  const found = elements[0];
  if (found === undefined) {
    throw new Error("nothing found");
  }
  return found;
}

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const problem = (status: number, code: string): ApiError =>
  new ApiError({ type: `urn:eolent:error:${code}`, title: "Refused", status, code, traceId: "trace-1" });

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: ErpClient;
  calls: Call[];
} {
  const calls: Call[] = [];
  const on =
    (method: string) =>
    (path: string, options?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method, path, options });
      const answer = answers[`${method} ${path}`];
      if (answer === undefined) {
        return Promise.reject(new Error(`unexpected ${method} ${path}`));
      }
      try {
        return Promise.resolve(answer(options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error("failed"));
      }
    };
  return {
    client: {
      get: on("GET"),
      post: on("POST"),
      put: on("PUT"),
      patch: on("PATCH"),
      delete: on("DELETE"),
    } as unknown as ErpClient,
    calls,
  };
}

function Wrapper(props: {
  readonly client: ErpClient;
  readonly permissions: readonly string[];
  readonly children: ReactNode;
}): ReactNode {
  const translator = createTranslator({
    culture: "en",
    messages: invoicingMessages.en ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <AccessProvider access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}>
        <InvoicingClientProvider client={props.client}>{props.children}</InvoicingClientProvider>
      </AccessProvider>
    </I18nProvider>
  );
}

const admin = ["Invoicing.Catalog.Read", "Invoicing.Catalog.Manage", "Invoicing.Sellers.Manage"];
const stamp = { version: "v1", createdAt: "x", updatedAt: "x" };
const standard = {
  id: "r1",
  name: "Standard",
  ratePercent: 21,
  validFrom: null,
  validTo: null,
  isStandard: true,
  status: "active",
  ...stamp,
};

describe("numberExample", () => {
  it.each([
    ["{yyyy}{counter:0000}", 1001, "20261001"],
    ["{yyyy}{counter:0000}", 1, "20260001"],
    ["INV-{yyyy}-{counter:0000}", 1, "INV-2026-0001"],
    ["INV{counter}", 12, "INV12"],
    ["no placeholders", 5, "no placeholders"],
  ])("writes %s with the counter %i as %s", (format, counter, expected) => {
    expect(numberExample(format, counter, 2026)).toBe(expected);
  });
});

describe("the module", () => {
  it("registers with the permissions of the backend manifest and every menu entry has a route", () => {
    const registry = createModuleRegistry();
    registry.register(invoicingModule());
    const none = createAccess({ tenantId: "t", permissions: [], features: {} });
    const reader = createAccess({ tenantId: "t", permissions: ["Invoicing.Catalog.Read"], features: {} });
    expect(registry.routes(none)).toEqual([]);
    expect(registry.routes(reader).length).toBe(7);
    expect(registry.menu(reader).length).toBe(7);
  });
});

describe("the lists of master data", () => {
  it("load once, however often the page that owns the list renders", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/tax-rates": () => ({ items: [standard] }) });
    const view = render(
      <Wrapper client={client} permissions={admin}>
        <TaxRatesPage />
      </Wrapper>,
    );
    await screen.findByText("21 %");
    view.rerender(
      <Wrapper client={client} permissions={admin}>
        <TaxRatesPage />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await screen.findByRole("dialog", { name: "Edit", hidden: true });
    expect(calls.filter((call) => call.path === "/api/v1/tax-rates").length).toBe(1);
  });

  it("ask for the deactivated records too, so that a deactivated unit can be reactivated", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tax-rates": () => ({ items: [{ ...standard, status: "deactivated" }] }),
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <TaxRatesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "Reactivate" })).toBeTruthy();
    expect(calls[0]?.options).toMatchObject({ query: { includeDeactivated: true } });
  });
});

describe("the tax rates screen", () => {
  it("lists the rates, offers a new one only to who manages the catalog, and creates with a number, a key and nulls for empty fields", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tax-rates": () => ({ items: [standard] }),
      "POST /api/v1/tax-rates": () => standard,
    });
    const view = render(
      <Wrapper client={client} permissions={["Invoicing.Catalog.Read"]}>
        <TaxRatesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("21 %")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New tax rate" })).toBeNull();
    view.unmount();
    render(
      <Wrapper client={client} permissions={admin}>
        <TaxRatesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New tax rate" }));
    const dialog = await screen.findByRole("dialog", { name: "New tax rate", hidden: true });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Reduced" } });
    fireEvent.change(within(dialog).getByLabelText("Rate"), { target: { value: "12,5" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({
      body: { name: "Reduced", ratePercent: 12.5, validFrom: null, validTo: null },
    });
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toMatch(
      /[0-9a-f-]{36}/,
    );
  });

  it("changes only what changed with the version of the rate, converts the number, and deactivates with If-Match", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/tax-rates": () => ({ items: [standard] }),
      "PATCH /api/v1/tax-rates/{taxRateId}": () => standard,
      "POST /api/v1/tax-rates/{taxRateId}/deactivate": () => ({ ...standard, status: "deactivated" }),
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <TaxRatesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit", hidden: true });
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Rate"), { target: { value: "20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PATCH")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { taxRateId: "r1" },
      body: { ratePercent: 20 },
      headers: { "If-Match": '"v1"' },
    });
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/deactivate"))).toBe(true);
    });
    expect(calls.find((call) => call.path.endsWith("/deactivate"))?.options).toMatchObject({
      headers: { "If-Match": '"v1"' },
    });
  });
});

describe("the sellers screen", () => {
  const seller = {
    id: "s1",
    companyId: "c1",
    defaultCurrency: "CZK",
    accountingCurrency: "CZK",
    defaultPaymentTermDays: 14,
    defaultPrintLanguage: "cs",
    status: "active",
    bankAccounts: [],
    series: [
      {
        id: "n1",
        documentType: "invoice",
        format: "{yyyy}{counter:0000}",
        firstCounter: 1001,
        status: "active",
      },
    ],
    ...stamp,
  };

  it("shows an example of the number while the format is typed and sends the series with whole numbers and the version of the seller", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/sellers": () => ({ items: [seller] }),
      "GET /api/v1/sellers/{sellerId}": () => seller,
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme" }], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
      "POST /api/v1/sellers/{sellerId}/series": () => seller,
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <SellersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Acme" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Number series" }));
    expect(await screen.findByText(`${String(new Date().getFullYear())}1001`)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Number format"), {
      target: { value: "INV-{yyyy}-{counter:0000}" },
    });
    fireEvent.change(screen.getByLabelText("First counter"), { target: { value: "1" } });
    expect(screen.getByTestId("series-example").textContent).toBe(
      `The first number would look like INV-${String(new Date().getFullYear())}-0001`,
    );
    fireEvent.click(first(screen.getAllByRole("button", { name: "Add a number series" })));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      path: { sellerId: "s1" },
      body: { format: "INV-{yyyy}-{counter:0000}", firstCounter: 1 },
      headers: { "If-Match": '"v1"' },
    });
  });

  it("makes the first bank account the default one", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/sellers": () => ({ items: [seller] }),
      "GET /api/v1/sellers/{sellerId}": () => seller,
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme" }], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
      "POST /api/v1/sellers/{sellerId}/bank-accounts": () => seller,
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <SellersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Acme" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Bank accounts" }));
    fireEvent.change(await screen.findByLabelText("Bank"), { target: { value: "Fio" } });
    fireEvent.change(screen.getByLabelText("IBAN"), { target: { value: "CZ6508000000192000145399" } });
    fireEvent.click(first(screen.getAllByRole("button", { name: "Add a bank account" })));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      body: { name: "Fio", iban: "CZ6508000000192000145399", swift: null, isDefault: true },
    });
  });
});

describe("the price lists screen", () => {
  it("shows the prices of a list with the number formatted, and adds a price with a number", async () => {
    const list = {
      id: "l1",
      name: "Retail",
      customerGroupId: "g1",
      validFrom: null,
      validTo: null,
      status: "active",
      ...stamp,
    };
    const { client, calls } = fakeClient({
      "GET /api/v1/price-lists": () => ({ items: [list] }),
      "GET /api/v1/customer-groups": () => ({
        items: [{ id: "g1", name: "Retail", status: "active", ...stamp }],
      }),
      "GET /api/v1/products": () => ({
        items: [{ id: "p1", name: "Work hour", sku: null, unitId: "u1", status: "active", ...stamp }],
      }),
      "GET /api/v1/price-lists/{priceListId}/prices": () => ({
        items: [
          { id: "x1", priceListId: "l1", productId: "p1", currency: "CZK", unitPrice: 1500.5, ...stamp },
        ],
      }),
      "POST /api/v1/price-lists/{priceListId}/prices": () => ({ id: "x2" }),
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <PriceListsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText("1,500.50")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Product"), { target: { value: "p1" } });
    fireEvent.change(screen.getByLabelText("Unit price"), { target: { value: "99,90" } });
    fireEvent.click(first(screen.getAllByRole("button", { name: "Add a price" })));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      path: { priceListId: "l1" },
      body: { productId: "p1", currency: "CZK", unitPrice: 99.9 },
    });
  });
});

describe("the customer settings screen", () => {
  it("loads the settings of the chosen customer and saves the group and the e-mail", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme" }], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
      "GET /api/v1/customer-groups": () => ({
        items: [{ id: "g1", name: "Retail", status: "active", ...stamp }],
      }),
      "GET /api/v1/customers/{customerCompanyId}/invoicing-settings": () => ({
        customerCompanyId: "c1",
        customerGroupId: null,
        invoicingEmail: null,
        version: "v1",
        updatedAt: "x",
      }),
      "PUT /api/v1/customers/{customerCompanyId}/invoicing-settings": () => ({}),
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <CustomerSettingsPage />
      </Wrapper>,
    );
    fireEvent.change(await screen.findByLabelText("Customer"), { target: { value: "c1" } });
    fireEvent.change(await screen.findByLabelText("Customer group"), { target: { value: "g1" } });
    fireEvent.change(screen.getByLabelText("E-mail for invoices"), {
      target: { value: "billing@acme.example" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PUT")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PUT")?.options).toMatchObject({
      path: { customerCompanyId: "c1" },
      body: { customerGroupId: "g1", invoicingEmail: "billing@acme.example" },
    });
  });

  it("a customer without settings (a 404) gets an empty form that creates them without a version, and one that has them is saved with its version", async () => {
    let exists = false;
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme" }], nextCursor: null }),
      "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
      "GET /api/v1/customer-groups": () => ({ items: [] }),
      "GET /api/v1/customers/{customerCompanyId}/invoicing-settings": () => {
        if (!exists) {
          throw problem(404, "Eolent.NotFound");
        }
        return {
          customerCompanyId: "c1",
          customerGroupId: null,
          invoicingEmail: "old@acme.example",
          version: "v7",
          updatedAt: "x",
        };
      },
      "PUT /api/v1/customers/{customerCompanyId}/invoicing-settings": () => ({}),
    });
    const view = render(
      <Wrapper client={client} permissions={admin}>
        <CustomerSettingsPage />
      </Wrapper>,
    );
    fireEvent.change(await screen.findByLabelText("Customer"), { target: { value: "c1" } });
    fireEvent.change(await screen.findByLabelText("E-mail for invoices"), {
      target: { value: "new@acme.example" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PUT").length).toBe(1);
    });
    expect(calls.find((call) => call.method === "PUT")?.options).not.toHaveProperty("headers");
    view.unmount();
    exists = true;
    render(
      <Wrapper client={client} permissions={admin}>
        <CustomerSettingsPage />
      </Wrapper>,
    );
    fireEvent.change(await screen.findByLabelText("Customer"), { target: { value: "c1" } });
    const email = await screen.findByLabelText<HTMLInputElement>("E-mail for invoices");
    await waitFor(() => {
      expect(email.value).toBe("old@acme.example");
    });
    fireEvent.change(email, { target: { value: "new@acme.example" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PUT").length).toBe(2);
    });
    expect(calls.filter((call) => call.method === "PUT")[1]?.options).toMatchObject({
      headers: { "If-Match": '"v7"' },
    });
  });

  it("finds a customer by searching the backend and says when more companies match, instead of listing only the first ones", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/companies": (options) =>
        (options as { query: { q?: string } }).query.q === undefined
          ? { items: [{ id: "c1", name: "Acme" }], nextCursor: "next" }
          : { items: [{ id: "c9", name: "Zebra Ltd" }], nextCursor: null },
      "GET /api/v1/companies/{companyId}": () => ({ id: "c9", name: "Zebra Ltd" }),
      "GET /api/v1/customer-groups": () => ({ items: [] }),
      "GET /api/v1/customers/{customerCompanyId}/invoicing-settings": () => {
        throw problem(404, "Eolent.NotFound");
      },
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <CustomerSettingsPage />
      </Wrapper>,
    );
    expect(await screen.findByText("More companies match: type more of the name")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Find a company"), { target: { value: "zeb" } });
    await waitFor(() => {
      expect(
        calls.some((call) => (call.options as { query?: { q?: string } } | undefined)?.query?.q === "zeb"),
      ).toBe(true);
    });
    fireEvent.change(await screen.findByLabelText("Customer"), { target: { value: "c9" } });
    expect(await screen.findByLabelText("E-mail for invoices")).toBeTruthy();
    expect(screen.getByRole<HTMLOptionElement>("option", { name: "Zebra Ltd" }).selected).toBe(true);
  });

  it("shows the refusal of the backend with a retry", async () => {
    const { client } = fakeClient({
      "GET /api/v1/companies": () => {
        throw problem(503, "Eolent.Unavailable");
      },
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <CustomerSettingsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
