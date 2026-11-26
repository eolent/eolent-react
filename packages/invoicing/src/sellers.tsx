import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  useAsk,
  ProblemAlert,
  RecordLink,
  useIsoSuggestions,
  useSelectedRecord,
  useT,
  useUnsavedChanges,
} from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions, StaleNotice, createBody, patchBody, valuesOf } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { integerOrNull } from "./numbers.ts";
import { CompanyPicker, useCompanyNames } from "./picker.tsx";
import { asBankAccountBody, asSellerBody, asSellerPatch, asSeriesBody } from "./types.ts";
import type { SellerResponse } from "./types.ts";

const manage = "Invoicing.Sellers.Manage";
const names = [
  "defaultCurrency",
  "accountingCurrency",
  "defaultPaymentTermDays",
  "defaultPrintLanguage",
] as const;

/**
 * An example of a document number, to show what a format makes: `{yyyy}` is the year of the example date and `{counter:0000}` is the counter written with at least that many digits. It is only an
 * illustration for the person who types the format; the backend takes the real number when an invoice is confirmed.
 */
export function numberExample(format: string, counter: number, year: number): string {
  return format
    .replace(/\{yyyy\}/g, String(year))
    .replace(/\{counter(?::(0+))?\}/g, (_match, zeros: string | undefined) =>
      String(counter).padStart(zeros?.length ?? 0, "0"),
    );
}

function useSellerSpecs(): readonly FieldSpec[] {
  const t = useT();
  const iso = useIsoSuggestions();
  return [
    {
      name: "defaultCurrency",
      label: t("invoicing.field.defaultCurrency"),
      help: t("invoicing.help.currency"),
      suggestions: iso.currencies,
    },
    {
      name: "accountingCurrency",
      label: t("invoicing.field.accountingCurrency"),
      help: t("invoicing.help.currency"),
      suggestions: iso.currencies,
    },
    { name: "defaultPaymentTermDays", label: t("invoicing.field.paymentTerm"), type: "integer" },
    {
      name: "defaultPrintLanguage",
      label: t("invoicing.field.printLanguage"),
      help: t("invoicing.help.language"),
    },
  ];
}

/** The selling organisations of the tenant: the list, a new seller (a Parties company with the defaults of its invoices), and for the selected one its defaults, bank accounts and number series. */
export function SellersPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [selected, setSelected] = useSelectedRecord("/sellers");
  const [creating, setCreating] = useState(false);
  const { result, reload } = useResource((signal) => client.get("/api/v1/sellers", { signal }), [client]);
  const companyName = useCompanyNames(
    result.state === "done" ? result.value.items.map((seller) => seller.companyId) : [],
  );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("invoicing.sellers.title")}</CardTitle>
          <Allowed permission={manage}>
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("invoicing.sellers.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
          {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
          {result.state === "done" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("invoicing.field.company")}</TableHead>
                  <TableHead>{t("invoicing.field.defaultCurrency")}</TableHead>
                  <TableHead>{t("invoicing.field.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.value.items.map((seller) => (
                  <TableRow key={seller.id} aria-selected={seller.id === selected}>
                    <TableCell>
                      <RecordLink
                        base="/sellers"
                        id={seller.id}
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                        onSelect={() => {
                          setSelected(seller.id);
                        }}
                      >
                        {companyName(seller.companyId)}
                      </RecordLink>
                    </TableCell>
                    <TableCell>{seller.defaultCurrency}</TableCell>
                    <TableCell>
                      <Badge variant={seller.status === "active" ? "default" : "secondary"}>
                        {t(`invoicing.status.${seller.status}`)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>
      {selected === undefined ? null : (
        <SellerDetail
          key={selected}
          id={selected}
          companyName={companyName}
          onChanged={reload}
          onClose={() => {
            setSelected(undefined);
          }}
        />
      )}
      <Dialog
        open={creating}
        title={t("invoicing.sellers.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewSeller
          onCreated={(id) => {
            setCreating(false);
            setSelected(id);
            reload();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      </Dialog>
    </div>
  );
}

function NewSeller(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({
    defaultCurrency: "CZK",
    accountingCurrency: "CZK",
    defaultPaymentTermDays: "14",
  });
  const specs = useSellerSpecs();
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run(
            (key) =>
              client.post("/api/v1/sellers", {
                body: asSellerBody({
                  ...createBody(values, [
                    "companyId",
                    "defaultCurrency",
                    "accountingCurrency",
                    "defaultPrintLanguage",
                  ]),
                  defaultPaymentTermDays: integerOrNull(values.defaultPaymentTermDays),
                }),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((seller) => {
            if (seller !== undefined) {
              props.onCreated(seller.id);
            }
          });
      }}
    >
      <CompanyPicker
        id="new-seller-companyId"
        label={t("invoicing.field.company")}
        value={values.companyId ?? ""}
        disabled={change.pending}
        onChange={(id) => {
          setValues((previous) => ({ ...previous, companyId: id }));
        }}
      />
      {change.fields.companyId === undefined ? null : (
        <p role="alert" className="text-xs text-destructive">
          {change.fields.companyId}
        </p>
      )}
      <Fields
        prefix="new-seller"
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending}
        onChange={(name, value) => {
          setValues((previous) => ({ ...previous, [name]: value }));
        }}
      />
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <FormActions>
        <Button variant="outline" onClick={props.onCancel}>
          {t("invoicing.cancel")}
        </Button>
        <Button type="submit" disabled={change.pending}>
          {t("invoicing.create")}
        </Button>
      </FormActions>
    </form>
  );
}

function SellerDetail(props: {
  readonly id: string;
  readonly companyName: (id: string) => string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [tab, setTab] = useState("defaults");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/sellers/{sellerId}", { path: { sellerId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const seller = result.value;
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">{props.companyName(seller.companyId)}</CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("invoicing.close")}
        </Button>
      </CardHeader>
      <CardContent>
        <Tabs
          label={t("invoicing.seller.sections")}
          value={tab}
          onValueChange={setTab}
          tabs={[
            { id: "defaults", label: t("invoicing.tab.defaults") },
            { id: "accounts", label: t("invoicing.tab.accounts") },
            { id: "series", label: t("invoicing.tab.series") },
            { id: "actions", label: t("invoicing.tab.actions") },
          ]}
        >
          {tab === "defaults" ? <Defaults seller={seller} onSaved={done} onReload={reload} /> : null}
          {tab === "accounts" ? <Accounts seller={seller} onChanged={done} /> : null}
          {tab === "series" ? <Series seller={seller} onChanged={done} /> : null}
          {tab === "actions" ? <SellerActions seller={seller} onChanged={done} /> : null}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function Defaults(props: {
  readonly seller: SellerResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useSellerSpecs();
  const change = useChange();
  const allowed = usePermission(manage);
  const original = {
    ...valuesOf(props.seller, names),
    defaultPaymentTermDays: String(props.seller.defaultPaymentTermDays),
  };
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const changed = patchBody(values, original, names);
  useUnsavedChanges(Object.keys(changed).length > 0);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed) {
          return;
        }
        const body =
          changed.defaultPaymentTermDays === undefined
            ? changed
            : {
                ...changed,
                defaultPaymentTermDays: integerOrNull(changed.defaultPaymentTermDays ?? undefined),
              };
        void change
          .run(() =>
            client.patch("/api/v1/sellers/{sellerId}", {
              path: { sellerId: props.seller.id },
              body: asSellerPatch(body),
              headers: { "If-Match": ifMatch(props.seller) },
            }),
          )
          .then((saved) => {
            if (saved !== undefined) {
              setEdits({});
              props.onSaved();
            }
          });
      }}
    >
      <Fields
        prefix="seller"
        columns={2}
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending || !allowed}
        onChange={(name, value) => {
          setEdits((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <StaleNotice
        stale={change.stale}
        onReload={() => {
          change.clear();
          props.onReload();
        }}
        title={t("invoicing.stale.title")}
        detail={t("invoicing.stale.detail")}
        reloadLabel={t("invoicing.stale.reload")}
      />
      {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
      <Allowed permission={manage}>
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || Object.keys(changed).length === 0}>
            {t("invoicing.save")}
          </Button>
        </div>
      </Allowed>
    </form>
  );
}

function Accounts(props: { readonly seller: SellerResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const { seller } = props;
  const specs: readonly FieldSpec[] = [
    { name: "name", label: t("invoicing.field.bankName"), required: true },
    { name: "iban", label: t("invoicing.field.iban") },
    { name: "swift", label: t("invoicing.field.swift") },
    { name: "accountNumber", label: t("invoicing.field.accountNumber") },
  ];
  return (
    <div className="flex flex-col gap-6">
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("invoicing.field.bankName")}</TableHead>
            <TableHead>{t("invoicing.field.iban")}</TableHead>
            <TableHead>{t("invoicing.field.default")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {seller.bankAccounts.map((account) => (
            <TableRow key={account.id}>
              <TableCell>{account.name}</TableCell>
              <TableCell>{account.iban ?? account.accountNumber ?? ""}</TableCell>
              <TableCell>
                {account.isDefault ? <Badge>{t("invoicing.field.default")}</Badge> : null}
              </TableCell>
              <TableCell>
                <Allowed permission={manage}>
                  {account.isDefault ? null : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={change.pending}
                      onClick={() => {
                        void change
                          .run(() =>
                            client.post("/api/v1/sellers/{sellerId}/bank-accounts/{accountId}/make-default", {
                              path: { sellerId: seller.id, accountId: account.id },
                              headers: { "If-Match": ifMatch(seller) },
                            }),
                          )
                          .then((done) => {
                            if (done !== undefined) {
                              props.onChanged();
                            }
                          });
                      }}
                    >
                      {t("invoicing.accounts.makeDefault")}
                    </Button>
                  )}
                </Allowed>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Allowed permission={manage}>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(
                (idempotencyKey) =>
                  client.post("/api/v1/sellers/{sellerId}/bank-accounts", {
                    path: { sellerId: seller.id },
                    body: asBankAccountBody({
                      ...createBody(values, ["name", "iban", "swift", "accountNumber"]),
                      isDefault: seller.bankAccounts.length === 0,
                    }),
                    headers: { "If-Match": ifMatch(seller), "Idempotency-Key": idempotencyKey },
                  }),
                { create: true },
              )
              .then((saved) => {
                if (saved !== undefined) {
                  setValues({});
                  props.onChanged();
                }
              });
          }}
        >
          <h3 className="text-sm font-medium">{t("invoicing.accounts.add")}</h3>
          <Fields
            prefix="account"
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending}
            onChange={(name, value) => {
              setValues((previous) => ({ ...previous, [name]: value }));
            }}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={change.pending}>
              {t("invoicing.accounts.add")}
            </Button>
          </div>
        </form>
      </Allowed>
    </div>
  );
}

function Series(props: { readonly seller: SellerResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({ format: "{yyyy}{counter:0000}", firstCounter: "1" });
  const { seller } = props;
  const year = new Date().getFullYear();
  const first = Number((values.firstCounter ?? "").trim());
  const specs: readonly FieldSpec[] = [
    { name: "format", label: t("invoicing.field.format"), help: t("invoicing.help.format") },
    {
      name: "firstCounter",
      label: t("invoicing.field.firstCounter"),
      help: t("invoicing.help.firstCounter"),
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("invoicing.field.format")}</TableHead>
            <TableHead>{t("invoicing.field.firstCounter")}</TableHead>
            <TableHead>{t("invoicing.field.example")}</TableHead>
            <TableHead>{t("invoicing.field.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {seller.series.map((series) => (
            <TableRow key={series.id}>
              <TableCell>{series.format}</TableCell>
              <TableCell>{series.firstCounter}</TableCell>
              <TableCell>{numberExample(series.format, series.firstCounter, year)}</TableCell>
              <TableCell>
                <Badge variant={series.status === "active" ? "default" : "secondary"}>
                  {t(`invoicing.status.${series.status}`)}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Allowed permission={manage}>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(
                (idempotencyKey) =>
                  client.post("/api/v1/sellers/{sellerId}/series", {
                    path: { sellerId: seller.id },
                    body: asSeriesBody({
                      format: (values.format ?? "").trim() || null,
                      firstCounter: integerOrNull(values.firstCounter),
                    }),
                    headers: { "If-Match": ifMatch(seller), "Idempotency-Key": idempotencyKey },
                  }),
                { create: true },
              )
              .then((saved) => {
                if (saved !== undefined) {
                  props.onChanged();
                }
              });
          }}
        >
          <h3 className="text-sm font-medium">{t("invoicing.series.add")}</h3>
          <Fields
            prefix="series"
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending}
            onChange={(name, value) => {
              setValues((previous) => ({ ...previous, [name]: value }));
            }}
          />
          <p className="text-sm text-muted-foreground" data-testid="series-example">
            {t("invoicing.series.example", {
              example: numberExample(
                values.format ?? "",
                Number.isFinite(first) && first > 0 ? first : 1,
                year,
              ),
            })}
          </p>
          <div className="flex justify-end">
            <Button type="submit" disabled={change.pending}>
              {t("invoicing.series.add")}
            </Button>
          </div>
        </form>
      </Allowed>
    </div>
  );
}

function SellerActions(props: {
  readonly seller: SellerResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const { seller } = props;
  return (
    <div className="flex flex-col gap-3">
      {asking}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <Allowed permission={manage}>
        <div>
          <Button
            variant="outline"
            disabled={change.pending}
            onClick={() => {
              const run = (): void => {
                void change
                  .run(() =>
                    client.post(
                      seller.status === "active"
                        ? "/api/v1/sellers/{sellerId}/deactivate"
                        : "/api/v1/sellers/{sellerId}/reactivate",
                      { path: { sellerId: seller.id }, headers: { "If-Match": ifMatch(seller) } },
                    ),
                  )
                  .then((done) => {
                    if (done !== undefined) {
                      props.onChanged();
                    }
                  });
              };
              if (seller.status === "active") {
                ask(
                  {
                    title: t("invoicing.deactivate.title"),
                    detail: t("invoicing.deactivate.detail"),
                    confirmLabel: t("invoicing.deactivate"),
                    cancelLabel: t("invoicing.cancel"),
                  },
                  run,
                );
              } else {
                run();
              }
            }}
          >
            {t(seller.status === "active" ? "invoicing.deactivate" : "invoicing.reactivate")}
          </Button>
        </div>
      </Allowed>
    </div>
  );
}
