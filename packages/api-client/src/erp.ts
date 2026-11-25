import { createClientFor } from "./client.ts";
import type { ClientOf, ClientOptions } from "./client.ts";
import type { FilterableProperties } from "./generated/erp-filterable.ts";
import type { components, operations, paths } from "./generated/erp-schema.ts";

/** The client of the sales-invoicing host (Parties and Invoicing): typed from `openapi/erp.v1.json`, the golden description of `samples/erp` in eolent-dotnet. */
export type ErpClient = ClientOf<paths, FilterableProperties>;

/** Creates the client of the sales-invoicing host; the options are those of `createClient`. */
export function createErpClient(options: ClientOptions): ErpClient {
  return createClientFor<paths, FilterableProperties>(options);
}

export type {
  components as ErpComponents,
  FilterableProperties as ErpFilterableProperties,
  operations as ErpOperations,
  paths as ErpPaths,
};
