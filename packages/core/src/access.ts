import { permissionNamePattern } from "./names.ts";

/** What `GET /api/v1/me/access` returns (spec/permissions.md section 4). */
export interface AccessResponse {
  readonly tenantId: string;
  /** The tenant's display name, when the backend knows it (optional in the specification: spec/permissions.md section 4). */
  readonly tenantName?: string;
  readonly permissions: readonly string[];
  readonly features: Readonly<Record<string, boolean | number | string>>;
  /**
   * How the deployment is run (spec/permissions.md section 4, spec/tenancy.md section 2a, hub ADR 0017): `single` has one built-in tenant, no host principals and no tenants module; `multi` has many. A backend that
   * does not send it is an older one, and it is read as `multi`.
   */
  readonly tenancy?: Tenancy;
  /**
   * The id of the caller's own user record in the tenant, when the backend says it (an entity whose records belong to a person is filtered by it: "Mine"). Optional and never required: an older backend does not send it, and a screen that needs it then leaves the
   * feature out instead of guessing from the token.
   */
  readonly userId?: string;
}

/** The deployment's tenancy mode. */
export type Tenancy = "single" | "multi";

/** What a route or a menu item needs from the caller: a permission, a boolean feature, or both. */
export interface Requirement {
  readonly permission?: string;
  readonly feature?: string;
  /** The screen is for a deployment with several tenants (the host's screens: tenants, host jobs, host settings); a `single` deployment never shows it, whatever the caller holds. */
  readonly multiTenantOnly?: boolean;
}

/** The caller's access in one tenant, with the tests the UI needs. Permissions are matched exactly: the list the backend sends is already expanded. */
export interface Access {
  readonly tenantId: string;
  /** The tenant's display name, or undefined when the backend gave none. */
  readonly tenantName?: string;
  /** The deployment's tenancy mode; `multi` when the backend did not say. */
  readonly tenancy: Tenancy;
  /** The id of the caller's own user record, or undefined when the backend gave none (`AccessResponse.userId`). */
  readonly userId?: string;
  /** Whether the deployment has one built-in tenant: the UI then shows no tenant name, no tenant switching and no host screens, and sends no `X-Eolent-Tenant`. */
  readonly isSingleTenant: boolean;
  has(permission: string): boolean;
  hasAny(permissions: readonly string[]): boolean;
  /** The effective value of a feature, or undefined when no installed module declares it. */
  feature(name: string): boolean | number | string | undefined;
  /** Whether the requirement is met; no requirement is always met. A feature requirement needs the feature to be boolean `true`. */
  allows(requirement: Requirement): boolean;
}

/** Thrown when the access response does not have the documented shape, so a wrong backend fails loudly instead of showing wrong menus. */
export class AccessFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccessFormatError";
  }
}

/** Reads a decoded JSON body as an access response, or throws {@link AccessFormatError}. */
export function parseAccessResponse(body: unknown): AccessResponse {
  if (typeof body !== "object" || body === null) {
    throw new AccessFormatError("The access response is not an object.");
  }
  const { tenantId, tenantName, permissions, features, tenancy, userId } = body as Record<string, unknown>;
  if (typeof tenantId !== "string" || tenantId.length === 0) {
    throw new AccessFormatError("The access response has no tenantId.");
  }
  if (!Array.isArray(permissions) || !permissions.every((p) => typeof p === "string")) {
    throw new AccessFormatError("The access response has no list of permissions.");
  }
  if (typeof features !== "object" || features === null || Array.isArray(features)) {
    throw new AccessFormatError("The access response has no features object.");
  }
  const values = Object.entries(features);
  if (!values.every(([, v]) => typeof v === "boolean" || typeof v === "number" || typeof v === "string")) {
    throw new AccessFormatError("A feature of the access response is not a boolean, an integer or a string.");
  }
  // The name is for display only: anything but a non-empty string is taken as "no name", so a cosmetic field never stops the application.
  const name = typeof tenantName === "string" && tenantName.trim().length > 0 ? tenantName.trim() : undefined;
  // Missing or unknown (an older backend, a mode of the future) is `multi`: behaviour unchanged.
  const mode: Tenancy = tenancy === "single" ? "single" : "multi";
  // Like the name, a cosmetic extra: anything but a non-empty string is taken as "not given".
  const user = typeof userId === "string" && userId.length > 0 ? userId : undefined;
  return {
    tenantId,
    tenancy: mode,
    ...(name === undefined ? {} : { tenantName: name }),
    ...(user === undefined ? {} : { userId: user }),
    permissions,
    features: Object.fromEntries(values),
  };
}

/** Builds the {@link Access} tests of a response. */
export function createAccess(response: AccessResponse): Access {
  const permissions = new Set(response.permissions);
  const features = new Map(Object.entries(response.features));
  const has = (permission: string): boolean => permissions.has(permission);
  return {
    tenantId: response.tenantId,
    tenancy: response.tenancy ?? "multi",
    isSingleTenant: response.tenancy === "single",
    ...(response.tenantName === undefined ? {} : { tenantName: response.tenantName }),
    ...(response.userId === undefined ? {} : { userId: response.userId }),
    has,
    hasAny: (list) => list.some(has),
    feature: (name) => features.get(name),
    allows: (requirement) =>
      (requirement.multiTenantOnly !== true || response.tenancy !== "single") &&
      (requirement.permission === undefined || has(requirement.permission)) &&
      (requirement.feature === undefined || features.get(requirement.feature) === true),
  };
}

/** Loads the caller's access with a function that gets the endpoint's JSON body (the API client's `get`, a test double). */
export async function loadAccess(getBody: () => Promise<unknown>): Promise<Access> {
  return createAccess(parseAccessResponse(await getBody()));
}

/** Whether a name looks like a permission or feature name; the registry uses it to refuse typos at registration. */
export function isValidName(name: string): boolean {
  return permissionNamePattern.test(name);
}
