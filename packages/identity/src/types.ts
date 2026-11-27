import type { paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

type JsonRequest<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

/** A user as the API shows it (`GET /api/v1/users/{userId}`). */
export type UserResponse = JsonBody<paths["/api/v1/users/{userId}"]["get"]>;
/** A role as the API shows it (`GET /api/v1/roles/{roleId}`). */
export type RoleResponse = JsonBody<paths["/api/v1/roles/{roleId}"]["get"]>;

/** The body of an invitation. */
export type InviteUserBody = JsonRequest<paths["/api/v1/users"]["post"]>;

/** The invitation body from the fields of a form: an empty name is left out, which the backend takes as none. */
export const asInviteBody = (fields: {
  readonly email: string;
  readonly displayName: string | null;
}): InviteUserBody =>
  fields.displayName === null
    ? { email: fields.email }
    : { email: fields.email, displayName: fields.displayName };
