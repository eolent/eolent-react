/** The description of an import: what a screen gives `ListPage` (`importRows`) so that it can offer _Import from Excel_ (hub spec/import.md). */

export type ImportFieldType =
  "string" | "int" | "long" | "decimal" | "bool" | "date" | "datetime" | "guid" | "json";

/** One column of the file: a property of the create request that a person may set. A secret and a field only the server writes are never one. */
export interface ImportColumn {
  /** The property of the create request (`partnerId`). */
  readonly name: string;
  /** The column's header, in the person's language. */
  readonly label: string;
  readonly type: ImportFieldType;
  readonly required?: boolean;
  /** A fixed list of values: a cell holds the label or the code. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** For a linked record written by its name: the property the row carries the name in (`partner`), which the server turns into the id of `name`. */
  readonly textName?: string;
}

/** One item of `errors` (spec/import.md section 2): `row` is the position in the rows sent, counted from 1. */
export interface ImportRowError {
  readonly row: number;
  readonly field?: string | null | undefined;
  readonly code: string;
  readonly detail?: string | null | undefined;
}

/** The answer of the import operation. */
export interface ImportAnswer {
  readonly wouldCreate?: number | null | undefined;
  readonly created?: number | null | undefined;
  readonly skipped: number;
  readonly errors: readonly ImportRowError[];
  readonly errorsTruncated?: boolean | null | undefined;
}

export interface ImportRequestOptions {
  /** True checks and writes nothing. */
  readonly dryRun: boolean;
  /** Sent as `Idempotency-Key` with a create: the same for every repeat of one confirmed import. Absent for a check. */
  readonly idempotencyKey?: string | undefined;
  readonly signal: AbortSignal;
}

export interface ImportDescription {
  /** The permissions the button needs, all of them: `Module.Plural.Import` and the create permission. */
  readonly permissions: readonly string[];
  readonly columns: readonly ImportColumn[];
  /** The property that tells records apart, for an entity with a key, or the properties that do so together (a price: its product and currency): rows whose record exists are skipped. Without it the person is told that sending again creates the rows again. */
  readonly keyName?: string | readonly string[];
  /** Calls `POST /api/v1/<things>/actions/import`. */
  readonly run: (
    rows: readonly Readonly<Record<string, unknown>>[],
    options: ImportRequestOptions,
  ) => Promise<ImportAnswer>;
}
