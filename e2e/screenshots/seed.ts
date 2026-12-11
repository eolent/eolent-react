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
