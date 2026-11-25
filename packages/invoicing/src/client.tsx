import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { ErpClient } from "@eolent/api-client/erp";

const ClientContext = createContext<ErpClient | undefined>(undefined);

/** Thrown when a screen of the module is used without its client: a wiring mistake, never "no data". */
export class MissingClientError extends Error {
  constructor() {
    super("The Invoicing screens need an InvoicingClientProvider above them.");
    this.name = "MissingClientError";
  }
}

/** Gives the screens of the module the client of the backend (`createErpClient`). */
export function InvoicingClientProvider(props: {
  readonly client: ErpClient;
  readonly children?: ReactNode;
}): ReactNode {
  return <ClientContext value={props.client}>{props.children}</ClientContext>;
}

/** The client of the nearest provider. */
export function useClient(): ErpClient {
  const client = useContext(ClientContext);
  if (client === undefined) {
    throw new MissingClientError();
  }
  return client;
}
