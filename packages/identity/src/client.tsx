import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { Client } from "@eolent/api-client";

const ClientContext = createContext<Client | undefined>(undefined);

/** Thrown when a screen of the module is used without its client: a wiring mistake, never "no data". */
export class MissingClientError extends Error {
  constructor() {
    super("The Identity screens need an IdentityClientProvider above them.");
    this.name = "MissingClientError";
  }
}

/** Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host). */
export function IdentityClientProvider(props: {
  readonly client: Client;
  readonly children?: ReactNode;
}): ReactNode {
  return <ClientContext value={props.client}>{props.children}</ClientContext>;
}

/** The client of the nearest provider. */
export function useClient(): Client {
  const client = useContext(ClientContext);
  if (client === undefined) {
    throw new MissingClientError();
  }
  return client;
}
