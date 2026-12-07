// The types of the contract. A company's implementation takes them from `@eolent/ui`, a development dependency of its package; this proof takes them from the default kit's sources in the
// repository. Only types are imported: nothing of the default kit runs in the plain kit.
import type * as Contract from "../../packages/ui/src/index.ts";

/** Every export of `@eolent/ui`, the shape the plain kit must have. */
export type Ui = typeof Contract;

/** The props of an export of the contract. */
export type PropsOf<K extends keyof Ui> = Ui[K] extends (props: infer P) => unknown ? P : never;

export type * from "../../packages/ui/src/index.ts";
