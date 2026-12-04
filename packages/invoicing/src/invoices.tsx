import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useDate,
  useSearchState,
  useSelectedRecord,
  useT,
  useCreateRequest,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import { Fields, FormActions } from "@eolent/shell/forms";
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
  EmptyState,
  Input,
  Label,
  LoadMore,
  Select,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useMoney } from "./money.ts";
import { InvoiceEditor } from "./invoice-editor.tsx";
import { CompanyPicker, useCompanyNames } from "./picker.tsx";
import { asInvoiceBody } from "./types.ts";

const today = (): string => new Date().toISOString().slice(0, 10);

/** The sales invoices: a filtered list, a new draft, and the editor of the selected invoice (a draft with lines and totals from the backend, confirm, duplicate, print link). */
export function InvoicesPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const money = useMoney();
  const date = useDate();
  // The filters are in the address (`?status=draft&from=2026-01-01`), so a filtered list can be linked and reloaded.
  const [{ q, status, seller, from, to }, setFilters] = useSearchState({
    q: "",
    status: "",
    seller: "",
    from: "",
    to: "",
  });
  const setQ = (value: string): void => {
    setFilters({ q: value });
  };
  const setStatus = (value: string): void => {
    setFilters({ status: value });
  };
  const setSeller = (value: string): void => {
    setFilters({ seller: value });
  };
  const setFrom = (value: string): void => {
    setFilters({ from: value });
  };
  const setTo = (value: string): void => {
    setFilters({ to: value });
  };
  // The open invoice is in the address (`/invoices/<id>`): it can be linked, reloaded and left with Back.
  const [selected, setSelected] = useSelectedRecord("/invoices");
  const [creating, setCreating] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const sellers = useResource((signal) => client.get("/api/v1/sellers", { signal }), [client]);
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/invoices", {
        query: {
          limit: 25,
          ...(cursor === undefined ? {} : { cursor }),
          ...(q.trim() === "" ? {} : { q: q.trim() }),
        },
        filter: {
          ...(status === "" ? {} : { status }),
          ...(seller === "" ? {} : { sellerId: seller }),
          ...(from === "" ? {} : { issuedFrom: from }),
          ...(to === "" ? {} : { issuedTo: to }),
        },
        signal,
      }),
    [client, q, status, seller, from, to],
  );
  const customerName = useCompanyNames(list.items.map((invoice) => invoice.customerCompanyId));
  const sellerName = useCompanyNames(
    sellers.result.state === "done" ? sellers.result.value.items.map((item) => item.companyId) : [],
  );
  const sellerLabel = (id: string): string => {
    const found =
      sellers.result.state === "done" ? sellers.result.value.items.find((item) => item.id === id) : undefined;
    return found === undefined ? id : sellerName(found.companyId);
  };
  // The seller of an invoice is shown only when the tenant has more than one; with one it says nothing.
  const manySellers = sellers.result.state === "done" && sellers.result.value.items.length > 1;
  const filtered = q.trim() !== "" || status !== "" || seller !== "" || from !== "" || to !== "";
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("invoicing.invoices.title")}</CardTitle>
          <Allowed permission="Invoicing.Invoices.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("invoicing.invoices.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              aria-label={t("invoicing.invoices.search")}
              placeholder={t("invoicing.invoices.search")}
              className="max-w-48"
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
              }}
            />
            <Select
              aria-label={t("invoicing.field.status")}
              className="max-w-40"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
              }}
            >
              <option value="">{t("invoicing.invoices.anyStatus")}</option>
              <option value="draft">{t("invoicing.status.draft")}</option>
              <option value="confirmed">{t("invoicing.status.confirmed")}</option>
            </Select>
            <Select
              aria-label={t("invoicing.invoices.seller")}
              className="max-w-56"
              value={seller}
              onChange={(event) => {
                setSeller(event.target.value);
              }}
            >
              <option value="">{t("invoicing.invoices.anySeller")}</option>
              {sellers.result.state === "done"
                ? sellers.result.value.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {sellerLabel(item.id)}
                    </option>
                  ))
                : null}
            </Select>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoices-from">{t("invoicing.invoices.issuedFrom")}</Label>
              <Input
                id="invoices-from"
                type="date"
                className="max-w-40"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoices-to">{t("invoicing.invoices.issuedTo")}</Label>
              <Input
                id="invoices-to"
                type="date"
                className="max-w-40"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                }}
              />
            </div>
            {filtered ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFilters({ q: "", status: "", seller: "", from: "", to: "" });
                }}
              >
                {t("invoicing.filter.clear")}
              </Button>
            ) : null}
          </div>
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("invoicing.field.number")}</TableHead>
                <TableHead>{t("invoicing.field.customer")}</TableHead>
                {manySellers ? <TableHead>{t("invoicing.invoices.seller")}</TableHead> : null}
                <TableHead>{t("invoicing.field.issueDate")}</TableHead>
                <TableHead>{t("invoicing.field.dueDate")}</TableHead>
                <TableHead>{t("invoicing.field.status")}</TableHead>
                <TableHead>{t("invoicing.field.grandTotal")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>
                    <RecordLink
                      base="/invoices"
                      id={invoice.id}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                      onSelect={() => {
                        setSelected(invoice.id);
                      }}
                    >
                      {invoice.documentNumber ?? (
                        <span className="italic text-muted-foreground">
                          {t("invoicing.invoices.draftNumber")}
                        </span>
                      )}
                    </RecordLink>
                  </TableCell>
                  <TableCell>{customerName(invoice.customerCompanyId)}</TableCell>
                  {manySellers ? <TableCell>{sellerLabel(invoice.sellerId)}</TableCell> : null}
                  <TableCell>{date(invoice.issueDate)}</TableCell>
                  <TableCell>{date(invoice.dueDate)}</TableCell>
                  <TableCell>
                    <Badge variant={invoice.status === "confirmed" ? "default" : "secondary"}>
                      {t(`invoicing.status.${invoice.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{money(invoice.grandTotal, invoice.currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState
              action={
                filtered ? undefined : (
                  <Allowed permission="Invoicing.Invoices.Create">
                    <Button
                      onClick={() => {
                        setCreating(true);
                      }}
                    >
                      {t("invoicing.invoices.new")}
                    </Button>
                  </Allowed>
                )
              }
            >
              {t(filtered ? "invoicing.empty" : "invoicing.invoices.none")}
            </EmptyState>
          ) : null}
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loading}
            onMore={list.more}
            label={t("invoicing.more")}
            loadingLabel={t("shell.loading")}
          />
        </CardContent>
      </Card>
      {selected === undefined ? null : (
        <InvoiceEditor
          key={selected}
          id={selected}
          onChanged={list.reload}
          onOpen={setSelected}
          onClose={() => {
            setSelected(undefined);
            list.reload();
          }}
        />
      )}
      <Dialog
        open={creating}
        title={t("invoicing.invoices.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewInvoice
          sellers={
            sellers.result.state === "done"
              ? sellers.result.value.items
                  .filter((item) => item.status === "active")
                  .map((item) => ({ value: item.id, label: sellerLabel(item.id) }))
              : []
          }
          onCreated={(id) => {
            setCreating(false);
            setSelected(id);
            list.reload();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      </Dialog>
    </div>
  );
}

function NewInvoice(props: {
  readonly sellers: readonly { readonly value: string; readonly label: string }[];
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>(() => ({ issueDate: today() }));
  // With exactly one seller there is nothing to choose: it is selected.
  const onlySeller = props.sellers.length === 1 ? props.sellers[0]?.value : undefined;
  useEffect(() => {
    if (onlySeller !== undefined) {
      setValues((previous) =>
        previous.sellerId === undefined || previous.sellerId === ""
          ? { ...previous, sellerId: onlySeller }
          : previous,
      );
    }
  }, [onlySeller]);
  const specs: readonly FieldSpec[] = [
    {
      name: "sellerId",
      label: t("invoicing.invoices.seller"),
      required: true,
      type: "select",
      options: [{ value: "", label: "" }, ...props.sellers],
    },
    { name: "issueDate", label: t("invoicing.field.issueDate"), type: "date" },
  ];
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run(
            (key) =>
              client.post("/api/v1/invoices", {
                // The seller fills the other header fields (currency, payment term, language) when they are left out.
                body: asInvoiceBody({
                  sellerId: (values.sellerId ?? "") || null,
                  customerCompanyId: (values.customerCompanyId ?? "") || null,
                  issueDate: (values.issueDate ?? "") || null,
                  isReverseCharge: false,
                }),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((invoice) => {
            if (invoice !== undefined) {
              props.onCreated(invoice.id);
            }
          });
      }}
    >
      <Fields
        prefix="new-invoice"
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending}
        onChange={(name, value) => {
          setValues((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <CompanyPicker
        id="new-invoice-customer"
        label={t("invoicing.field.customer")}
        value={values.customerCompanyId ?? ""}
        disabled={change.pending}
        onChange={(id) => {
          setValues((previous) => ({ ...previous, customerCompanyId: id }));
        }}
      />
      {change.fields.customerCompanyId === undefined ? null : (
        <p role="alert" className="text-xs text-destructive">
          {change.fields.customerCompanyId}
        </p>
      )}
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
