import { createContext, useContext, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Access, Requirement } from "../access.ts";
import type { AuthSession, AuthUser } from "../auth.ts";
import type { TenantContext } from "../tenant.ts";

/** Thrown by the hooks when no provider is above them, a wiring mistake that must not look like "no permission". */
export class MissingProviderError extends Error {
  constructor(provider: string) {
    super(`${provider} is missing: wrap the application in it.`);
    this.name = "MissingProviderError";
  }
}

const AccessContext = createContext<Access | null | undefined>(undefined);
const TenantReactContext = createContext<TenantContext | undefined>(undefined);

/** Provides the caller's access; `null` means "not loaded yet or signed out", in which case every test answers no. */
export function AccessProvider(props: {
  readonly access: Access | null;
  readonly children?: ReactNode;
}): ReactNode {
  return <AccessContext value={props.access}>{props.children}</AccessContext>;
}

/** Provides the tenant context to {@link useTenantId}. */
export function TenantProvider(props: {
  readonly tenant: TenantContext;
  readonly children?: ReactNode;
}): ReactNode {
  return <TenantReactContext value={props.tenant}>{props.children}</TenantReactContext>;
}

/** The caller's access, or null while there is none. */
export function useAccess(): Access | null {
  const access = useContext(AccessContext);
  if (access === undefined) {
    throw new MissingProviderError("AccessProvider");
  }
  return access;
}

/** Whether the caller holds the permission (exact match); false while there is no access. */
export function usePermission(permission: string): boolean {
  return useAccess()?.has(permission) ?? false;
}

/** The effective value of a feature, or undefined when it is unknown or there is no access. */
export function useFeature(name: string): boolean | number | string | undefined {
  return useAccess()?.feature(name);
}

/** The current tenant id; re-renders when it changes. */
export function useTenantId(): string | undefined {
  const tenant = useContext(TenantReactContext);
  if (tenant === undefined) {
    throw new MissingProviderError("TenantProvider");
  }
  return useSyncExternalStore(tenant.subscribe, tenant.get);
}

/** Renders the children only when the caller meets the requirement; otherwise the fallback (nothing by default). Without any requirement it renders the fallback, never the children. */
export function Allowed(
  props: Requirement & { readonly fallback?: ReactNode; readonly children?: ReactNode },
): ReactNode {
  const access = useAccess();
  const { permission, feature } = props;
  // An empty requirement is a wiring mistake (often a prop that came from a lookup and is undefined), so the gate fails closed instead of showing the children to everyone.
  if (permission === undefined && feature === undefined) {
    return props.fallback ?? null;
  }
  const requirement: Requirement = {
    ...(permission === undefined ? {} : { permission }),
    ...(feature === undefined ? {} : { feature }),
  };
  return access?.allows(requirement) === true ? props.children : (props.fallback ?? null);
}

const AuthReactContext = createContext<AuthSession | undefined>(undefined);

/** Provides the sign-in session to {@link useAuthSession} and {@link useAuthUser}. */
export function AuthProvider(props: {
  readonly session: AuthSession;
  readonly children?: ReactNode;
}): ReactNode {
  return <AuthReactContext value={props.session}>{props.children}</AuthReactContext>;
}

/** The session itself, for `signIn`, `signOut` and the API client's `getToken`. */
export function useAuthSession(): AuthSession {
  const session = useContext(AuthReactContext);
  if (session === undefined) {
    throw new MissingProviderError("AuthProvider");
  }
  return session;
}

/** The signed-in user, or undefined; re-renders when the session changes. */
export function useAuthUser(): AuthUser | undefined {
  const session = useAuthSession();
  return useSyncExternalStore(session.subscribe, session.getUser);
}
