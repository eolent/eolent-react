import { readFileSync } from "node:fs";
import { request } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

// The data the screenshots show: invented names, fixed dates, made through the API as tenant B (the end-to-end tests work in tenant A, so their records never show here).
// Every record is looked up by its name first and made only when it is missing, so a second run (a retry, a backend that is kept) shows the same lists.

/** A token of the backend's token file (lines of NAME=token), e.g. `EOLENT_TOKEN_TENANT_B`. */
export function tokenOf(file: string, name: string): string {
  const line = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  if (line === undefined) {
    throw new Error(
      `The token ${name} is not in ${file}: is the backend running and writing its tokens there?`,
    );
  }
  return line.slice(name.length + 1);
}

type Row = Record<string, unknown> & { id: string; version?: number };

async function body(response: Awaited<ReturnType<APIRequestContext["get"]>>, what: string): Promise<unknown> {
  if (!response.ok()) {
    throw new Error(`${what} answered ${String(response.status())}: ${await response.text()}`);
  }
  return response.json();
}

async function list(api: APIRequestContext, path: string): Promise<Row[]> {
  const separator = path.includes("?") ? "&" : "?";
  const json = await body(await api.get(`${path}${separator}limit=100`), `GET ${path}`);
  return (Array.isArray(json) ? json : (json as { items: Row[] }).items) as Row[];
}

async function create(api: APIRequestContext, path: string, data: unknown, version?: number): Promise<Row> {
  // A change of a versioned record (a series of a seller, a line of an invoice) names the version it changes.
  const headers = version === undefined ? {} : { "If-Match": `"${String(version)}"` };
  return (await body(await api.post(path, { data, headers }), `POST ${path}`)) as Row;
}

/** The row of `path` that `match` finds, made with `data` when there is none. */
async function ensure(
  api: APIRequestContext,
  path: string,
  match: (row: Row) => boolean,
  data: unknown,
): Promise<Row> {
  return (await list(api, path)).find(match) ?? create(api, path, data);
}

const named =
  (name: string) =>
  (row: Row): boolean =>
    row.name === name;

async function context(baseURL: string, token: string): Promise<APIRequestContext> {
  return request.newContext({ baseURL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

/** The records of the sales-invoicing application's screenshots. */
export async function seedErp(baseURL: string, token: string): Promise<void> {
  const api = await context(baseURL, token);
  try {
    const hour = await ensure(api, "/api/v1/units", named("Hour"), { name: "Hour" });
    await ensure(api, "/api/v1/units", named("Piece"), { name: "Piece" });
    const standard = await ensure(api, "/api/v1/tax-rates", named("Standard 21"), {
      name: "Standard 21",
      ratePercent: 21,
      validFrom: "2026-01-01",
      isStandard: true,
    });
    await ensure(api, "/api/v1/tax-rates", named("Reduced 12"), {
      name: "Reduced 12",
      ratePercent: 12,
      validFrom: "2026-01-01",
      isStandard: false,
    });
    const wholesale = await ensure(api, "/api/v1/customer-groups", named("Wholesale"), { name: "Wholesale" });
    await ensure(api, "/api/v1/customer-groups", named("Retail"), { name: "Retail" });
    const consulting = await ensure(api, "/api/v1/products", named("Consulting hour"), {
      name: "Consulting hour",
      sku: "CONS-1",
      unitId: hour.id,
    });
    await ensure(api, "/api/v1/products", named("Workshop day"), {
      name: "Workshop day",
      sku: "WORK-1",
      unitId: hour.id,
    });
    await ensure(api, "/api/v1/price-lists", named("Wholesale 2026"), {
      name: "Wholesale 2026",
      customerGroupId: wholesale.id,
      validFrom: "2026-01-01",
      validTo: "2026-12-31",
    });
    const alder = await ensure(api, "/api/v1/companies", named("Alder Example Ltd"), {
      name: "Alder Example Ltd",
      kind: "legalEntity",
      registrationNumber: "10000001",
      country: "CZ",
      email: "office@alder.example",
    });
    const birch = await ensure(api, "/api/v1/companies", named("Birch Example Trading"), {
      name: "Birch Example Trading",
      kind: "legalEntity",
      registrationNumber: "10000002",
      country: "DE",
      email: "orders@birch.example",
    });
    const cedar = await ensure(api, "/api/v1/companies", named("Cedar Example Works"), {
      name: "Cedar Example Works",
      kind: "legalEntity",
      country: "AT",
    });
    // An address for the company's Addresses tab (the list does not carry the addresses: the company itself does).
    const cedarRecord = (await body(
      await api.get(`/api/v1/companies/${cedar.id}`),
      "GET the company",
    )) as Row;
    if (!Array.isArray(cedarRecord.addresses) || cedarRecord.addresses.length === 0) {
      await create(
        api,
        `/api/v1/companies/${cedar.id}/addresses`,
        {
          type: "postal",
          line1: "1 Example Street",
          line2: null,
          city: "Example City",
          postalCode: "1010",
          region: null,
          country: "AT",
          isPrimary: true,
        },
        cedarRecord.version,
      );
    }
    const ada = await ensure(
      api,
      "/api/v1/people",
      (r) => r.lastName === "Example" && r.firstName === "Ada",
      {
        firstName: "Ada",
        lastName: "Example",
        email: "ada@alder.example",
        confirmDistinct: true,
      },
    );
    await ensure(api, "/api/v1/people", (r) => r.lastName === "Sample" && r.firstName === "Ben", {
      firstName: "Ben",
      lastName: "Sample",
      email: "ben@birch.example",
      confirmDistinct: true,
    });
    if ((await list(api, "/api/v1/relationship-names")).length === 0) {
      await body(
        await api.post("/api/v1/relationship-names/starting-set"),
        "the starting set of relationship names",
      );
    }
    const names = await list(api, "/api/v1/relationship-names");
    const relationship = names[0];
    if (relationship === undefined) {
      throw new Error("The starting set of relationship names is empty.");
    }
    await ensure(api, "/api/v1/memberships", (r) => r.personId === ada.id && r.companyId === alder.id, {
      companyId: alder.id,
      personId: ada.id,
      relationshipNameId: relationship.id,
      validFrom: "2026-01-01",
      position: "Managing director",
    });
    const seller = await ensure(api, "/api/v1/sellers", (r) => r.companyId === alder.id, {
      companyId: alder.id,
      defaultCurrency: "EUR",
      defaultPaymentTermDays: 14,
      defaultPrintLanguage: "en",
    });
    if (!Array.isArray(seller.series) || seller.series.length === 0) {
      await create(
        api,
        `/api/v1/sellers/${seller.id}/series`,
        { format: "FV{yyyy}{counter:0000}", firstCounter: 1 },
        seller.version,
      );
    }
    const invoice = await ensure(api, "/api/v1/invoices", (r) => r.note === "Seeded for the screenshots", {
      sellerId: seller.id,
      customerCompanyId: birch.id,
      issueDate: "2026-01-15",
      taxPointDate: "2026-01-15",
      dueDate: "2026-01-29",
      currency: "EUR",
      isReverseCharge: false,
      note: "Seeded for the screenshots",
    });
    // The list does not carry the lines: the invoice itself does.
    const draft = (await body(await api.get(`/api/v1/invoices/${invoice.id}`), "GET the invoice")) as Row;
    if (!Array.isArray(draft.lines) || draft.lines.length === 0) {
      let version = draft.version;
      for (const line of [
        { narration: "Consulting", quantity: 2, unitPrice: 100, productId: consulting.id },
        { narration: "Travel costs", quantity: 1, unitPrice: 45.5, productId: null },
      ]) {
        const changed = await create(
          api,
          `/api/v1/invoices/${invoice.id}/lines`,
          { taxRateId: standard.id, ...line },
          version,
        );
        version = changed.version;
      }
    }
  } finally {
    await api.dispose();
  }
}

/** The records of the sample application's screenshots. */
export async function seedSample(baseURL: string, token: string): Promise<void> {
  const api = await context(baseURL, token);
  try {
    for (const name of ["Blue widget", "Green widget", "Red widget"]) {
      await ensure(api, "/api/v1/widgets", named(name), { name });
    }
    // The gadgets of the bench: a small tree with codes, and one dated link of its root to a widget.
    const workshop = await ensure(api, "/api/v1/gadgets", named("Workshop"), {
      name: "Workshop",
      countryCode: "CZ",
      currencyCode: "CZK",
    });
    for (const name of ["Bench", "Lathe"]) {
      await ensure(api, "/api/v1/gadgets", named(name), { name, parentId: workshop.id });
    }
    const widget = (await list(api, "/api/v1/widgets")).find(named("Red widget"));
    const links = `/api/v1/gadgets/${workshop.id}/links`;
    if (widget !== undefined && (await list(api, links)).length === 0) {
      await create(api, links, { widgetId: widget.id, validFrom: "2026-01-01" });
    }
    // The role and the invited user of the identity screens.
    await ensure(api, "/api/v1/roles", named("Accountant"), {
      name: "Accountant",
      description: "Reads the widgets",
    });
    await ensure(api, "/api/v1/users", (r) => r.email === "clara@beta.example", {
      email: "clara@beta.example",
      displayName: "Clara Clerk",
    });
  } finally {
    await api.dispose();
  }
}
