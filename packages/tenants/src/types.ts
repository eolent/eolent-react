import type { paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

type JsonRequest<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

/** A tenant as the API shows it (`GET /api/v1/tenants/{tenantId}`). */
export type TenantResponse = JsonBody<paths["/api/v1/tenants/{tenantId}"]["get"]>;

/** The body of a new tenant. */
export type CreateTenantBody = JsonRequest<paths["/api/v1/tenants"]["post"]>;

/** The body of a new tenant from the fields of a form: an empty administrator leaves the tenant with none, and an empty slug is the backend's to refuse. */
export const asCreateBody = (fields: {
  readonly slug: string;
  readonly name: string;
  readonly administrator: string | null;
}): CreateTenantBody => ({
  slug: fields.slug,
  name: fields.name,
  administrator: fields.administrator === null ? null : { email: fields.administrator },
});
