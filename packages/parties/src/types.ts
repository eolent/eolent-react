import type { ErpPaths } from "@eolent/api-client/erp";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/** A company as the API shows it (`GET /api/v1/companies/{companyId}`). */
export type CompanyResponse = JsonBody<ErpPaths["/api/v1/companies/{companyId}"]["get"]>;
/** A person as the API shows it. */
export type PersonResponse = JsonBody<ErpPaths["/api/v1/people/{personId}"]["get"]>;
/** A membership as the API shows it. */
export type MembershipResponse = JsonBody<ErpPaths["/api/v1/memberships/{membershipId}"]["get"]>;
/** A relationship name as the API shows it. */
export type RelationshipNameResponse = JsonBody<
  ErpPaths["/api/v1/relationship-names/{relationshipNameId}"]["get"]
>;

type JsonRequest<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

/** The body of a company create. */
export type CreateCompanyBody = JsonRequest<ErpPaths["/api/v1/companies"]["post"]>;
/** The body of an address create. */
export type CreateAddressBody = JsonRequest<ErpPaths["/api/v1/companies/{companyId}/addresses"]["post"]>;
/** The body of a person create. */
export type CreatePersonBody = JsonRequest<ErpPaths["/api/v1/people"]["post"]>;
/** The body of a membership create. */
export type CreateMembershipBody = JsonRequest<ErpPaths["/api/v1/memberships"]["post"]>;

// The generated body types list every property as required (each may be null) while a form builds them from its fields; the backend's validators decide what must have a value.
type Fields = Record<string, string | null>;

/** The create body of a company from the fields of a form. */
export const asCompanyBody = (fields: Fields): CreateCompanyBody => fields as unknown as CreateCompanyBody;
/** The create body of an address from the fields of a form. */
export const asAddressBody = (fields: Fields): CreateAddressBody => fields as unknown as CreateAddressBody;
/** The create body of a person from the fields of a form. */
export const asPersonBody = (fields: Fields): CreatePersonBody => fields as unknown as CreatePersonBody;
/** The create body of a membership from the fields of a form. */
export const asMembershipBody = (fields: Fields): CreateMembershipBody =>
  fields as unknown as CreateMembershipBody;

/** The texts of a relationship name: a language to its text, or to null to remove the language (a merge patch). The description types the values as text only. */
export const asTextsBody = (texts: Record<string, string | null>): Record<string, string> =>
  texts as unknown as Record<string, string>;
