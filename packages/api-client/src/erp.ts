import { createClientFor } from "./client.ts";
import type { ClientOf, ClientOptions } from "./client.ts";
import type { FilterableProperties } from "./generated/erp-filterable.ts";
import type { SortableProperties } from "./generated/erp-sortable.ts";
import type { components, operations, paths } from "./generated/erp-schema.ts";

/** The client of the sales-invoicing host (Parties and Invoicing): typed from `openapi/erp.v1.json`, the golden description of `samples/erp` in eolent-dotnet. */
export type ErpClient = ClientOf<paths, FilterableProperties, SortableProperties>;

/** Creates the client of the sales-invoicing host; the options are those of `createClient`. */
export function createErpClient(options: ClientOptions): ErpClient {
  return createClientFor<paths, FilterableProperties, SortableProperties>(options);
}

export type {
  components as ErpComponents,
  FilterableProperties as ErpFilterableProperties,
  SortableProperties as ErpSortableProperties,
  operations as ErpOperations,
  paths as ErpPaths,
};
