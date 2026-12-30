import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ApiError } from "@eolent/api-client";
import type { Problem } from "@eolent/api-client";
import { useT } from "./i18n.tsx";
import { useToast, useToastsShown } from "./toast.tsx";
import type { ToastAction } from "./toast.tsx";

export { byIds, takesIds } from "./names.ts";
export type { NamesReader } from "./names.ts";

/**
 * The data helpers of the screens (`@eolent/shell/data`): loading a resource, a keyset-paged list, a change with its precondition and idempotency key, and the field errors of a problem. They know
 * no client and no path: a screen passes the function that calls the API (`() => client.get(...)`), so they work with any typed client.
 */

/** A problem for a failure that is not an `ApiError` (a network error): shown as "something went wrong", with no internals. */
export function problemOf(error: unknown): Problem {
  if (error instanceof ApiError) {
    return error.problem;
  }
  return {
    type: "urn:eolent:error:Eolent.Unexpected",
    title: "",
    status: 0,
    code: "Eolent.Unexpected",
    traceId: "",
  };
}

/** The per-field messages of a validation problem: the pointer of each item (`/lastName` becomes `lastName`, `/addresses/0/city` stays a path) to its detail, or its code when it has none. */
export function fieldErrors(problem: Problem | undefined): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const item of problem?.errors ?? []) {
    const { pointer, parameter, code, detail } = item as {
      pointer?: string;
      parameter?: string;
      code?: string;
      detail?: string;
    };
    // RFC 6901: `~1` is a slash and `~0` a tilde inside a name (decoded in this order).
    const field =
      pointer === undefined
        ? parameter
        : pointer.replace(/^\//, "").replaceAll("~1", "/").replaceAll("~0", "~");
    if (field !== undefined && field !== "" && !Object.hasOwn(result, field)) {
      result[field] = detail ?? code ?? "";
    }
  }
  return result;
}

/** Whether a problem has a violation with this code (for example `Parties.Person.NameExists`): for a form that asks the user for something only when the backend asked for it. */
export function hasErrorCode(problem: Problem | undefined, code: string): boolean {
  return (problem?.errors ?? []).some((item) => (item as { code?: string }).code === code);
}

/** What a load is in: loading, the value, or the problem. */
export type Loaded<T> =
  | { readonly state: "loading" }
  | { readonly state: "done"; readonly value: T }
  | { readonly state: "failed"; readonly problem: Problem };

/**
 * Loads a resource when `deps` change and again on `reload()`. A change of `deps` (another record) starts again from loading, but in an effect, so the render in which `deps` changed still returns the previous record: key the screen by the record's id (`key={id}`) and it never shows one record under another's key; `reload()` keeps the
 * value on screen until the new one arrives, so a form that is open stays mounted and what was typed in it stays. A late answer of an old load is ignored.
 */
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
): { readonly result: Loaded<T>; readonly reload: () => void } {
  const [result, setResult] = useState<Loaded<T>>({ state: "loading" });
  const [version, setVersion] = useState(0);
  const loaded = useRef<unknown>(undefined);
  const stable = useCallback(load, deps);
  useEffect(() => {
    const controller = new AbortController();
    if (loaded.current !== stable) {
      // Another key: nothing of the previous one stays on screen.
      loaded.current = stable;
      setResult({ state: "loading" });
    }
    stable(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) {
          setResult({ state: "done", value });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ state: "failed", problem: problemOf(error) });
        }
      },
    );
    return () => {
      controller.abort();
    };
  }, [stable, version]);
  const reload = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);
  return { result, reload };
}

/** One page of a list as the API answers it (spec/api-conventions.md section 5). */
export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor?: string | null | undefined;
  /** How many there are in all, when the request asked (`includeTotal`). */
  readonly totalCount?: number | null | undefined;
}

/** The state of a keyset-paged list. */
export interface ListState<T> {
  readonly items: readonly T[];
  readonly hasMore: boolean;
  readonly loading: boolean;
  readonly problem: Problem | undefined;
  /** Loads the next page and appends it. */
  readonly more: () => void;
  /** Starts again from the first page. */
  readonly reload: () => void;
}

/**
 * A keyset-paged list: the first page loads when `deps` change (a new filter, a new search), `more()` appends the next one with the cursor the backend gave. A late answer for an old filter is ignored,
 * and a failed page keeps what was loaded and shows the problem.
 */
export function useList<T>(
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>,
  deps: readonly unknown[],
): ListState<T> {
  const [items, setItems] = useState<readonly T[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const generation = useRef(0);
  const stable = useCallback(load, deps);

  const fetchPage = useCallback(
    (from: string | undefined, append: boolean, signal: AbortSignal, mine: number) => {
      setLoading(true);
      setProblem(undefined);
      stable(from, signal).then(
        (page) => {
          if (signal.aborted || mine !== generation.current) {
            return;
          }
          setItems((previous) => (append ? [...previous, ...page.items] : page.items));
          setCursor(page.nextCursor ?? undefined);
          setHasMore(page.nextCursor !== null && page.nextCursor !== undefined);
          setLoading(false);
        },
        (error: unknown) => {
          if (signal.aborted || mine !== generation.current) {
            return;
          }
          setProblem(problemOf(error));
          setLoading(false);
        },
      );
    },
    [stable],
  );

  useEffect(() => {
    const controller = new AbortController();
    generation.current += 1;
    setItems([]);
    setCursor(undefined);
    setHasMore(false);
    fetchPage(undefined, false, controller.signal, generation.current);
    return () => {
      controller.abort();
    };
  }, [fetchPage, version]);

  const moreController = useRef<AbortController | undefined>(undefined);
  useEffect(
    () => () => {
      moreController.current?.abort();
    },
    [],
  );
  const more = useCallback(() => {
    if (cursor === undefined || loading) {
      return;
    }
    moreController.current?.abort();
    moreController.current = new AbortController();
    fetchPage(cursor, true, moreController.current.signal, generation.current);
  }, [cursor, fetchPage, loading]);
  const reload = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);
  return { items, hasMore, loading, problem, more, reload };
}

/** A new idempotency key (spec/api-conventions.md section 7): a UUID, made once for an intended create and reused for every retry of it. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

/** What a `run` may say about itself. */
export interface ChangeOptions {
  /** True for a create: the idempotency key is renewed after a success, and the toast says "Created" instead of "Saved". */
  readonly create?: boolean;
  /** The toast shown after a success (already localized); `null` shows none (for what is not a change the user would expect to be told about, such as asking for a print link). */
  readonly success?: string | null;
  /** A way to take the change back, offered in the toast ("Undo"); the toast stays longer for it. */
  readonly undo?: ToastAction;
  /**
   * Where a refusal shows. `inline` (the default): in `problem`, for the page to show where the change was asked (a form's `ProblemAlert`). `toast`: as an error toast that stays until closed, for a page action that has no form
   * of its own (_Refresh now_, _Run now_), so its failure never lands in a toolbar. A refusal with field errors or a `412` stays in `problem` either way (a form or the stale notice needs it), and so does every refusal when no `ToastProvider` is mounted, so none is lost.
   */
  readonly failure?: "inline" | "toast";
}

/** The state of a change in flight. */
export interface ChangeState {
  /** True from the moment the request starts until it settles: the submit control of the form is disabled meanwhile, so a second click cannot send a second request. */
  readonly pending: boolean;
  /** The problem of the last attempt, or undefined. */
  readonly problem: Problem | undefined;
  /** The per-field messages of that problem. */
  readonly fields: Readonly<Record<string, string>>;
  /** True when the last attempt was refused with `412`: the resource changed under the user, who should reload and keep the input. */
  readonly stale: boolean;
  /** The idempotency key of this form's create: the same until a create succeeds. */
  readonly idempotencyKey: string;
  /**
   * Runs the call; resolves with its result, or undefined when it failed (the problem is in the state). A second call while one is pending does nothing. With `{ create: true }` the idempotency key is
   * renewed after a success (the next create is a new intention); a change or an action does not touch it.
   */
  readonly run: <T>(
    call: (idempotencyKey: string) => Promise<T>,
    options?: ChangeOptions,
  ) => Promise<T | undefined>;
  /** Forgets the problem. */
  readonly clear: () => void;
}

/** A change (a create, a patch, an action) with the rules of the concurrency and idempotency conventions built in. */
export function useChange(): ChangeState {
  const toasts = useToast();
  const toastsShown = useToastsShown();
  const t = useT();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const [key, setKey] = useState(newIdempotencyKey);
  const busy = useRef(false);
  const run = useCallback(
    async <T,>(
      call: (idempotencyKey: string) => Promise<T>,
      options?: ChangeOptions,
    ): Promise<T | undefined> => {
      if (busy.current) {
        return undefined;
      }
      busy.current = true;
      setPending(true);
      setProblem(undefined);
      try {
        const value = await call(key);
        if (options?.create === true) {
          // The create is done: the next one is a new intention and gets a new key.
          setKey(newIdempotencyKey());
        }
        // What the user did is confirmed where they look, whatever the page does with the result.
        if (options?.success !== null) {
          toasts.notify(
            options?.success ?? t(options?.create === true ? "shell.toast.created" : "shell.toast.saved"),
            "success",
            options?.undo,
          );
        }

        return value;
      } catch (error) {
        const refusal = problemOf(error);
        // The person was asked about these warnings and said no: a form marks its fields, and nothing else is said.
        if (error instanceof ApiError && error.declined && Object.keys(fieldErrors(refusal)).length === 0) {
          return undefined;
        }
        if (
          options?.failure === "toast" &&
          // Without a ToastProvider (a page rendered alone) the refusal stays in problem, so it is never lost.
          toastsShown &&
          refusal.status !== 412 &&
          Object.keys(fieldErrors(refusal)).length === 0
        ) {
          toasts.problem(refusal);
        } else {
          setProblem(refusal);
        }
        return undefined;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [key, toasts, toastsShown, t],
  );
  const clear = useCallback(() => {
    setProblem(undefined);
  }, []);
  return {
    pending,
    problem,
    fields: fieldErrors(problem),
    stale: problem?.status === 412,
    idempotencyKey: key,
    run,
    clear,
  };
}

/** The messages of one language of a module: the object itself, or a function that loads it when the language is chosen (a dynamic `import()` of the language's file). */
export type ModuleMessages =
  | Readonly<Record<string, string>>
  | (() => Promise<
      Readonly<Record<string, string>> | { readonly default: Readonly<Record<string, string>> }
    >);

/** The messages of the modules, by culture: a module registers its catalog under its own prefix and the host builds the translator's fallback from them. */
export interface MessageCatalog {
  /**
   * Registers a module's messages (`parties.company.title` belongs to module `parties`); a key outside the prefix or one that another module already has throws. A language may be the messages themselves
   * or a function that loads them (`de: () => import("./messages.de.ts")`): such a language is fetched by `load` when it is chosen, and the keys of a loaded language are checked against the prefix then.
   */
  readonly register: (module: string, byCulture: Readonly<Record<string, ModuleMessages>>) => void;
  /** Loads the languages of a culture (its language, then the culture itself) of every module that has them as functions. A language whose load fails is left out, so its texts are English. */
  readonly load: (culture: string) => Promise<void>;
  /** The messages of a culture of every module that are loaded now, falling back from `cs-CZ` to `cs` and then to `en`. */
  readonly forCulture: (culture: string) => Readonly<Record<string, string>>;
}

function ownKeys(
  module: string,
  owners: Map<string, string>,
  messages: Readonly<Record<string, string>>,
): void {
  for (const key of Object.keys(messages)) {
    if (!key.startsWith(`${module}.`)) {
      throw new Error(`The message key "${key}" does not start with "${module}.".`);
    }
    const owner = owners.get(key);
    if (owner !== undefined && owner !== module) {
      throw new Error(`The message key "${key}" belongs to module "${owner}".`);
    }
  }
}

/** Creates a catalog of module messages. */
export function createMessageCatalog(): MessageCatalog {
  const modules = new Map<string, Readonly<Record<string, ModuleMessages>>>();
  const owners = new Map<string, string>();
  // The languages loaded so far: module, then culture tag.
  const loaded = new Map<string, Map<string, Readonly<Record<string, string>>>>();
  const loading = new Map<string, Promise<void>>();

  function messagesOf(module: string, byCulture: Readonly<Record<string, ModuleMessages>>, tag: string) {
    const source = Object.hasOwn(byCulture, tag) ? byCulture[tag] : undefined;
    return typeof source === "function" ? loaded.get(module)?.get(tag) : source;
  }

  return {
    register: (module, byCulture) => {
      if (modules.has(module)) {
        throw new Error(`The messages of module "${module}" are registered already.`);
      }
      // Everything is checked before anything is stored: a registration that throws leaves the catalog as it was.
      const keys = new Set<string>();
      for (const messages of Object.values(byCulture)) {
        if (typeof messages === "function") {
          continue;
        }
        ownKeys(module, owners, messages);
        for (const key of Object.keys(messages)) {
          keys.add(key);
        }
      }
      for (const key of keys) {
        owners.set(key, module);
      }
      modules.set(module, byCulture);
    },
    load: async (culture) => {
      const language = culture.split("-")[0] ?? culture;
      const tags = language === culture ? [culture] : [language, culture];
      const work: Promise<void>[] = [];
      for (const [module, byCulture] of modules) {
        for (const tag of tags) {
          const source = Object.hasOwn(byCulture, tag) ? byCulture[tag] : undefined;
          if (typeof source !== "function" || loaded.get(module)?.has(tag) === true) {
            continue;
          }
          const id = `${module}\u0000${tag}`;
          let pending = loading.get(id);
          if (pending === undefined) {
            // A loader that throws before it returns a promise is a failed load too.
            pending = Promise.resolve()
              .then(() => source())
              .then((result) => {
                const messages = (
                  "default" in result && typeof result.default === "object" ? result.default : result
                ) as Readonly<Record<string, string>>;
                ownKeys(module, owners, messages);
                const own = loaded.get(module) ?? new Map<string, Readonly<Record<string, string>>>();
                own.set(tag, messages);
                loaded.set(module, own);
              })
              .catch(() => {
                // A language that cannot be fetched, or has keys outside its module, is left out (English shows); the next `load` tries again.
              })
              .finally(() => {
                loading.delete(id);
              });
            loading.set(id, pending);
          }
          work.push(pending);
        }
      }
      await Promise.all(work);
    },
    forCulture: (culture) => {
      const language = culture.split("-")[0] ?? culture;
      const merged: Record<string, string> = {};
      for (const [module, byCulture] of modules) {
        Object.assign(
          merged,
          messagesOf(module, byCulture, "en"),
          messagesOf(module, byCulture, language),
          messagesOf(module, byCulture, culture),
        );
      }
      return merged;
    },
  };
}

/**
 * The names of records read by id, for the rows of a list that shows who or what they point at (a company, a person): one read per distinct id, kept across renders, so a list that grows by a page
 * reads only the new ids. A record that cannot be read shows as its id. The `read` function gets the id and the signal and answers the name; it must be stable (made from a client): when it changes
 * the kept names are dropped and read again.
 */
export function useNamesById(
  ids: readonly string[],
  read: (id: string, signal: AbortSignal) => Promise<string>,
): (id: string) => string {
  const key = [...new Set(ids)].sort().join(",");
  const kept = useRef<{ readonly read: typeof read; readonly names: Map<string, string> }>({
    read,
    names: new Map(),
  });
  // Counts the names that arrived; a new count renders the names again.
  const [, nameArrived] = useReducer((count: number) => count + 1, 0);
  if (kept.current.read !== read) {
    kept.current = { read, names: new Map() };
  }
  const names = kept.current.names;
  useEffect(() => {
    const missing = key === "" ? [] : key.split(",").filter((id) => !names.has(id));
    if (missing.length === 0) {
      return undefined;
    }
    const controller = new AbortController();
    for (const id of missing) {
      read(id, controller.signal).then(
        (name) => {
          if (!controller.signal.aborted) {
            names.set(id, name);
            nameArrived();
          }
        },
        () => {
          if (!controller.signal.aborted) {
            names.set(id, id);
            nameArrived();
          }
        },
      );
    }
    return () => {
      controller.abort();
    };
  }, [read, key, names]);
  return (id) => names.get(id) ?? id;
}
