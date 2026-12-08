// The types of the contract, taken from `@eolent/ui` as a company's implementation takes them (here a workspace development dependency of the repository root). Only types are imported:
// nothing of the default kit runs in the plain kit, and the dev servers of the proof resolve `@eolent/ui` to this folder for everything that runs.
import type * as Contract from "@eolent/ui";

/** Every export of `@eolent/ui`, the shape the plain kit must have. */
export type Ui = typeof Contract;

/** The props of an export of the contract. */
export type PropsOf<K extends keyof Ui> = Ui[K] extends (props: infer P) => unknown ? P : never;

export type * from "@eolent/ui";
