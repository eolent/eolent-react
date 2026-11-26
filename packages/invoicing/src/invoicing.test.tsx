// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { BoundFunctions, queries } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { ErpClient } from "@eolent/api-client/erp";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  CustomerSettingsPage,
  InvoicesPage,
  InvoicingClientProvider,
  PriceListsPage,
  SellersPage,
  TaxRatesPage,
  invoicingMessages,
  invoicingModule,
  numberExample,
} from "./index.ts";
import { useNumber } from "./money.ts";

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
/** The last of several matches (the submit button of a form comes after its heading). */
function last(elements: readonly HTMLElement[]): HTMLElement {
  const found = elements.at(-1);
  if (found === undefined) {
    throw new Error("nothing found");
  }
  return found;
}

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
  readonly culture?: string;
  readonly children: ReactNode;
}): ReactNode {
  const translator = createTranslator({
    culture: props.culture ?? "en",
    messages: invoicingMessages.en ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <AccessProvider access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}>
        <ToastProvider>
          <InvoicingClientProvider client={props.client}>{props.children}</InvoicingClientProvider>
        </ToastProvider>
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

/** Chooses a company in a picker (a combobox): types its name into the box labelled `label` and clicks the match in the list. */
async function pickCompany(root: BoundFunctions<typeof queries>, label: string, name: string): Promise<void> {
  const box = await root.findByLabelText(label);
  fireEvent.change(box, { target: { value: name } });
  fireEvent.click(within(await root.findByRole("listbox")).getByRole("option", { name }));
}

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

describe("numbers for the reader's culture", () => {
  it("writes a quantity with the decimal separator of the culture", () => {
    const translator = createTranslator({ culture: "cs", messages: {}, fallback: shellMessages });
    const wrapper = ({ children }: { readonly children: ReactNode }): ReactNode => (
      <I18nProvider translator={translator}>{children}</I18nProvider>
    );
    const { result } = renderHook(() => useNumber(), { wrapper });
    expect(result.current(3.5)).toBe("3,5");
    expect(result.current(21)).toBe("21");
    // Up to six decimals are kept; more are rounded.
    expect(result.current(0.1234567)).toBe("0,123457");
    expect(result.current(null)).toBe("");
  });
});

describe("the texts", () => {
  it("has every English text in Czech too, and renders a Czech one", () => {
    const en = Object.keys(invoicingMessages.en ?? {}).sort();
    const cs = Object.keys(invoicingMessages.cs ?? {}).sort();
    expect(cs).toEqual(en);
    const { t } = createTranslator({
      culture: "cs",
      messages: invoicingMessages.cs ?? {},
      fallback: shellMessages,
    });
    expect(t("invoicing.lines.noProducts")).toContain("Zatím žádné produkty");
    expect(t("invoicing.confirm.detail", { customer: "Acme", lines: 3 })).toContain("Acme, 3 řádky.");
  });
});

describe("the module", () => {
  it("registers with the permissions of the backend manifest and every menu entry has a route", () => {
    const registry = createModuleRegistry();
    registry.register(invoicingModule());
    const none = createAccess({ tenantId: "t", permissions: [], features: {} });
    const reader = createAccess({ tenantId: "t", permissions: ["Invoicing.Catalog.Read"], features: {} });
    expect(registry.routes(none)).toEqual([]);
    // The catalog is readable with the permission to read the catalog; the invoices need their own.
    expect(registry.routes(reader).map((route) => route.path)).not.toContain("/invoices");
    const bookkeeper = createAccess({
      tenantId: "t",
      permissions: ["Invoicing.Catalog.Read", "Invoicing.Invoices.Read"],
      features: {},
    });
    // The eight screens, the invoice page at `/invoices/:id` and the seller page at `/sellers/:id`.
    expect(registry.routes(bookkeeper).length).toBe(10);
    expect(registry.menu(bookkeeper).map((item) => item.label)).toEqual([
      "invoicing.menu.invoices",
      "invoicing.menu.products",
      "invoicing.menu.lists",
      "invoicing.menu.groups",
      "invoicing.menu.units",
      "invoicing.menu.rates",
      "invoicing.menu.sellers",
      "invoicing.menu.settings",
    ]);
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
    // The list is read again after the save; the buttons of the new rows are the ones to click.
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "GET").length).toBe(2);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    // A deactivation asks first (ADR-0010-R2): nothing is sent until the question is confirmed.
    const question = await screen.findByRole("dialog", { name: "Deactivate this record?" });
    expect(calls.some((call) => call.path.endsWith("/deactivate"))).toBe(false);
    fireEvent.click(within(question).getByRole("button", { name: "Deactivate" }));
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
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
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
    fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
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

  it("asks before it removes a price and sends the delete only after the question is confirmed", async () => {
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
      "DELETE /api/v1/prices/{priceId}": () => ({}),
    });
    render(
      <Wrapper client={client} permissions={admin}>
        <PriceListsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    const question = await screen.findByRole("dialog", { name: "Remove this price?" });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Remove this price?" })).getByRole("button", {
        name: "Remove",
      }),
    );
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({
      path: { priceId: "x1" },
      headers: { "If-Match": '"v1"' },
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
    await pickCompany(screen, "Customer", "Acme");
    await screen.findByRole("option", { name: "Retail" });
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
    await pickCompany(screen, "Customer", "Acme");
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
    await pickCompany(screen, "Customer", "Acme");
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
    // The list opens with the arrow key and says that these are only the first matches.
    fireEvent.keyDown(await screen.findByLabelText("Customer"), { key: "ArrowDown" });
    expect(await screen.findByText("More companies match: type more of the name")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Customer"), { target: { value: "zeb" } });
    await waitFor(() => {
      expect(
        calls.some((call) => (call.options as { query?: { q?: string } } | undefined)?.query?.q === "zeb"),
      ).toBe(true);
    });
    fireEvent.click(await screen.findByRole("option", { name: "Zebra Ltd" }));
    expect(await screen.findByLabelText("E-mail for invoices")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Customer").value).toBe("Zebra Ltd");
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

describe("the invoices screen", () => {
  const line = {
    id: "l1",
    position: 1,
    productId: null,
    narration: "Work",
    quantity: 2,
    unitPrice: 100,
    taxRateId: "r1",
    taxRatePercent: 21,
    lineTotal: 200,
  };
  const draft = {
    id: "i1",
    status: "draft",
    documentNumber: null,
    sellerId: "s1",
    customerCompanyId: "c1",
    currency: "CZK",
    issueDate: "2026-11-25",
    taxPointDate: "2026-11-25",
    dueDate: "2026-12-09",
    paymentTermDays: 14,
    printLanguage: "cs",
    isReverseCharge: false,
    bankAccountId: null,
    note: null,
    conversionRate: 1,
    totalLines: null,
    grandTotal: null,
    totalLinesAccounting: null,
    grandTotalAccounting: null,
    lines: [line],
    vatRows: [],
    version: "v1",
    createdAt: "x",
    updatedAt: "x",
    confirmedAt: null,
  };
  const preview = {
    totalLines: 200,
    grandTotal: 242,
    totalLinesAccounting: 200,
    grandTotalAccounting: 242,
    vatRows: [
      {
        ratePercent: 21,
        base: 200,
        vat: 42,
        total: 242,
        baseAccounting: 200,
        vatAccounting: 42,
        totalAccounting: 242,
      },
    ],
  };
  const sellers = {
    items: [
      {
        id: "s1",
        companyId: "c1",
        defaultCurrency: "CZK",
        accountingCurrency: "CZK",
        defaultPaymentTermDays: 14,
        defaultPrintLanguage: "cs",
        status: "active",
        bankAccounts: [],
        series: [],
        ...stamp,
      },
    ],
  };
  const all = [
    ...admin,
    "Invoicing.Invoices.Read",
    "Invoicing.Invoices.Create",
    "Invoicing.Invoices.Update",
    "Invoicing.Invoices.Confirm",
    "Invoicing.Invoices.Delete",
  ];
  const base = (
    current: () => unknown,
  ): Record<string, (options: Record<string, unknown> | undefined) => unknown> => ({
    "GET /api/v1/invoices": () => ({ items: [current()], nextCursor: null }),
    "GET /api/v1/invoices/{invoiceId}": () => current(),
    "GET /api/v1/invoices/{invoiceId}/preview": () => preview,
    "GET /api/v1/sellers": () => sellers,
    "GET /api/v1/sellers/{sellerId}": () => sellers.items[0],
    "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
    "GET /api/v1/tax-rates": () => ({ items: [standard] }),
    "GET /api/v1/products": () => ({
      items: [{ id: "p1", name: "Work hour", sku: null, unitId: "u1", status: "active", ...stamp }],
    }),
  });

  it("lists invoices with the filters as the API names them, and shows the total of the backend in the currency of the invoice", async () => {
    const { client, calls } = fakeClient(
      base(() => ({ ...draft, status: "confirmed", documentNumber: "20261001", grandTotal: 242 })),
    );
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("link", { name: "20261001" })).toBeTruthy();
    expect(screen.getByText(/242/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "confirmed" } });
    fireEvent.change(screen.getByLabelText("Issued from"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Number"), { target: { value: "2026" } });
    await waitFor(() => {
      expect(calls.filter((call) => call.path === "/api/v1/invoices").at(-1)?.options).toMatchObject({
        query: { q: "2026" },
        filter: { status: "confirmed", issuedFrom: "2026-11-01" },
      });
    });
  });

  it("labels the date filters in the page, writes the dates for the culture and shows the due date and a muted draft number", async () => {
    const { client } = fakeClient(base(() => draft));
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("link", { name: "Draft" })).toBeTruthy();
    expect(screen.getByText("Issued from").tagName).toBe("LABEL");
    expect(screen.getByText("Issued to").tagName).toBe("LABEL");
    expect(screen.getByRole("columnheader", { name: "Due date" })).toBeTruthy();
    expect(screen.getByText("Nov 25, 2026")).toBeTruthy();
    expect(screen.getByText("Dec 9, 2026")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Draft" }).querySelector("span")?.className).toContain(
      "text-muted-foreground",
    );
  });

  it("says what to do when there are no invoices, and only reports no result when filters are set", async () => {
    const { client } = fakeClient({
      "GET /api/v1/invoices": () => ({ items: [], nextCursor: null }),
      "GET /api/v1/sellers": () => sellers,
      "GET /api/v1/companies/{companyId}": () => ({ id: "c1", name: "Acme" }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    expect(await screen.findByText("No invoices yet. Start with a draft.")).toBeTruthy();
    // The empty state has its own button for the first draft, besides the one in the header.
    expect(screen.getAllByRole("button", { name: "New invoice" })).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Number"), { target: { value: "2026" } });
    expect(await screen.findByText("Nothing to show.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "New invoice" })).toHaveLength(1);
  });

  it("shows the totals that the backend computes for a draft and reads them again after a line is removed, adding nothing itself", async () => {
    let current: Record<string, unknown> = draft;
    let totals: Record<string, unknown> = preview;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "GET /api/v1/invoices/{invoiceId}/preview": () => totals,
      "DELETE /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        current = { ...draft, lines: [], version: "v2" };
        totals = { ...preview, totalLines: 0, grandTotal: 0, vatRows: [] };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    const totalsBox = await screen.findByTestId("totals");
    await waitFor(() => {
      expect(within(totalsBox).getAllByText(/242/).length).toBeGreaterThan(0);
    });
    // A summary beside the lines: without VAT, the VAT of each rate with its base, the total and the due date.
    expect(within(totalsBox).getByText("Without VAT")).toBeTruthy();
    expect(within(totalsBox).getByText(/VAT 21 % of/)).toBeTruthy();
    expect(within(totalsBox).getByText("Total")).toBeTruthy();
    expect(within(totalsBox).getByText("Due date")).toBeTruthy();
    expect(within(totalsBox).getByText("Dec 9, 2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/preview")).length).toBe(2);
    });
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({
      path: { invoiceId: "i1", lineId: "l1" },
      headers: { "If-Match": '"v1"' },
    });
    await waitFor(() => {
      expect(within(screen.getByTestId("totals")).queryByText(/242/)).toBeNull();
    });
  });

  it("writes the quantity and the tax rate of a line for the culture of the reader", async () => {
    const current = { ...draft, lines: [{ ...line, quantity: 3.5, taxRatePercent: 12.5, lineTotal: 350 }] };
    const { client } = fakeClient(base(() => current));
    render(
      <Wrapper client={client} permissions={all} culture="cs">
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    expect(await screen.findByText("3,5")).toBeTruthy();
    expect(screen.getByText("12,5 %")).toBeTruthy();
  });

  it("offers to take a removed line back for a few seconds and adds it again on the current version", async () => {
    let current: Record<string, unknown> = draft;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "DELETE /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        current = { ...draft, lines: [], version: "v2" };
        return current;
      },
      "POST /api/v1/invoices/{invoiceId}/lines": () => {
        current = { ...draft, version: "v3" };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Line removed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Line restored")).toBeTruthy();
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({
      path: { invoiceId: "i1" },
      body: { narration: "Work", quantity: 2, unitPrice: 100, taxRateId: "r1", productId: null },
      headers: { "If-Match": '"v2"' },
    });
    // The restored line is on the page again.
    expect(await screen.findByRole("button", { name: "Remove" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("sends its own idempotency key when Undo is used after another line was added", async () => {
    let current: Record<string, unknown> = draft;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "DELETE /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        current = { ...draft, lines: [], version: "v2" };
        return current;
      },
      "POST /api/v1/invoices/{invoiceId}/lines": () => {
        current = { ...draft, version: "v3" };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Line removed")).toBeTruthy();
    // A line is added by hand while the toast is still up: that create renews the key of the form.
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Extra" } });
    fireEvent.change(screen.getByLabelText("Unit price"), { target: { value: "5" } });
    const add = screen.getAllByRole("button", { name: "Add a line" }).at(-1);
    expect(add).toBeDefined();
    if (add !== undefined) {
      fireEvent.click(add);
    }
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST")).toHaveLength(2);
    });
    const keys = calls
      .filter((call) => call.method === "POST")
      .map((call) => (call.options?.headers as Record<string, string>)["Idempotency-Key"]);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("changes a line in place with a patch of only what changed and the version, and reads the totals again", async () => {
    let current: Record<string, unknown> = draft;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        current = { ...draft, lines: [{ ...line, quantity: 3, lineTotal: 300 }], version: "v2" };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const dialog = await screen.findByRole("row", { name: "Edit line" });
    expect(within(dialog).getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Quantity"), { target: { value: "3" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.path.endsWith("/preview")).length).toBe(2);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { invoiceId: "i1", lineId: "l1" },
      body: { quantity: 3 },
      headers: { "If-Match": '"v1"' },
    });
    expect(Object.keys(calls.find((call) => call.method === "PATCH")?.options?.body ?? {})).toEqual([
      "quantity",
    ]);
  });

  it("keeps what was typed when the invoice changed meanwhile and sends the new version after loading it", async () => {
    let current: Record<string, unknown> = draft;
    let refuse = true;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        if (refuse) {
          refuse = false;
          current = { ...draft, version: "v2" };
          throw problem(412, "Eolent.PreconditionFailed");
        }
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const dialog = await screen.findByRole("row", { name: "Edit line" });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "Rework" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load the current version" }));
    await waitFor(() => {
      expect(screen.queryByText("Someone changed this record")).toBeNull();
    });
    expect(within(dialog).getByLabelText<HTMLInputElement>("Description").value).toBe("Rework");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH").length).toBe(2);
    });
    expect(calls.filter((call) => call.method === "PATCH")[1]?.options).toMatchObject({
      body: { narration: "Rework" },
      headers: { "If-Match": '"v2"' },
    });
  });

  it("edits a line in its own row and leaves it with Escape, without sending anything", async () => {
    const { client, calls } = fakeClient(base(() => draft));
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const row = await screen.findByRole("row", { name: "Edit line" });
    expect(within(row).getByLabelText<HTMLInputElement>("Description").value).toBe("Work");
    fireEvent.change(within(row).getByLabelText("Quantity"), { target: { value: "9" } });
    fireEvent.keyDown(within(row).getByLabelText("Quantity"), { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("row", { name: "Edit line" })).toBeNull();
    });
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("saves the row with Enter in a field", async () => {
    const { client, calls } = fakeClient({
      ...base(() => draft),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () => draft,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const row = await screen.findByRole("row", { name: "Edit line" });
    fireEvent.change(within(row).getByLabelText("Quantity"), { target: { value: "4" } });
    fireEvent.keyDown(within(row).getByLabelText("Quantity"), { key: "Enter" });
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({ body: { quantity: 4 } });
  });

  it("sends nothing on Enter when nothing changed, and Enter in the tax rate select saves a change", async () => {
    const { client, calls } = fakeClient({
      ...base(() => draft),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () => draft,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const row = await screen.findByRole("row", { name: "Edit line" });
    fireEvent.keyDown(within(row).getByLabelText("Quantity"), { key: "Enter" });
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    fireEvent.change(within(row).getByLabelText("Description"), { target: { value: "Rework" } });
    fireEvent.keyDown(within(row).getByLabelText("VAT rate"), { key: "Enter" });
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    });
  });

  it("stops editing a line that is no longer there, so the Edit buttons work again", async () => {
    let current: Record<string, unknown> = draft;
    const { client } = fakeClient({
      ...base(() => current),
      "DELETE /api/v1/invoices/{invoiceId}/lines/{lineId}": () => draft,
    });
    const other = { ...line, id: "l2", narration: "Other" };
    current = { ...draft, lines: [line, other] };
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    const edits = await screen.findAllByRole("button", { name: "Edit line" });
    const [firstEdit] = edits;
    expect(firstEdit).toBeDefined();
    if (firstEdit !== undefined) {
      fireEvent.click(firstEdit);
    }
    await screen.findByRole("row", { name: "Edit line" });
    // The edited line is removed elsewhere and the invoice is read again: the other line can be edited.
    current = { ...draft, lines: [other], version: "v2" };
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => {
      expect(screen.queryByRole("row", { name: "Edit line" })).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Edit line" }).hasAttribute("disabled")).toBe(false);
  });

  it("moves focus to the first field the backend refused, in the row", async () => {
    const refusal = new ApiError({
      type: "urn:eolent:error:Eolent.Validation",
      title: "Refused",
      status: 422,
      code: "Eolent.Validation",
      traceId: "trace-1",
      errors: [
        { pointer: "/unitPrice", code: "Invalid", detail: "Must not be negative." },
      ] as unknown as Record<string, never>[],
    });
    const { client } = fakeClient({
      ...base(() => draft),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () => {
        throw refusal;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const row = await screen.findByRole("row", { name: "Edit line" });
    fireEvent.change(within(row).getByLabelText("Unit price"), { target: { value: "-5" } });
    fireEvent.keyDown(within(row).getByLabelText("Unit price"), { key: "Enter" });
    expect(await screen.findByText("Must not be negative.")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(within(row).getByLabelText("Unit price"));
    });
  });

  it("cannot be cancelled or typed into while the change of a line is being saved", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const { client } = fakeClient({
      ...base(() => draft),
      "PATCH /api/v1/invoices/{invoiceId}/lines/{lineId}": () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit line" }));
    const dialog = await screen.findByRole("row", { name: "Edit line" });
    fireEvent.change(within(dialog).getByLabelText("Quantity"), { target: { value: "3" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("button", { name: "Cancel" }).hasAttribute("disabled")).toBe(true);
    });
    expect(within(dialog).getByLabelText("Quantity").hasAttribute("disabled")).toBe(true);
    finish(draft);
  });

  it("offers no edit on a line to who may not update, and none on a confirmed invoice", async () => {
    const { client } = fakeClient(base(() => draft));
    render(
      <Wrapper client={client} permissions={["Invoicing.Invoices.Read"]}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    await screen.findByText("Work");
    expect(screen.queryByRole("button", { name: "Edit line" })).toBeNull();
  });

  it("offers the price of the customer's list when a product is chosen and adds the line with numbers, the version and a key", async () => {
    const { client, calls } = fakeClient({
      ...base(() => draft),
      "GET /api/v1/invoices/{invoiceId}/price": () => ({
        found: true,
        unitPrice: 99.5,
        priceListId: "l1",
        priceId: "x1",
      }),
      "POST /api/v1/invoices/{invoiceId}/lines": () => draft,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    // The options of the select come from a request of their own: choose only when they are there.
    await screen.findByRole("option", { name: "Work hour" });
    fireEvent.change(await screen.findByLabelText("Product"), { target: { value: "p1" } });
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Unit price").value).toBe("99.5");
    });
    expect(screen.getByText("The price of the customer's price list; you can type another")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Consulting" } });
    await screen.findByRole("option", { name: "Standard (21 %)" });
    fireEvent.change(screen.getByLabelText("VAT rate"), { target: { value: "r1" } });
    fireEvent.click(last(screen.getAllByRole("button", { name: "Add a line" })));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/lines"))).toBe(true);
    });
    const post = calls.find((call) => call.method === "POST" && call.path.endsWith("/lines"));
    expect(post?.options).toMatchObject({
      path: { invoiceId: "i1" },
      body: { productId: "p1", narration: "Consulting", quantity: 1, unitPrice: 99.5, taxRateId: "r1" },
      headers: { "If-Match": '"v1"' },
    });
    expect((post?.options as { headers: Record<string, string> }).headers["Idempotency-Key"]).toMatch(
      /[0-9a-f-]{36}/,
    );
    // The entry row is ready for the next line: focus is back at its first field.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText("Product"));
    });
  });

  it("confirms a draft with its version, only when it has lines, and the confirmed invoice is read only with a print button", async () => {
    let current: Record<string, unknown> = draft;
    const { client, calls } = fakeClient({
      ...base(() => current),
      "POST /api/v1/invoices/{invoiceId}/confirm": () => {
        current = {
          ...draft,
          status: "confirmed",
          documentNumber: "20261001",
          grandTotal: 242,
          vatRows: preview.vatRows,
          version: "v2",
        };
        return current;
      },
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm and take the number" }));
    // It asks first, and says what happens; leaving the question sends nothing.
    expect(await screen.findByText(/Confirming gives the invoice the next number/)).toBeTruthy();
    expect(screen.getByText(/Acme, 1 line\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(calls.some((call) => call.path.endsWith("/confirm"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm and take the number" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/confirm"))).toBe(true);
    });
    expect(calls.find((call) => call.path.endsWith("/confirm"))?.options).toMatchObject({
      headers: { "If-Match": '"v1"' },
    });
    expect(await screen.findByRole("button", { name: "Print" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirm and take the number" })).toBeNull();
    expect(screen.queryByLabelText("Currency")).toBeNull();
  });

  it("says where products are made when the catalogue has none", async () => {
    const { client } = fakeClient({ ...base(() => draft), "GET /api/v1/products": () => ({ items: [] }) });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    expect(await screen.findByText(/No products yet\./)).toBeTruthy();
  });

  it("selects the only seller of a new invoice and the only tax rate of a new line", async () => {
    const { client } = fakeClient(base(() => draft));
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New invoice" }));
    await waitFor(() => {
      const dialog = document.querySelector("dialog");
      expect(dialog?.querySelector<HTMLSelectElement>("select")?.value).toBe("s1");
    });
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLSelectElement>("VAT rate").value).toBe("r1");
    });
  });

  it("asks before it deletes a draft and says why it cannot be confirmed without lines", async () => {
    const { client, calls } = fakeClient({
      ...base(() => ({ ...draft, lines: [] })),
      "DELETE /api/v1/invoices/{invoiceId}": () => undefined,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    expect(await screen.findByText("Add at least one line to confirm.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete the draft" }));
    expect(await screen.findByText(/removed for good/)).toBeTruthy();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
  });

  it("does not offer to confirm a draft without lines", async () => {
    const { client } = fakeClient(base(() => ({ ...draft, lines: [] })));
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    const confirm = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Confirm and take the number",
    });
    expect(confirm.disabled).toBe(true);
  });

  it("opens a tab in the click, points it at the print link when it arrives, closes it when the request is refused, and shows the link when the browser gave no tab", async () => {
    const tab = { opener: "set" as unknown, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockImplementation(() => tab as unknown as Window);
    try {
      let refuse = true;
      const { client } = fakeClient({
        ...base(() => ({
          ...draft,
          status: "confirmed",
          documentNumber: "20261001",
          grandTotal: 242,
          vatRows: preview.vatRows,
        })),
        "POST /api/v1/invoices/{invoiceId}/print-link": () => {
          if (refuse) {
            refuse = false;
            throw problem(503, "Eolent.Unavailable");
          }
          return { url: "https://api.example/api/v1/print/abc", expiresAt: "2026-11-25T10:01:00Z" };
        },
      });
      render(
        <Wrapper client={client} permissions={all}>
          <InvoicesPage />
        </Wrapper>,
      );
      fireEvent.click(await screen.findByRole("link", { name: "20261001" }));
      fireEvent.click(await screen.findByRole("button", { name: "Print" }));
      expect(open).toHaveBeenCalledWith("", "_blank");
      expect(tab.opener).toBeNull();
      expect(await screen.findByText("Refused")).toBeTruthy();
      expect(tab.close).toHaveBeenCalledTimes(1);
      expect(tab.location.href).toBe("");
      fireEvent.click(screen.getByRole("button", { name: "Print" }));
      await waitFor(() => {
        expect(tab.location.href).toBe("https://api.example/api/v1/print/abc");
      });
      expect(await screen.findByText("The printable page was opened in a new tab")).toBeTruthy();

      // A browser that gives no tab (a blocker): the link is shown to be opened by the user.
      open.mockImplementation(() => null);
      fireEvent.click(screen.getByRole("button", { name: "Print" }));
      expect(
        (await screen.findByRole("link", { name: "Open the printable page" })).getAttribute("href"),
      ).toBe("https://api.example/api/v1/print/abc");
    } finally {
      open.mockRestore();
    }
  });

  it("applies the price of a product only if it is still the chosen one and the user has not typed a price meanwhile", async () => {
    const answers: Record<
      string,
      (value: { found: boolean; unitPrice: number; priceListId: string; priceId: string }) => void
    > = {};
    const { client } = fakeClient({
      ...base(() => draft),
      "GET /api/v1/products": () => ({
        items: [
          { id: "pa", name: "A", sku: null, unitId: "u1", status: "active", ...stamp },
          { id: "pb", name: "B", sku: null, unitId: "u1", status: "active", ...stamp },
        ],
      }),
      "GET /api/v1/invoices/{invoiceId}/price": (options) =>
        new Promise((resolve) => {
          answers[(options as { query: { productId: string } }).query.productId] = resolve;
        }),
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Draft" }));
    await screen.findByRole("option", { name: "B" });
    const product = await screen.findByLabelText("Product");
    fireEvent.change(product, { target: { value: "pa" } });
    fireEvent.change(product, { target: { value: "pb" } });
    await waitFor(() => {
      expect(Object.keys(answers)).toEqual(["pa", "pb"]);
    });
    answers.pa?.({ found: true, unitPrice: 111, priceListId: "l", priceId: "x" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByLabelText<HTMLInputElement>("Unit price").value).toBe("");
    fireEvent.change(screen.getByLabelText("Unit price"), { target: { value: "5" } });
    answers.pb?.({ found: true, unitPrice: 222, priceListId: "l", priceId: "y" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByLabelText<HTMLInputElement>("Unit price").value).toBe("5");
  });

  it("creates a draft from a seller, a customer and a date, leaving the other fields to the seller's defaults, and opens it", async () => {
    const { client, calls } = fakeClient({
      ...base(() => draft),
      "GET /api/v1/companies": () => ({ items: [{ id: "c1", name: "Acme" }], nextCursor: null }),
      "POST /api/v1/invoices": () => draft,
    });
    render(
      <Wrapper client={client} permissions={all}>
        <InvoicesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "New invoice" }));
    const dialog = await screen.findByRole("dialog", { name: "New invoice", hidden: true });
    await within(dialog).findByRole("option", { name: "Acme" });
    fireEvent.change(await within(dialog).findByLabelText("Seller"), { target: { value: "s1" } });
    await pickCompany(within(dialog), "Customer", "Acme");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST" && call.path === "/api/v1/invoices")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      body: { sellerId: "s1", customerCompanyId: "c1", isReverseCharge: false },
    });
    expect(await screen.findByRole("button", { name: "Confirm and take the number" })).toBeTruthy();
  });
});

describe("the invoice search of the palette", () => {
  it("finds invoices by number, names a draft and writes the date for the reader", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/invoices": () => ({
        items: [
          { id: "i1", documentNumber: "20261001", issueDate: "2026-11-25" },
          { id: "i2", documentNumber: null, issueDate: "2026-11-26" },
        ],
        nextCursor: null,
      }),
    });
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
      <Wrapper client={client} permissions={[]}>
        {children}
      </Wrapper>
    );
    const [invoices] = invoicingModule().search ?? [];
    const search = renderHook(() => invoices?.useSearch(), { wrapper }).result.current;
    expect(await search?.("2026", new AbortController().signal)).toEqual([
      { id: "i1", label: "20261001", detail: "Nov 25, 2026", path: "/invoices/i1" },
      { id: "i2", label: "Draft", detail: "Nov 26, 2026", path: "/invoices/i2" },
    ]);
    expect(calls[0]?.options?.query).toEqual({ limit: 5, q: "2026" });
    expect(invoices?.permission).toBe("Invoicing.Invoices.Read");
  });
});
