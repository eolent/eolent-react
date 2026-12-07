import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import { ProblemAlert, useDate, useIsoSuggestions, useT, useUnsavedChanges } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, StaleNotice, integerOrNull, numberOrNull, patchBody } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Aside,
  Badge,
  Button,
  Choice,
  Columns,
  ConfirmDialog,
  Detail,
  DetailList,
  FieldAction,
  Heading,
  Input,
  Link,
  Panel,
  RowActions,
  Section,
  Select,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useMoney, useNumber } from "./money.ts";
import { useCompanyNames } from "./picker.tsx";
import { asLineBody, asLinePatch } from "./types.ts";
import type { InvoiceResponse } from "./types.ts";

const headerNames = [
  "currency",
  "issueDate",
  "taxPointDate",
  "dueDate",
  "paymentTermDays",
  "printLanguage",
  "bankAccountId",
  "note",
  "conversionRate",
] as const;

/** The editor of one invoice: a draft is changed (header and lines) with the totals the backend computes after every change, confirmed (it takes its number) and printed through a print link; a confirmed invoice is read only. */
export function InvoiceEditor(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onOpen: (id: string) => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/invoices/{invoiceId}", { path: { invoiceId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  return (
    <Loaded
      invoice={result.value}
      onReload={reload}
      onChanged={() => {
        reload();
        props.onChanged();
      }}
      onOpen={props.onOpen}
      onClose={props.onClose}
    />
  );
}

function Loaded(props: {
  readonly invoice: InvoiceResponse;
  readonly onReload: () => void;
  readonly onChanged: () => void;
  readonly onOpen: (id: string) => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const money = useMoney();
  const { invoice } = props;
  const draft = invoice.status === "draft";
  const customer = useCompanyNames([invoice.customerCompanyId])(invoice.customerCompanyId);
  return (
    <Section
      title={
        <>
          {invoice.documentNumber ?? t("invoicing.invoices.draftNumber")}{" "}
          <Badge variant={draft ? "secondary" : "default"}>{t(`invoicing.status.${invoice.status}`)}</Badge>
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("invoicing.close")}
        </Button>
      }
      footer={
        // The actions on the whole invoice stay at the bottom of the window while the lines above them scroll.
        <Actions
          invoice={invoice}
          customer={customer}
          onChanged={props.onChanged}
          onOpen={props.onOpen}
          onClose={props.onClose}
        />
      }
    >
      <Columns aside="lg" gap="xl">
        <Stack gap="xl">
          <Text size="base" tone="muted">
            {customer}
          </Text>
          {draft ? (
            <Header invoice={invoice} onSaved={props.onChanged} onReload={props.onReload} />
          ) : (
            <ReadOnlyHeader invoice={invoice} />
          )}
          <Lines invoice={invoice} draft={draft} onChanged={props.onChanged} onReload={props.onReload} />
        </Stack>
        {/* The summary stays in view beside the lines on a wide window, and follows them on a narrow one. */}
        <Aside sticky="lg">
          <Totals invoice={invoice} draft={draft} money={money} />
        </Aside>
      </Columns>
    </Section>
  );
}

function ReadOnlyHeader(props: { readonly invoice: InvoiceResponse }): ReactNode {
  const t = useT();
  const date = useDate();
  const { invoice } = props;
  // An optional field that has no value is left out rather than shown as a label over nothing.
  const rows = (
    [
      ["invoicing.field.issueDate", date(invoice.issueDate)],
      ["invoicing.field.taxPointDate", date(invoice.taxPointDate)],
      ["invoicing.field.dueDate", date(invoice.dueDate)],
      ["invoicing.field.currency", invoice.currency],
      ["invoicing.field.printLanguage", invoice.printLanguage ?? ""],
      ["invoicing.field.note", invoice.note ?? ""],
    ] as const
  ).filter(
    ([label, value]) =>
      value !== "" || !["invoicing.field.printLanguage", "invoicing.field.note"].includes(label),
  );
  return (
    <DetailList
      columns={{ base: 2, md: 3 }}
      gap="xl"
      rowGap="xs"
      size="base"
      note={
        invoice.isReverseCharge ? (
          <Badge variant="secondary">{t("invoicing.field.reverseCharge")}</Badge>
        ) : null
      }
    >
      {rows.map(([label, value]) => (
        <Detail key={label} look="plain" label={t(label)}>
          {value}
        </Detail>
      ))}
    </DetailList>
  );
}

function Header(props: {
  readonly invoice: InvoiceResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const allowed = usePermission("Invoicing.Invoices.Update");
  const { invoice } = props;
  const seller = useResource(
    (signal) => client.get("/api/v1/sellers/{sellerId}", { path: { sellerId: invoice.sellerId }, signal }),
    [client, invoice.sellerId],
  );
  const accounts = seller.result.state === "done" ? seller.result.value.bankAccounts : [];
  const original: Values = {
    currency: invoice.currency,
    issueDate: invoice.issueDate,
    taxPointDate: invoice.taxPointDate,
    dueDate: invoice.dueDate,
    paymentTermDays: String(invoice.paymentTermDays),
    printLanguage: invoice.printLanguage ?? "",
    bankAccountId: invoice.bankAccountId ?? "",
    note: invoice.note ?? "",
    conversionRate: String(invoice.conversionRate),
  };
  const iso = useIsoSuggestions();
  const [edits, setEdits] = useState<Values>({});
  const [reverse, setReverse] = useState<boolean | undefined>(undefined);
  const values: Values = { ...original, ...edits };
  const changed = patchBody(values, original, headerNames);
  const reverseCharge = reverse ?? invoice.isReverseCharge;
  const specs: readonly FieldSpec[] = [
    {
      name: "currency",
      label: t("invoicing.field.currency"),
      help: t("invoicing.help.currency"),
      suggestions: iso.currencies,
    },
    { name: "issueDate", label: t("invoicing.field.issueDate"), type: "date" },
    { name: "taxPointDate", label: t("invoicing.field.taxPointDate"), type: "date" },
    { name: "dueDate", label: t("invoicing.field.dueDate"), type: "date" },
    { name: "paymentTermDays", label: t("invoicing.field.paymentTerm"), type: "integer" },
    {
      name: "printLanguage",
      label: t("invoicing.field.printLanguage"),
      help: t("invoicing.help.language"),
      suggestions: iso.languages,
    },
    {
      name: "bankAccountId",
      label: t("invoicing.field.bankAccount"),
      type: "select",
      options: [
        { value: "", label: "" },
        ...accounts.map((account) => ({ value: account.id, label: account.name })),
      ],
    },
    { name: "conversionRate", label: t("invoicing.field.conversionRate"), type: "decimal" },
    { name: "note", label: t("invoicing.field.note"), type: "textarea" },
  ];
  const hasChanges = Object.keys(changed).length > 0 || reverse !== undefined;
  useUnsavedChanges(hasChanges);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed) {
          return;
        }
        const body: Record<string, unknown> = { ...changed };
        if (changed.paymentTermDays !== undefined) {
          body.paymentTermDays = integerOrNull(changed.paymentTermDays ?? undefined);
        }
        if (changed.conversionRate !== undefined) {
          body.conversionRate = numberOrNull(changed.conversionRate ?? undefined);
        }
        if (reverse !== undefined) {
          body.isReverseCharge = reverse;
        }
        void change
          .run(() =>
            client.patch("/api/v1/invoices/{invoiceId}", {
              path: { invoiceId: invoice.id },
              body,
              headers: { "If-Match": ifMatch(invoice) },
            }),
          )
          .then((saved) => {
            if (saved !== undefined) {
              setEdits({});
              setReverse(undefined);
              props.onSaved();
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="invoice"
          columns={2}
          specs={specs}
          values={values}
          errors={change.fields}
          disabled={change.pending || !allowed}
          onChange={(name, value) => {
            setEdits((previous) => ({ ...previous, [name]: value }));
          }}
        />
        <Text as="div" size="base">
          <Choice
            id="invoice-reverse"
            label={t("invoicing.field.reverseCharge")}
            checked={reverseCharge}
            disabled={change.pending || !allowed}
            onChange={(event) => {
              setReverse(event.target.checked);
            }}
          />
        </Text>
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
        <Allowed permission="Invoicing.Invoices.Update">
          <Stack direction="horizontal" justify="end">
            <Button type="submit" disabled={change.pending || !hasChanges}>
              {t("invoicing.save")}
            </Button>
          </Stack>
        </Allowed>
      </Stack>
    </form>
  );
}

function Lines(props: {
  readonly invoice: InvoiceResponse;
  readonly draft: boolean;
  readonly onChanged: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const money = useMoney();
  const number = useNumber();
  const change = useChange();
  const allowed = usePermission("Invoicing.Invoices.Update");
  const { invoice } = props;
  const rates = useResource((signal) => client.get("/api/v1/tax-rates", { signal }), [client]);
  const products = useResource((signal) => client.get("/api/v1/products", { signal }), [client]);
  const [values, setValues] = useState<Values>({ quantity: "1" });
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  // The line being edited may be gone after a reload (removed elsewhere): then nothing is edited, and the Edit buttons work again.
  const editing = invoice.lines.some((line) => line.id === editingId) ? editingId : undefined;
  const [priceNote, setPriceNote] = useState<string | undefined>(undefined);
  // Set when a line was added: the focus goes back to the entry row once its fields are enabled again (a disabled field cannot take it).
  const refocus = useRef(false);
  const busy = change.pending;
  useEffect(() => {
    if (refocus.current && !busy) {
      refocus.current = false;
      document.getElementById("line-productId")?.focus();
    }
  });
  // The product whose price was asked last, and whether the user has typed a price since: a late answer for another product, or over a typed price, is not applied.
  const asked = useRef<string>("");
  const typedPrice = useRef(false);
  const rateOptions = [
    { value: "", label: "" },
    ...(rates.result.state === "done"
      ? rates.result.value.items.map((rate) => ({
          value: rate.id,
          label: `${rate.name} (${String(rate.ratePercent)} %)`,
        }))
      : []),
  ];
  // With exactly one tax rate there is nothing to choose: it is selected, and after a line is added the rate of that line stays for the next one.
  const onlyRate = rateOptions.length === 2 ? rateOptions[1]?.value : undefined;
  useEffect(() => {
    if (onlyRate !== undefined) {
      setValues((previous) =>
        previous.taxRateId === undefined || previous.taxRateId === ""
          ? { ...previous, taxRateId: onlyRate }
          : previous,
      );
    }
  }, [onlyRate]);
  const productOptions = [
    { value: "", label: "" },
    ...(products.result.state === "done"
      ? products.result.value.items.map((product) => ({ value: product.id, label: product.name }))
      : []),
  ];
  const choose = (name: string, value: string): void => {
    setValues((previous) => ({ ...previous, [name]: value }));
    if (name === "unitPrice") {
      typedPrice.current = true;
    }
    if (name === "productId") {
      asked.current = value;
      typedPrice.current = false;
      setPriceNote(undefined);
    }
    if (name === "productId" && value !== "") {
      // The backend says which price applies to the product on this invoice (the list of the customer's group, or none): it is offered, the user can type another.
      void client
        .get("/api/v1/invoices/{invoiceId}/price", {
          path: { invoiceId: invoice.id },
          query: { productId: value },
        })
        .then((answer) => {
          if (asked.current !== value) {
            return;
          }
          const price = answer as { found: boolean; unitPrice: number | null };
          if (price.found && price.unitPrice !== null) {
            if (typedPrice.current) {
              return;
            }
            setValues((previous) => ({ ...previous, unitPrice: String(price.unitPrice) }));
            setPriceNote(t("invoicing.lines.priceFromList"));
          } else {
            setPriceNote(t("invoicing.lines.noPrice"));
          }
        })
        .catch(() => {
          setPriceNote(undefined);
        });
    }
  };
  // A removed line is taken back by adding it again (it goes to the end of the list: the backend numbers the positions): the toast offers it for a few seconds.
  const restore = (line: InvoiceResponse["lines"][number]): void => {
    void change
      .run(
        async () => {
          // The version moved on with the removal (and maybe with other changes since): the current one is read first.
          const current = await client.get("/api/v1/invoices/{invoiceId}", {
            path: { invoiceId: invoice.id },
          });
          await client.post("/api/v1/invoices/{invoiceId}/lines", {
            path: { invoiceId: invoice.id },
            body: asLineBody({
              productId: line.productId,
              narration: line.narration,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              lineTotal: null,
              taxRateId: line.taxRateId,
            }),
            // Its own key: this function lives in the toast, longer than the render that made it, and the key of the form may have been renewed by a line added meanwhile.
            headers: { "If-Match": ifMatch(current), "Idempotency-Key": crypto.randomUUID() },
          });
          return true;
        },
        { success: t("invoicing.lines.restored") },
      )
      .then((done) => {
        if (done !== undefined) {
          props.onChanged();
        }
      });
  };
  const remove = (line: InvoiceResponse["lines"][number]): void => {
    void change
      .run(
        async () => {
          await client.delete("/api/v1/invoices/{invoiceId}/lines/{lineId}", {
            path: { invoiceId: invoice.id, lineId: line.id },
            headers: { "If-Match": ifMatch(invoice) },
          });
          return true;
        },
        {
          success: t("invoicing.lines.removed"),
          undo: {
            label: t("invoicing.lines.undo"),
            run: () => {
              restore(line);
            },
          },
        },
      )
      .then((done) => {
        if (done !== undefined) {
          props.onChanged();
        }
      });
  };
  const specs: readonly FieldSpec[] = [
    {
      name: "productId",
      label: t("invoicing.field.product"),
      type: "select",
      options: productOptions,
      // With no product in the catalogue the empty list would look broken: it says where products are made, and that a line can be typed without one.
      help:
        products.result.state === "done" && products.result.value.items.length === 0
          ? t("invoicing.lines.noProducts")
          : undefined,
    },
    { name: "narration", label: t("invoicing.field.narration") },
    { name: "quantity", label: t("invoicing.field.quantity"), type: "decimal" },
    { name: "unitPrice", label: t("invoicing.field.unitPrice"), help: priceNote, type: "decimal" },
    { name: "taxRateId", label: t("invoicing.field.taxRate"), type: "select", options: rateOptions },
  ];
  return (
    <Stack>
      <Heading level={3}>{t("invoicing.lines.title")}</Heading>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("invoicing.field.narration")}</TableHead>
            <TableHead>{t("invoicing.field.quantity")}</TableHead>
            <TableHead>{t("invoicing.field.unitPrice")}</TableHead>
            <TableHead>{t("invoicing.field.taxRate")}</TableHead>
            <TableHead>{t("invoicing.field.lineTotal")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoice.lines.map((line) =>
            line.id === editing ? (
              <EditLineRow
                key={line.id}
                invoice={invoice}
                lineId={line.id}
                rateOptions={rateOptions}
                onSaved={() => {
                  setEditingId(undefined);
                  props.onChanged();
                }}
                onCancel={() => {
                  setEditingId(undefined);
                }}
                onReload={props.onReload}
              />
            ) : (
              <TableRow key={line.id}>
                <TableCell>{line.narration}</TableCell>
                <TableCell>{number(line.quantity)}</TableCell>
                <TableCell>{money(line.unitPrice, invoice.currency)}</TableCell>
                <TableCell>{number(line.taxRatePercent)} %</TableCell>
                <TableCell>{money(line.lineTotal, invoice.currency)}</TableCell>
                <TableCell>
                  <RowActions>
                    {props.draft && allowed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={change.pending || editing !== undefined}
                        onClick={() => {
                          setEditingId(line.id);
                        }}
                      >
                        {t("invoicing.lines.edit")}
                      </Button>
                    ) : null}
                    {props.draft && allowed ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={change.pending}
                        onClick={() => {
                          remove(line);
                        }}
                      >
                        {t("invoicing.lines.remove")}
                      </Button>
                    ) : null}
                  </RowActions>
                </TableCell>
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
      {props.draft ? (
        <Allowed permission="Invoicing.Invoices.Update">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void change
                .run(
                  (key) =>
                    client.post("/api/v1/invoices/{invoiceId}/lines", {
                      path: { invoiceId: invoice.id },
                      body: asLineBody({
                        productId: (values.productId ?? "") || null,
                        narration: (values.narration ?? "").trim() || null,
                        quantity: numberOrNull(values.quantity),
                        unitPrice: numberOrNull(values.unitPrice),
                        lineTotal: null,
                        taxRateId: (values.taxRateId ?? "") || null,
                      }),
                      headers: { "If-Match": ifMatch(invoice), "Idempotency-Key": key },
                    }),
                  { create: true },
                )
                .then((saved) => {
                  if (saved !== undefined) {
                    setValues({ quantity: "1", taxRateId: values.taxRateId ?? "" });
                    setPriceNote(undefined);
                    props.onChanged();
                    // The next line is typed from where this one began: the entry row works like the last row of a grid (Tab across, Enter adds, focus back at the start).
                    refocus.current = true;
                  }
                });
            }}
          >
            <Stack>
              <Heading level={4}>{t("invoicing.lines.add")}</Heading>
              {/* The fields of a new line in columns (two from md, three from lg; rounding row C1), the button on the line of their controls; the labels stay, so the fields keep their names and their error messages. */}
              <Columns columns={{ md: 2, lg: 3 }} gap="md" align="start">
                <Fields
                  prefix="line"
                  specs={specs}
                  values={values}
                  errors={change.fields}
                  disabled={change.pending || !allowed}
                  onChange={choose}
                />
                <FieldAction inRowFrom="lg">
                  <Button type="submit" disabled={change.pending}>
                    {t("invoicing.lines.add")}
                  </Button>
                </FieldAction>
              </Columns>
            </Stack>
          </form>
        </Allowed>
      ) : null}
    </Stack>
  );
}

const lineNames = ["narration", "quantity", "unitPrice", "taxRateId"] as const;

/**
 * The row of a line that is being changed in place: its cells are fields (a merge patch of only what changed is sent, with the invoice's version in `If-Match`), Enter saves and Escape cancels. A refused
 * change because the invoice changed meanwhile keeps what was typed (the row is keyed by the line, not the version) and offers loading the current version; the totals are read again by the invoice
 * after the save.
 */
function EditLineRow(props: {
  readonly invoice: InvoiceResponse;
  readonly lineId: string;
  readonly rateOptions: readonly { readonly value: string; readonly label: string }[];
  readonly onSaved: () => void;
  readonly onCancel: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const money = useMoney();
  const change = useChange();
  const allowed = usePermission("Invoicing.Invoices.Update");
  const formId = useId();
  const first = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  const { invoice } = props;
  // After a refusal that names a field, focus goes to the first of them, as in the shared `Fields`: the message is not left to be found by hand.
  const firstInvalid = lineNames.find((name) => change.fields[name] !== undefined);
  useEffect(() => {
    if (firstInvalid !== undefined) {
      document.getElementById(`${formId}-${firstInvalid}`)?.focus();
    }
  }, [firstInvalid, formId]);
  const line = invoice.lines.find((item) => item.id === props.lineId);
  const original: Values = {
    narration: line?.narration ?? "",
    quantity: String(line?.quantity ?? ""),
    unitPrice: String(line?.unitPrice ?? ""),
    taxRateId: line?.taxRateId ?? "",
  };
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const changed = patchBody(values, original, lineNames);
  const set = (name: string) => (event: { readonly target: { readonly value: string } }) => {
    setEdits((previous) => ({ ...previous, [name]: event.target.value }));
  };
  const disabled = change.pending || !allowed;
  const cell = (name: (typeof lineNames)[number], label: string, numeric: boolean): ReactNode => {
    const error = change.fields[name];
    const id = `${formId}-${name}`;
    const common = {
      id,
      form: formId,
      "aria-label": label,
      "aria-invalid": error === undefined ? undefined : true,
      "aria-describedby": error === undefined ? undefined : `${id}-error`,
      disabled,
      value: values[name] ?? "",
      onChange: set(name),
    } as const;
    return (
      <TableCell valign="top">
        <Stack gap="xs">
          {name === "taxRateId" ? (
            <Select {...common}>
              {props.rateOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              {...common}
              ref={name === "narration" ? first : undefined}
              {...(numeric ? { inputMode: "decimal" as const, numeric: true } : {})}
            />
          )}
          {error === undefined ? null : (
            <Text id={`${id}-error`} size="sm" tone="destructive">
              {error}
            </Text>
          )}
        </Stack>
      </TableCell>
    );
  };
  return (
    <>
      <TableRow
        aria-label={t("invoicing.lines.edit")}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !change.pending) {
            event.preventDefault();
            event.stopPropagation();
            props.onCancel();
          } else if (
            event.key === "Enter" &&
            (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
          ) {
            // The fields are outside the form element (in the cells, tied to it by id): Enter saves the row explicitly rather than relying on the browser's implicit submission.
            event.preventDefault();
            form.current?.requestSubmit();
          }
        }}
      >
        {cell("narration", t("invoicing.field.narration"), false)}
        {cell("quantity", t("invoicing.field.quantity"), true)}
        {cell("unitPrice", t("invoicing.field.unitPrice"), true)}
        {cell("taxRateId", t("invoicing.field.taxRate"), false)}
        <TableCell numeric valign="top">
          {line === undefined ? null : money(line.lineTotal, invoice.currency)}
        </TableCell>
        <TableCell nowrap valign="top">
          <form
            ref={form}
            id={formId}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              // Enter saves too, so the guard of the disabled Save button is here as well: nothing changed, nothing is sent.
              if (!allowed || line === undefined || Object.keys(changed).length === 0) {
                return;
              }
              const body: Record<string, unknown> = { ...changed };
              if (changed.quantity !== undefined) {
                body.quantity = numberOrNull(changed.quantity ?? undefined);
              }
              if (changed.unitPrice !== undefined) {
                body.unitPrice = numberOrNull(changed.unitPrice ?? undefined);
              }
              void change
                .run(() =>
                  client.patch("/api/v1/invoices/{invoiceId}/lines/{lineId}", {
                    path: { invoiceId: invoice.id, lineId: line.id },
                    body: asLinePatch(body),
                    headers: { "If-Match": ifMatch(invoice) },
                  }),
                )
                .then((saved) => {
                  if (saved !== undefined) {
                    props.onSaved();
                  }
                });
            }}
          >
            <RowActions>
              <Button type="submit" size="sm" disabled={disabled || Object.keys(changed).length === 0}>
                {t("invoicing.save")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={change.pending}
                onClick={props.onCancel}
              >
                {t("invoicing.cancel")}
              </Button>
            </RowActions>
          </form>
        </TableCell>
      </TableRow>
      {change.stale || change.problem !== undefined ? (
        <TableRow>
          <TableCell colSpan={6}>
            <Stack gap="sm">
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
              {change.problem === undefined || change.stale ? null : (
                <ProblemAlert problem={change.problem} />
              )}
            </Stack>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** The totals: for a draft those the backend computes now from the lines (the preview, read again after every change), for a confirmed invoice the stored ones. Nothing is added up here. */
function Totals(props: {
  readonly invoice: InvoiceResponse;
  readonly draft: boolean;
  readonly money: ReturnType<typeof useMoney>;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const date = useDate();
  const { invoice, money } = props;
  const preview = useResource(
    async (signal) =>
      props.draft
        ? client.get("/api/v1/invoices/{invoiceId}/preview", { path: { invoiceId: invoice.id }, signal })
        : undefined,
    [client, invoice.id, invoice.version, props.draft],
  );
  const totals = props.draft
    ? preview.result.state === "done"
      ? preview.result.value
      : undefined
    : { totalLines: invoice.totalLines, grandTotal: invoice.grandTotal, vatRows: invoice.vatRows };
  if (props.draft && preview.result.state === "failed") {
    return <ProblemAlert problem={preview.result.problem} onRetry={preview.reload} />;
  }
  if (totals === undefined) {
    return <Spinner label={t("shell.loading")} />;
  }
  return (
    <Panel data-testid="totals" aria-label={t("invoicing.totals.title")}>
      <Heading level={3}>{t("invoicing.totals.title")}</Heading>
      <DetailList gap="xs" size="base">
        <Detail look="row" label={t("invoicing.field.totalLines")}>
          {money(totals.totalLines, invoice.currency)}
        </Detail>
        {totals.vatRows.map((row) => (
          <Detail
            key={row.ratePercent}
            look="row"
            label={t("invoicing.totals.vatRow", {
              rate: row.ratePercent,
              base: money(row.base, invoice.currency),
            })}
          >
            {money(row.vat, invoice.currency)}
          </Detail>
        ))}
        <Detail look="total" label={t("invoicing.field.grandTotal")}>
          {money(totals.grandTotal, invoice.currency)}
        </Detail>
        {invoice.dueDate === "" ? null : (
          <Detail look="row" label={t("invoicing.field.dueDate")}>
            {date(invoice.dueDate)}
          </Detail>
        )}
      </DetailList>
    </Panel>
  );
}

function Actions(props: {
  readonly invoice: InvoiceResponse;
  readonly customer: string;
  readonly onChanged: () => void;
  readonly onOpen: (id: string) => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const { invoice } = props;
  const draft = invoice.status === "draft";
  const [printed, setPrinted] = useState<string | undefined>(undefined);
  const [blocked, setBlocked] = useState<string | undefined>(undefined);
  // Confirming takes a legal number and deleting removes the draft for good: both ask first, and the question says what will happen.
  const [asking, setAsking] = useState<"confirm" | "delete" | undefined>(undefined);
  const confirmInvoice = (): void => {
    void change
      .run(
        (key) =>
          client.post("/api/v1/invoices/{invoiceId}/confirm", {
            path: { invoiceId: invoice.id },
            headers: { "If-Match": ifMatch(invoice), "Idempotency-Key": key },
          }),
        { create: true, success: t("invoicing.toast.confirmed") },
      )
      .then((done) => {
        setAsking(undefined);
        if (done !== undefined) {
          props.onChanged();
        }
      });
  };
  const deleteDraft = (): void => {
    void change
      .run(
        async () => {
          await client.delete("/api/v1/invoices/{invoiceId}", {
            path: { invoiceId: invoice.id },
            headers: { "If-Match": ifMatch(invoice) },
          });
          return true;
        },
        { success: t("invoicing.toast.deleted") },
      )
      .then((done) => {
        setAsking(undefined);
        if (done !== undefined) {
          props.onClose();
        }
      });
  };
  return (
    <>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {printed === undefined ? null : (
        <Alert>
          <AlertTitle>{t("invoicing.print.ready")}</AlertTitle>
          <AlertDescription>{t("invoicing.print.detail")}</AlertDescription>
          {blocked === undefined ? null : (
            <AlertDescription>
              <Link inline href={blocked} target="_blank" rel="noopener noreferrer">
                {t("invoicing.print.open")}
              </Link>
            </AlertDescription>
          )}
        </Alert>
      )}
      <Stack direction="horizontal" gap="md" align="center" wrap>
        {draft ? (
          <>
            <Allowed permission="Invoicing.Invoices.Confirm">
              <Button
                disabled={change.pending || invoice.lines.length === 0}
                onClick={() => {
                  setAsking("confirm");
                }}
              >
                {t("invoicing.actions.confirm")}
              </Button>
            </Allowed>
            <Allowed permission="Invoicing.Invoices.Delete">
              <Button
                variant="destructive"
                disabled={change.pending}
                onClick={() => {
                  setAsking("delete");
                }}
              >
                {t("invoicing.actions.delete")}
              </Button>
            </Allowed>
            {invoice.lines.length === 0 ? (
              <Text size="base" tone="muted">
                {t("invoicing.actions.confirmHint")}
              </Text>
            ) : null}
          </>
        ) : (
          <Allowed permission="Invoicing.Invoices.Read">
            <Button
              disabled={change.pending}
              onClick={() => {
                // The tab is opened here, in the click (a browser may refuse a window that is opened after a request), and pointed at the link when it arrives; it gets no reference to this page (`opener` is cleared). The request for the page carries the address of this application as its Referer (checked in a real browser: a tab that is opened empty and pointed at a URL does), which is told to the API that this application talks to anyway; what must not travel is the secret of the link, and the page it opens sends nothing on (no resources, `Referrer-Policy: no-referrer`).
                const tab = window.open("", "_blank");
                if (tab !== null) {
                  tab.opener = null;
                }
                void change
                  .run(
                    () =>
                      client.post("/api/v1/invoices/{invoiceId}/print-link", {
                        path: { invoiceId: invoice.id },
                      }),
                    // Asking for a print link is not a change to announce.
                    { success: null },
                  )
                  .then((link) => {
                    if (link === undefined) {
                      tab?.close();
                      return;
                    }
                    setPrinted(link.url);
                    if (tab === null) {
                      // The browser did not give a tab: the link is shown so that the user can open it.
                      setBlocked(link.url);
                    } else {
                      tab.location.href = link.url;
                    }
                  });
              }}
            >
              {t("invoicing.actions.print")}
            </Button>
          </Allowed>
        )}
        <Allowed permission="Invoicing.Invoices.Create">
          <Button
            variant="outline"
            disabled={change.pending}
            onClick={() => {
              void change
                .run(
                  (key) =>
                    client.post("/api/v1/invoices/{invoiceId}/duplicate", {
                      path: { invoiceId: invoice.id },
                      headers: { "Idempotency-Key": key },
                    }),
                  { create: true },
                )
                .then((copy) => {
                  if (copy !== undefined) {
                    props.onChanged();
                    props.onOpen(copy.id);
                  }
                });
            }}
          >
            {t("invoicing.actions.duplicate")}
          </Button>
        </Allowed>
      </Stack>
      <ConfirmDialog
        open={asking === "confirm"}
        title={t("invoicing.confirm.title")}
        confirmLabel={t("invoicing.confirm.action")}
        cancelLabel={t("invoicing.cancel")}
        pending={change.pending}
        onConfirm={confirmInvoice}
        onCancel={() => {
          setAsking(undefined);
        }}
      >
        {t("invoicing.confirm.detail", { customer: props.customer, lines: invoice.lines.length })}
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === "delete"}
        title={t("invoicing.delete.title")}
        confirmLabel={t("invoicing.delete.action")}
        cancelLabel={t("invoicing.cancel")}
        destructive
        pending={change.pending}
        onConfirm={deleteDraft}
        onCancel={() => {
          setAsking(undefined);
        }}
      >
        {t("invoicing.delete.detail", { customer: props.customer })}
      </ConfirmDialog>
    </>
  );
}
