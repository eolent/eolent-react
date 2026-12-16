/**
 * How the names of other records are read by their ids, for a column whose property is the id of one (a ticket's customer). The screen reads the names of the rows it shows one by one (`useNamesById`); an export has thousands of rows,
 * so it reads them in batches where the list of those records takes `filter[id]`.
 */
export interface NamesReader {
  /** The name of one record. */
  readonly one: (id: string, signal: AbortSignal) => Promise<string>;
  /** The names of several records in one call, by id; a record that is not there is left out. Give it only when the list takes `filter[id]` (`takesIds`). */
  readonly many?:
    ((ids: readonly string[], signal: AbortSignal) => Promise<ReadonlyMap<string, string>>) | undefined;
}

/** True when a list operation declares `id` as filterable, so that the names of many of its records can be read in one call. A backend generated before 0.2.0-alpha.12 does not. */
export function takesIds(list: { readonly filterable: readonly string[] }): boolean {
  return list.filterable.includes("id");
}

/** The client option that asks a list for the records with these ids. It is spread into a call made only when `takesIds` is true, so its type promises nothing: the call also compiles against a description without that filter. */
export function byIds(ids: readonly string[]): object {
  return { filter: { id: ids } };
}

/** The API takes 100 values in a filter; 50 ids are about 2 KB of address, which leaves room for a large token within the 8 KB many servers take. */
const batch = 50;
/** Without `filter[id]` every name is a call of its own: at most this many, then the ids stay. */
const mostSingleReads = 200;
/** How many calls run at the same time. */
const parallel = 4;

/** The names of the records with these ids. One that cannot be read, or is past the limit of single reads, is missing from the answer; only an abort is thrown. */
export async function readNames(
  reader: NamesReader,
  ids: readonly string[],
  signal: AbortSignal,
): Promise<ReadonlyMap<string, string>> {
  const wanted = [...new Set(ids)];
  const names = new Map<string, string>();
  const calls: (() => Promise<void>)[] = [];
  const { many } = reader;
  if (many === undefined) {
    for (const id of wanted.slice(0, mostSingleReads)) {
      calls.push(async () => {
        names.set(id, await reader.one(id, signal));
      });
    }
  } else {
    for (let from = 0; from < wanted.length; from += batch) {
      const part = wanted.slice(from, from + batch);
      calls.push(async () => {
        for (const [id, name] of await many(part, signal)) {
          names.set(id, name);
        }
      });
    }
  }
  const work = async (): Promise<void> => {
    for (let call = calls.shift(); call !== undefined; call = calls.shift()) {
      signal.throwIfAborted();
      try {
        await call();
      } catch {
        // The rows are read already: a name that cannot be read leaves its id in the file, it does not lose the export.
        signal.throwIfAborted();
      }
    }
  };
  await Promise.all(Array.from({ length: parallel }, work));
  return names;
}
