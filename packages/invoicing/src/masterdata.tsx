import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { useAsk, ProblemAlert, useCulture, useIsoSuggestions, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, createBody } from "@eolent/shell/forms";
import type { Values } from "@eolent/shell/forms";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import { CatalogScreen } from "./catalog.tsx";
import type { CatalogConfig } from "./catalog.tsx";
import { useClient } from "./client.tsx";
import { numberOrNull } from "./numbers.ts";
import {
  asGroupBody,
  asPriceBody,
  asPriceListBody,
  asProductBody,
  asTaxRateBody,
  asTaxRatePatch,
  asUnitBody,
} from "./types.ts";
import type {
  CustomerGroupResponse,
  PriceListResponse,
  ProductResponse,
  TaxRateResponse,
  UnitResponse,
} from "./types.ts";

const manage = "Invoicing.Catalog.Manage";

// The lists answer the deactivated records too (`includeDeactivated=true`), which a screen needs to reactivate them.
const withDeactivated = (
  signal: AbortSignal,
): { query: { includeDeactivated: true }; signal: AbortSignal } => ({
  query: { includeDeactivated: true },
  signal,
});

/** The units of measure (piece, hour, ...). */
export function UnitsPage(): ReactNode {
  const client = useClient();
  const config: CatalogConfig<UnitResponse> = {
    title: "invoicing.units.title",
    newLabel: "invoicing.units.new",
    managePermission: manage,
    columns: [{ label: "invoicing.field.name", render: (unit) => unit.name }],
    specs: (t) => [{ name: "name", label: t("invoicing.field.name"), required: true }],
    blank: {},
    valuesOf: (unit) => ({ name: unit.name }),
    fieldNames: ["name"],
    load: (_cursor, signal) => client.get("/api/v1/units", withDeactivated(signal)),
    create: (values, key) =>
      client.post("/api/v1/units", {
        body: asUnitBody(createBody(values, ["name"])),
        headers: { "Idempotency-Key": key },
      }),
    update: (unit, changed) =>
      client.patch("/api/v1/units/{unitId}", {
        path: { unitId: unit.id },
        body: changed,
        headers: { "If-Match": ifMatch(unit) },
      }),
    setActive: (unit, active) =>
      client.post(active ? "/api/v1/units/{unitId}/reactivate" : "/api/v1/units/{unitId}/deactivate", {
        path: { unitId: unit.id },
        headers: { "If-Match": ifMatch(unit) },
      }),
  };
  return <CatalogScreen config={config} />;
}

/** The customer groups, which price lists are made for. */
export function CustomerGroupsPage(): ReactNode {
  const client = useClient();
  const config: CatalogConfig<CustomerGroupResponse> = {
    title: "invoicing.groups.title",
    newLabel: "invoicing.groups.new",
    managePermission: manage,
    columns: [{ label: "invoicing.field.name", render: (group) => group.name }],
    specs: (t) => [{ name: "name", label: t("invoicing.field.name"), required: true }],
    blank: {},
    valuesOf: (group) => ({ name: group.name }),
    fieldNames: ["name"],
    load: (_cursor, signal) => client.get("/api/v1/customer-groups", withDeactivated(signal)),
    create: (values, key) =>
      client.post("/api/v1/customer-groups", {
        body: asGroupBody(createBody(values, ["name"])),
        headers: { "Idempotency-Key": key },
      }),
    update: (group, changed) =>
      client.patch("/api/v1/customer-groups/{customerGroupId}", {
        path: { customerGroupId: group.id },
        body: changed,
        headers: { "If-Match": ifMatch(group) },
      }),
    setActive: (group, active) =>
      client.post(
        active
          ? "/api/v1/customer-groups/{customerGroupId}/reactivate"
          : "/api/v1/customer-groups/{customerGroupId}/deactivate",
        { path: { customerGroupId: group.id }, headers: { "If-Match": ifMatch(group) } },
      ),
  };
  return <CatalogScreen config={config} />;
}

/** The tax rates of VAT. */
export function TaxRatesPage(): ReactNode {
  const client = useClient();
  const names = ["name", "ratePercent", "validFrom", "validTo"] as const;
  const config: CatalogConfig<TaxRateResponse> = {
    title: "invoicing.rates.title",
    newLabel: "invoicing.rates.new",
    managePermission: manage,
    columns: [
      { label: "invoicing.field.name", render: (rate) => rate.name },
      { label: "invoicing.field.ratePercent", render: (rate) => `${String(rate.ratePercent)} %` },
      { label: "invoicing.field.validFrom", render: (rate) => rate.validFrom ?? "" },
      { label: "invoicing.field.validTo", render: (rate) => rate.validTo ?? "" },
    ],
    specs: (t) => [
      { name: "name", label: t("invoicing.field.name"), required: true },
      {
        name: "ratePercent",
        label: t("invoicing.field.ratePercent"),
        help: t("invoicing.help.ratePercent"),
        type: "decimal",
      },
      { name: "validFrom", label: t("invoicing.field.validFrom"), type: "date" },
      { name: "validTo", label: t("invoicing.field.validTo"), type: "date" },
    ],
    blank: {},
    valuesOf: (rate) => ({
      name: rate.name,
      ratePercent: String(rate.ratePercent),
      validFrom: rate.validFrom ?? "",
      validTo: rate.validTo ?? "",
    }),
    fieldNames: names,
    load: (_cursor, signal) => client.get("/api/v1/tax-rates", withDeactivated(signal)),
    create: (values, key) =>
      client.post("/api/v1/tax-rates", {
        body: asTaxRateBody({ ...createBody(values, names), ratePercent: numberOrNull(values.ratePercent) }),
        headers: { "Idempotency-Key": key },
      }),
    update: (rate, changed) =>
      client.patch("/api/v1/tax-rates/{taxRateId}", {
        path: { taxRateId: rate.id },
        body: asTaxRatePatch(
          changed.ratePercent === undefined
            ? changed
            : { ...changed, ratePercent: numberOrNull(changed.ratePercent ?? undefined) },
        ),
        headers: { "If-Match": ifMatch(rate) },
      }),
    setActive: (rate, active) =>
      client.post(
        active ? "/api/v1/tax-rates/{taxRateId}/reactivate" : "/api/v1/tax-rates/{taxRateId}/deactivate",
        { path: { taxRateId: rate.id }, headers: { "If-Match": ifMatch(rate) } },
      ),
  };
  return <CatalogScreen config={config} />;
}

function useUnitOptions(): readonly { readonly value: string; readonly label: string }[] {
  const client = useClient();
  const { result } = useResource((signal) => client.get("/api/v1/units", { signal }), [client]);
  return [
    { value: "", label: "" },
    ...(result.state === "done"
      ? result.value.items.map((unit) => ({ value: unit.id, label: unit.name }))
      : []),
  ];
}

/** The products and services that go on invoice lines. */
export function ProductsPage(): ReactNode {
  const client = useClient();
  const units = useUnitOptions();
  const names = ["name", "sku", "unitId"] as const;
  const config: CatalogConfig<ProductResponse> = {
    title: "invoicing.products.title",
    newLabel: "invoicing.products.new",
    managePermission: manage,
    columns: [
      { label: "invoicing.field.name", render: (product) => product.name },
      { label: "invoicing.field.sku", render: (product) => product.sku ?? "" },
      {
        label: "invoicing.field.unit",
        render: (product) => units.find((unit) => unit.value === product.unitId)?.label ?? "",
      },
    ],
    specs: (t) => [
      { name: "name", label: t("invoicing.field.name"), required: true },
      { name: "sku", label: t("invoicing.field.sku") },
      { name: "unitId", label: t("invoicing.field.unit"), type: "select", options: units },
    ],
    blank: {},
    valuesOf: (product) => ({ name: product.name, sku: product.sku ?? "", unitId: product.unitId }),
    fieldNames: names,
    load: (_cursor, signal) => client.get("/api/v1/products", withDeactivated(signal)),
    create: (values, key) =>
      client.post("/api/v1/products", {
        body: asProductBody(createBody(values, names)),
        headers: { "Idempotency-Key": key },
      }),
    update: (product, changed) =>
      client.patch("/api/v1/products/{productId}", {
        path: { productId: product.id },
        body: changed,
        headers: { "If-Match": ifMatch(product) },
      }),
    setActive: (product, active) =>
      client.post(
        active ? "/api/v1/products/{productId}/reactivate" : "/api/v1/products/{productId}/deactivate",
        { path: { productId: product.id }, headers: { "If-Match": ifMatch(product) } },
      ),
  };
  return <CatalogScreen config={config} />;
}

/** The price lists of the customer groups, with the prices of the products in each. */
export function PriceListsPage(): ReactNode {
  const client = useClient();
  const { result } = useResource((signal) => client.get("/api/v1/customer-groups", { signal }), [client]);
  const groups = [
    { value: "", label: "" },
    ...(result.state === "done"
      ? result.value.items.map((group) => ({ value: group.id, label: group.name }))
      : []),
  ];
  const names = ["name", "customerGroupId", "validFrom", "validTo"] as const;
  const config: CatalogConfig<PriceListResponse> = {
    title: "invoicing.lists.title",
    newLabel: "invoicing.lists.new",
    managePermission: manage,
    columns: [
      { label: "invoicing.field.name", render: (list) => list.name },
      {
        label: "invoicing.field.group",
        render: (list) => groups.find((group) => group.value === list.customerGroupId)?.label ?? "",
      },
      { label: "invoicing.field.validFrom", render: (list) => list.validFrom ?? "" },
      { label: "invoicing.field.validTo", render: (list) => list.validTo ?? "" },
    ],
    specs: (t) => [
      { name: "name", label: t("invoicing.field.name"), required: true },
      { name: "customerGroupId", label: t("invoicing.field.group"), type: "select", options: groups },
      { name: "validFrom", label: t("invoicing.field.validFrom"), type: "date" },
      { name: "validTo", label: t("invoicing.field.validTo"), type: "date" },
    ],
    blank: {},
    valuesOf: (list) => ({
      name: list.name,
      customerGroupId: list.customerGroupId,
      validFrom: list.validFrom ?? "",
      validTo: list.validTo ?? "",
    }),
    fieldNames: names,
    load: (_cursor, signal) => client.get("/api/v1/price-lists", withDeactivated(signal)),
    create: (values, key) =>
      client.post("/api/v1/price-lists", {
        body: asPriceListBody(createBody(values, names)),
        headers: { "Idempotency-Key": key },
      }),
    update: (list, changed) =>
      client.patch("/api/v1/price-lists/{priceListId}", {
        path: { priceListId: list.id },
        body: changed,
        headers: { "If-Match": ifMatch(list) },
      }),
    setActive: (list, active) =>
      client.post(
        active
          ? "/api/v1/price-lists/{priceListId}/reactivate"
          : "/api/v1/price-lists/{priceListId}/deactivate",
        { path: { priceListId: list.id }, headers: { "If-Match": ifMatch(list) } },
      ),
  };
  return <CatalogScreen config={config} extra={(list) => <Prices key={list.id} list={list} />} />;
}

function Prices(props: { readonly list: PriceListResponse }): ReactNode {
  const t = useT();
  const culture = useCulture();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const iso = useIsoSuggestions();
  const [values, setValues] = useState<Values>({ currency: "CZK" });
  const products = useResource((signal) => client.get("/api/v1/products", { signal }), [client]);
  const prices = useResource(
    (signal) =>
      client.get("/api/v1/price-lists/{priceListId}/prices", {
        path: { priceListId: props.list.id },
        signal,
      }),
    [client, props.list.id],
  );
  const productOptions = [
    { value: "", label: "" },
    ...(products.result.state === "done"
      ? products.result.value.items.map((product) => ({ value: product.id, label: product.name }))
      : []),
  ];
  const money = new Intl.NumberFormat(culture, { minimumFractionDigits: 2 });
  return (
    <Card>
      {asking}
      <CardHeader>
        <CardTitle as="h2">{t("invoicing.prices.title", { name: props.list.name })}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {prices.result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
        {prices.result.state === "failed" ? (
          <ProblemAlert problem={prices.result.problem} onRetry={prices.reload} />
        ) : null}
        {prices.result.state === "done" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("invoicing.field.product")}</TableHead>
                <TableHead>{t("invoicing.field.currency")}</TableHead>
                <TableHead>{t("invoicing.field.unitPrice")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {prices.result.value.items.map((price) => (
                <TableRow key={price.id}>
                  <TableCell>
                    {productOptions.find((option) => option.value === price.productId)?.label ??
                      price.productId}
                  </TableCell>
                  <TableCell>{price.currency ?? ""}</TableCell>
                  <TableCell>{money.format(price.unitPrice)}</TableCell>
                  <TableCell>
                    <Allowed permission={manage}>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={change.pending}
                        onClick={() => {
                          ask(
                            {
                              title: t("invoicing.prices.remove.title"),
                              detail: t("invoicing.prices.remove.detail"),
                              confirmLabel: t("invoicing.prices.remove"),
                              cancelLabel: t("invoicing.cancel"),
                              destructive: true,
                            },
                            () => {
                              void change
                                .run(async () => {
                                  await client.delete("/api/v1/prices/{priceId}", {
                                    path: { priceId: price.id },
                                    headers: { "If-Match": ifMatch(price) },
                                  });
                                  return true;
                                })
                                .then((done) => {
                                  if (done !== undefined) {
                                    prices.reload();
                                  }
                                });
                            },
                          );
                        }}
                      >
                        {t("invoicing.prices.remove")}
                      </Button>
                    </Allowed>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
        <Allowed permission={manage}>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void change
                .run(
                  (key) =>
                    client.post("/api/v1/price-lists/{priceListId}/prices", {
                      path: { priceListId: props.list.id },
                      body: asPriceBody({
                        ...createBody(values, ["productId", "currency"]),
                        unitPrice: numberOrNull(values.unitPrice),
                      }),
                      headers: { "Idempotency-Key": key },
                    }),
                  { create: true },
                )
                .then((done) => {
                  if (done !== undefined) {
                    setValues({ currency: "CZK" });
                    prices.reload();
                  }
                });
            }}
          >
            <h3 className="text-sm font-medium">{t("invoicing.prices.add")}</h3>
            <Fields
              prefix="price"
              specs={[
                {
                  name: "productId",
                  label: t("invoicing.field.product"),
                  type: "select",
                  options: productOptions,
                },
                {
                  name: "currency",
                  label: t("invoicing.field.currency"),
                  help: t("invoicing.help.currency"),
                  suggestions: iso.currencies,
                },
                { name: "unitPrice", label: t("invoicing.field.unitPrice"), type: "decimal" },
              ]}
              values={values}
              errors={change.fields}
              disabled={change.pending}
              onChange={(name, value) => {
                setValues((previous) => ({ ...previous, [name]: value }));
              }}
            />
            {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
            <div className="flex justify-end">
              <Button type="submit" disabled={change.pending}>
                {t("invoicing.prices.add")}
              </Button>
            </div>
          </form>
        </Allowed>
      </CardContent>
    </Card>
  );
}
