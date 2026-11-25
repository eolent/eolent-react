import type { ErpPaths } from "@eolent/api-client/erp";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;
type JsonRequest<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

/** A unit as the API shows it. */
export type UnitResponse = JsonBody<ErpPaths["/api/v1/units/{unitId}"]["get"]>;
/** A customer group as the API shows it. */
export type CustomerGroupResponse = JsonBody<ErpPaths["/api/v1/customer-groups/{customerGroupId}"]["get"]>;
/** A tax rate as the API shows it. */
export type TaxRateResponse = JsonBody<ErpPaths["/api/v1/tax-rates/{taxRateId}"]["get"]>;
/** A product as the API shows it. */
export type ProductResponse = JsonBody<ErpPaths["/api/v1/products/{productId}"]["get"]>;
/** A price list as the API shows it. */
export type PriceListResponse = JsonBody<ErpPaths["/api/v1/price-lists/{priceListId}"]["get"]>;
/** A seller as the API shows it, with its bank accounts and series. */
export type SellerResponse = JsonBody<ErpPaths["/api/v1/sellers/{sellerId}"]["get"]>;

// The generated create bodies list every property as required (each may be null) while a form builds them from its fields; the backend's validators decide what must have a value.
type Fields = Record<string, string | number | boolean | null>;

/** The create body of a unit from the fields of a form. */
export const asUnitBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/units"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/units"]["post"]>;
/** The create body of a customer group from the fields of a form. */
export const asGroupBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/customer-groups"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/customer-groups"]["post"]>;
/** The create body of a tax rate from the fields of a form. */
export const asTaxRateBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/tax-rates"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/tax-rates"]["post"]>;
/** The create body of a product from the fields of a form. */
export const asProductBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/products"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/products"]["post"]>;
/** The create body of a price list from the fields of a form. */
export const asPriceListBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/price-lists"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/price-lists"]["post"]>;
/** The create body of a seller from the fields of a form. */
export const asSellerBody = (fields: Fields): JsonRequest<ErpPaths["/api/v1/sellers"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/sellers"]["post"]>;
/** The create body of a bank account from the fields of a form. */
export const asBankAccountBody = (
  fields: Fields,
): JsonRequest<ErpPaths["/api/v1/sellers/{sellerId}/bank-accounts"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/sellers/{sellerId}/bank-accounts"]["post"]>;
/** The create body of a number series from the fields of a form. */
export const asSeriesBody = (
  fields: Fields,
): JsonRequest<ErpPaths["/api/v1/sellers/{sellerId}/series"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/sellers/{sellerId}/series"]["post"]>;
/** The create body of a price from the fields of a form. */
export const asPriceBody = (
  fields: Fields,
): JsonRequest<ErpPaths["/api/v1/price-lists/{priceListId}/prices"]["post"]> =>
  fields as unknown as JsonRequest<ErpPaths["/api/v1/price-lists/{priceListId}/prices"]["post"]>;

/** The change of a tax rate from the fields of a form (numbers already converted). */
export function asTaxRatePatch(
  fields: Record<string, unknown>,
): NonNullable<
  ErpPaths["/api/v1/tax-rates/{taxRateId}"]["patch"]["requestBody"]
>["content"]["application/merge-patch+json"] {
  const patch: unknown = fields;
  return patch as NonNullable<
    ErpPaths["/api/v1/tax-rates/{taxRateId}"]["patch"]["requestBody"]
  >["content"]["application/merge-patch+json"];
}

/** The change of a seller from the fields of a form (numbers already converted). */
export function asSellerPatch(
  fields: Record<string, unknown>,
): NonNullable<
  ErpPaths["/api/v1/sellers/{sellerId}"]["patch"]["requestBody"]
>["content"]["application/merge-patch+json"] {
  const patch: unknown = fields;
  return patch as NonNullable<
    ErpPaths["/api/v1/sellers/{sellerId}"]["patch"]["requestBody"]
  >["content"]["application/merge-patch+json"];
}

/** An invoice as the API shows it (`GET /api/v1/invoices/{invoiceId}`): a draft or a confirmed invoice with its lines, VAT rows and totals. */
export type InvoiceResponse = JsonBody<ErpPaths["/api/v1/invoices/{invoiceId}"]["get"]>;
/** The totals of an invoice as its lines are now, computed by the backend and saved nowhere. */
export type InvoicePreviewResponse = JsonBody<ErpPaths["/api/v1/invoices/{invoiceId}/preview"]["get"]>;

/** The create body of an invoice draft from the fields of a form. */
export function asInvoiceBody(
  fields: Record<string, unknown>,
): JsonRequest<ErpPaths["/api/v1/invoices"]["post"]> {
  const body: unknown = fields;
  return body as JsonRequest<ErpPaths["/api/v1/invoices"]["post"]>;
}

/** The create body of an invoice line from the fields of a form. */
export function asLineBody(
  fields: Record<string, unknown>,
): JsonRequest<ErpPaths["/api/v1/invoices/{invoiceId}/lines"]["post"]> {
  const body: unknown = fields;
  return body as JsonRequest<ErpPaths["/api/v1/invoices/{invoiceId}/lines"]["post"]>;
}

export function asLinePatch(
  fields: Record<string, unknown>,
): JsonRequest<ErpPaths["/api/v1/invoices/{invoiceId}/lines/{lineId}"]["patch"]> {
  const body: unknown = fields;
  return body as JsonRequest<ErpPaths["/api/v1/invoices/{invoiceId}/lines/{lineId}"]["patch"]>;
}
