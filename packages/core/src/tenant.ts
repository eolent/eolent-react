/** The tenant a session works in: a small observable value, shaped for React's `useSyncExternalStore` (`subscribe` and `get`) without depending on React. */
export interface TenantContext {
  /** The current tenant id, or undefined while none is chosen (a host principal, a signed-out visitor). */
  readonly get: () => string | undefined;
  readonly set: (tenantId: string | undefined) => void;
  /** Calls the listener after every change; returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

export function createTenantContext(initial?: string): TenantContext {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(tenantId) {
      if (tenantId === current) {
        return;
      }
      current = tenantId;
      [...listeners].forEach((listener) => {
        listener();
      });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
