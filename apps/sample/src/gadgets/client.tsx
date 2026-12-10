import { createContext, use } from "react";
import type { ReactNode } from "react";
import { createClientFor } from "@eolent/api-client";
import type { ClientOptions } from "@eolent/api-client";
import type { FilterableProperties } from "../generated/bench-filterable.ts";
import type { SortableProperties } from "../generated/bench-sortable.ts";
import type { paths } from "../generated/bench-schema.ts";

/** The client of the test bench: typed from `openapi/bench.v1.json`, the sample backend's description with `EOLENT_SAMPLE_BENCH` (docs/plans/kernel-bench.md). */
export function createBenchClient(options: ClientOptions) {
  return createClientFor<paths, FilterableProperties, SortableProperties>(options);
}

export type BenchClient = ReturnType<typeof createBenchClient>;
export type Gadget =
  paths["/api/v1/gadgets/{gadgetId}"]["get"]["responses"][200]["content"]["application/json"];
export type GadgetLink =
  paths["/api/v1/gadgets/{gadgetId}/links"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
export type NewGadget = paths["/api/v1/gadgets"]["post"]["requestBody"]["content"]["application/json"];
export type NewLink =
  paths["/api/v1/gadgets/{gadgetId}/links"]["post"]["requestBody"]["content"]["application/json"];
export type GadgetSortable = SortableProperties["/api/v1/gadgets"];
export type GadgetFilterable = FilterableProperties["/api/v1/gadgets"];

const Context = createContext<BenchClient | undefined>(undefined);

export function BenchClientProvider(props: {
  readonly client: BenchClient | undefined;
  readonly children?: ReactNode;
}): ReactNode {
  return <Context value={props.client}>{props.children}</Context>;
}

export function useBenchClient(): BenchClient {
  const client = use(Context);
  if (client === undefined) {
    throw new Error("No backend client: sign in first.");
  }
  return client;
}
