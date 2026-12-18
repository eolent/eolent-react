import type { paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

type JsonRequest<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

/** A user as the API shows it (`GET /api/v1/users/{userId}`). */
export type UserResponse = JsonBody<paths["/api/v1/users/{userId}"]["get"]>;
/** A role as the API shows it (`GET /api/v1/roles/{roleId}`). */
export type RoleResponse = JsonBody<paths["/api/v1/roles/{roleId}"]["get"]>;

/** A department as the API shows it (`GET /api/v1/departments/{departmentId}`). */
export type DepartmentResponse = JsonBody<paths["/api/v1/departments/{departmentId}"]["get"]>;
/** A member of a department (`GET /api/v1/departments/{departmentId}/members`): the id, the e-mail and the name of a user. */
export type DepartmentMember = JsonBody<
  paths["/api/v1/departments/{departmentId}/members"]["get"]
>["items"][number];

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

/** The permission catalogue of the installed modules (`GET /api/v1/permissions`): a permission, the group it belongs to (null for a group) and its module. */
export type PermissionsResponse = JsonBody<paths["/api/v1/permissions"]["get"]>;
/** One permission of the catalogue. */
export type PermissionItem = PermissionsResponse["items"][number];
/** The body of a new role. */
export type CreateRoleBody = JsonRequest<paths["/api/v1/roles"]["post"]>;
