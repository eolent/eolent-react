import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

/** What a page reports to the shell: which of its forms hold input that is not saved. */
export interface UnsavedRegistry {
  readonly add: (id: symbol) => void;
  readonly remove: (id: symbol) => void;
}

const UnsavedContext = createContext<UnsavedRegistry | undefined>(undefined);

/** The shell's side: the registry to give the pages (`UnsavedContext.Provider` in the shell) and a question, "is anything unsaved?", for the moment a move would leave the page. */
export function useUnsavedRegistry(): {
  readonly registry: UnsavedRegistry;
  readonly hasUnsaved: () => boolean;
  readonly Provider: typeof UnsavedContext.Provider;
} {
  const ids = useRef(new Set<symbol>());
  return useMemo(
    () => ({
      registry: {
        add: (id) => {
          ids.current.add(id);
        },
        remove: (id) => {
          ids.current.delete(id);
        },
      },
      hasUnsaved: () => ids.current.size > 0,
      Provider: UnsavedContext.Provider,
    }),
    [],
  );
}

/**
 * Tells the shell and the browser that a form holds input that is not saved: while `dirty` is true, a move to another page in the shell asks "Leave without saving?" first, and closing or reloading the tab shows the browser's own question. Pass
 * whether the form differs from the loaded record (not whether the user typed), so a saved form, or one put back as it was, does not ask. Going back with the browser's Back button cannot be held, which is why the question is for the menu, the
 * palette and the links of the shell only.
 */
export function useUnsavedChanges(dirty: boolean): void {
  const registry = useContext(UnsavedContext);
  const [id] = useState(() => Symbol("unsaved"));
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    registry?.add(id);
    const onUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      registry?.remove(id);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, registry, id]);
}
