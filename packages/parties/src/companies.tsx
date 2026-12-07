import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { ErpFilterableProperties, ErpSortableProperties } from "@eolent/api-client/erp";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  useAsk,
  ProblemAlert,
  RecordLink,
  useCulture,
  useDate,
  useGridQuery,
  useSearchState,
  useIsoSuggestions,
  useSelectedRecord,
  useT,
  useUnsavedChanges,
  useCreateRequest,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataGrid,
  Dialog,
  EmptyState,
  Input,
  LoadMore,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { ActionRow } from "./action-row.tsx";
import { statusFilter, useGridLabels } from "./grid.ts";
import { useClient } from "./client.tsx";
import { Hierarchy } from "./hierarchy.tsx";
import { Fields, FormActions, StaleNotice, createBody, patchBody, valuesOf } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { asAddressBody, asCompanyBody } from "./types.ts";
import type { CompanyResponse } from "./types.ts";

const names = [
  "name",
  "kind",
  "registrationNumber",
  "taxNumber",
  "country",
  "email",
  "phone",
  "language",
  "note",
] as const;

function useCompanySpecs(): readonly FieldSpec[] {
  const t = useT();
  const iso = useIsoSuggestions();
  return [
    { name: "name", label: t("parties.field.name"), required: true },
    {
      name: "kind",
      label: t("parties.field.kind"),
      type: "select",
      options: [
        { value: "legalEntity", label: t("parties.kind.legalEntity") },
        { value: "naturalPerson", label: t("parties.kind.naturalPerson") },
      ],
    },
    { name: "registrationNumber", label: t("parties.field.registrationNumber") },
    { name: "taxNumber", label: t("parties.field.taxNumber") },
    {
      name: "country",
      label: t("parties.field.country"),
      help: t("parties.help.country"),
      suggestions: iso.countries,
    },
    { name: "email", label: t("parties.field.email"), type: "email" },
    { name: "phone", label: t("parties.field.phone") },
    {
      name: "language",
      label: t("parties.field.language"),
      help: t("parties.help.language"),
      suggestions: iso.languages,
    },
    { name: "note", label: t("parties.field.note"), type: "textarea" },
  ];
}

const addressNames = ["type", "line1", "line2", "city", "postalCode", "region", "country"] as const;

function useAddressSpecs(): readonly FieldSpec[] {
  const t = useT();
  const iso = useIsoSuggestions();
  return [
    {
      name: "type",
      label: t("parties.field.addressType"),
      type: "select",
      options: ["registeredOffice", "postal", "delivery", "other"].map((value) => ({
        value,
        label: t(`parties.addressType.${value}`),
      })),
    },
    { name: "line1", label: t("parties.field.line1"), required: true },
    { name: "line2", label: t("parties.field.line2") },
    { name: "city", label: t("parties.field.city"), required: true },
    { name: "postalCode", label: t("parties.field.postalCode") },
    { name: "region", label: t("parties.field.region") },
    { name: "country", label: t("parties.field.country"), required: true, suggestions: iso.countries },
  ];
}

type CompaniesPath = "/api/v1/companies";
// What the list declares (x-eolent-sortable and x-eolent-filterable); the search `q` is the list's own parameter and stays in the toolbar.
const sortable: readonly ErpSortableProperties[CompaniesPath][] = ["createdAt"];
const filterable: readonly ErpFilterableProperties[CompaniesPath][] = ["status"];

/** The companies of the tenant: a searchable list with a state filter, the form of a new company, and the detail of the selected one. */
export function CompaniesPage(): ReactNode {
  const t = useT();
  const culture = useCulture();
  const client = useClient();
  // The search is in the address (`?q=acme`); the sort and the state filter are too (`?sort=-createdAt&filter[status]=deactivated`), so a filtered list can be linked and reloaded.
  const [{ q }, setSearch] = useSearchState({ q: "" });
  const grid = useGridQuery<ErpSortableProperties[CompaniesPath], ErpFilterableProperties[CompaniesPath]>({
    sortable,
    filterable,
  });
  // Nothing chosen is the active ones: the status is always sent.
  const status = grid.apiFilter.status ?? "active";
  const filtered = q.trim() !== "" || grid.filtered;
  const date = useDate();
  // The open company is in the address (`/companies/<id>`): it can be linked, reloaded and left with Back.
  const [selected, setSelected] = useSelectedRecord("/companies");
  const [creating, setCreating] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/companies", {
        query: {
          limit: 25,
          ...(cursor === undefined ? {} : { cursor }),
          ...(q.trim() === "" ? {} : { q: q.trim() }),
        },
        sort: grid.apiSort,
        filter: { status },
        signal,
      }),
    [client, q, grid.key],
  );
  // The columns are built once per language, so they call the latest setter (it follows the address) through a ref.
  const select = useRef(setSelected);
  select.current = setSelected;
  const columns = useMemo<readonly GridColumn<CompanyResponse>[]>(
    () => [
      {
        id: "name",
        header: t("parties.field.name"),
        hideable: false,
        cell: (company) => (
          <RecordLink
            base="/companies"
            id={company.id}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            onSelect={() => {
              select.current(company.id);
            }}
          >
            {company.name}
          </RecordLink>
        ),
      },
      {
        id: "registrationNumber",
        header: t("parties.field.registrationNumber"),
        cell: (company) => company.registrationNumber ?? "",
      },
      { id: "country", header: t("parties.field.country"), cell: (company) => company.country ?? "" },
      {
        id: "status",
        header: t("parties.field.status"),
        filter: statusFilter(t),
        cell: (company) => <StatusBadge status={company.status} erased={company.isErased} />,
      },
      {
        id: "createdAt",
        header: t("parties.field.createdAt"),
        sortable: true,
        cell: (company) => date(company.createdAt),
      },
    ],
    [t, date],
  );
  const labels = useGridLabels("active");
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("parties.companies.title")}</CardTitle>
          <Allowed permission="Parties.Companies.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("parties.companies.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              aria-label={t("parties.search")}
              placeholder={t("parties.search")}
              className="max-w-xs"
              value={q}
              onChange={(event) => {
                setSearch({ q: event.target.value });
              }}
            />
            {filtered ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch({ q: "" });
                  grid.clear();
                }}
              >
                {t("parties.filter.clear")}
              </Button>
            ) : null}
          </div>
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <DataGrid
            columns={columns}
            rows={list.items}
            getRowId={(company) => company.id}
            labels={labels}
            sort={grid.sort}
            onSortChange={grid.onSortChange}
            filters={grid.filters}
            onFiltersChange={grid.onFiltersChange}
            selectedId={selected}
            loading={list.loading}
            empty={
              list.problem === undefined ? (
                <EmptyState
                  action={
                    filtered ? undefined : (
                      <Allowed permission="Parties.Companies.Create">
                        <Button
                          onClick={() => {
                            setCreating(true);
                          }}
                        >
                          {t("parties.companies.new")}
                        </Button>
                      </Allowed>
                    )
                  }
                >
                  {t(filtered ? "parties.empty" : "parties.companies.none")}
                </EmptyState>
              ) : undefined
            }
          />
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loading}
            onMore={list.more}
            label={t("parties.more")}
            loadingLabel={t("shell.loading")}
          />
        </CardContent>
      </Card>
      {selected === undefined ? null : (
        <CompanyDetail
          key={selected}
          id={selected}
          culture={culture}
          onChanged={list.reload}
          onClose={() => {
            setSelected(undefined);
          }}
        />
      )}
      <Dialog
        open={creating}
        title={t("parties.companies.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewCompany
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

/** A badge for the state of a party. */
export function StatusBadge(props: { readonly status: string; readonly erased: boolean }): ReactNode {
  const t = useT();
  return props.erased ? (
    <Badge variant="destructive">{t("parties.status.erased")}</Badge>
  ) : (
    <Badge variant={props.status === "active" ? "default" : "secondary"}>
      {t(`parties.status.${props.status}`)}
    </Badge>
  );
}

function NewCompany(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useCompanySpecs();
  const change = useChange();
  const [values, setValues] = useState<Values>({ kind: "legalEntity" });
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run(
            (key) =>
              client.post("/api/v1/companies", {
                body: asCompanyBody(createBody(values, names)),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((company) => {
            if (company !== undefined) {
              props.onCreated(company.id);
            }
          });
      }}
    >
      <Fields
        prefix="new-company"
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
          {t("parties.cancel")}
        </Button>
        <Button type="submit" disabled={change.pending}>
          {t("parties.create")}
        </Button>
      </FormActions>
    </form>
  );
}

function CompanyDetail(props: {
  readonly id: string;
  readonly culture: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [tab, setTab] = useState("details");
  const mayReadMemberships = usePermission("Parties.Memberships.Read");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/companies/{companyId}", { path: { companyId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const company = result.value;
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {company.name} <StatusBadge status={company.status} erased={company.isErased} />
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("parties.close")}
        </Button>
      </CardHeader>
      <CardContent>
        <Tabs
          label={t("parties.company.sections")}
          value={tab}
          onValueChange={setTab}
          tabs={[
            { id: "details", label: t("parties.tab.details") },
            { id: "addresses", label: t("parties.tab.addresses") },
            ...(mayReadMemberships ? [{ id: "hierarchy", label: t("parties.tab.hierarchy") }] : []),
            { id: "actions", label: t("parties.tab.actions") },
          ]}
        >
          {tab === "details" ? <CompanyForm company={company} onSaved={done} onReload={reload} /> : null}
          {tab === "addresses" ? <Addresses company={company} onChanged={done} /> : null}
          {tab === "hierarchy" && mayReadMemberships ? <Hierarchy companyId={company.id} /> : null}
          {tab === "actions" ? <CompanyActions company={company} onChanged={done} /> : null}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function CompanyForm(props: {
  readonly company: CompanyResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useCompanySpecs();
  const change = useChange();
  const original = valuesOf(props.company, names);
  // What the user typed, field by field; every other field shows the loaded record, so a reload brings in what someone else changed in a field this user left alone.
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Parties.Companies.Update");
  const body = patchBody(values, original, names);
  const unchanged = Object.keys(body).length === 0;
  useUnsavedChanges(!unchanged);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed) {
          return;
        }
        void change
          .run(() =>
            client.patch("/api/v1/companies/{companyId}", {
              path: { companyId: props.company.id },
              body,
              headers: { "If-Match": ifMatch(props.company) },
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
        prefix="company"
        columns={2}
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending || !allowed || props.company.isErased}
        onChange={(name, value) => {
          setEdits((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <Stale
        stale={change.stale}
        onReload={() => {
          change.clear();
          props.onReload();
        }}
      />
      {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
      <Allowed permission="Parties.Companies.Update">
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || unchanged || props.company.isErased}>
            {t("parties.save")}
          </Button>
        </div>
      </Allowed>
    </form>
  );
}

/** The notice of a refused change (`412`) with the texts of this module. */
export function Stale(props: { readonly stale: boolean; readonly onReload: () => void }): ReactNode {
  const t = useT();
  return (
    <StaleNotice
      stale={props.stale}
      onReload={props.onReload}
      title={t("parties.stale.title")}
      detail={t("parties.stale.detail")}
      reloadLabel={t("parties.stale.reload")}
    />
  );
}

function Addresses(props: { readonly company: CompanyResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useAddressSpecs();
  const change = useChange();
  const [ask, asking] = useAsk();
  const [values, setValues] = useState<Values>({ type: "postal" });
  const { company } = props;
  const run = (call: () => Promise<unknown>): void => {
    void change.run(call).then((result) => {
      if (result !== undefined) {
        props.onChanged();
      }
    });
  };
  return (
    <div className="flex flex-col gap-6">
      {asking}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("parties.field.addressType")}</TableHead>
            <TableHead>{t("parties.field.address")}</TableHead>
            <TableHead>{t("parties.field.primary")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {company.addresses.map((address) => (
            <TableRow key={address.id}>
              <TableCell>{t(`parties.addressType.${address.type}`)}</TableCell>
              <TableCell>
                {[address.line1, address.line2, address.postalCode, address.city, address.country]
                  .filter((part) => part !== null && part !== "")
                  .join(", ")}
              </TableCell>
              <TableCell>{address.isPrimary ? <Badge>{t("parties.field.primary")}</Badge> : null}</TableCell>
              <TableCell className="flex gap-2">
                <Allowed permission="Parties.Companies.Update">
                  {address.isPrimary ? null : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={change.pending || company.isErased}
                      onClick={() => {
                        run(() =>
                          client.patch("/api/v1/companies/{companyId}/addresses/{addressId}", {
                            path: { companyId: company.id, addressId: address.id },
                            body: { isPrimary: true },
                            headers: { "If-Match": ifMatch(company) },
                          }),
                        );
                      }}
                    >
                      {t("parties.address.makePrimary")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={change.pending || company.isErased}
                    onClick={() => {
                      ask(
                        {
                          title: t("parties.address.remove.title"),
                          detail: t("parties.address.remove.detail", { name: company.name }),
                          confirmLabel: t("parties.address.remove"),
                          cancelLabel: t("parties.cancel"),
                          destructive: true,
                        },
                        () => {
                          run(() =>
                            client.delete("/api/v1/companies/{companyId}/addresses/{addressId}", {
                              path: { companyId: company.id, addressId: address.id },
                              headers: { "If-Match": ifMatch(company) },
                            }),
                          );
                        },
                      );
                    }}
                  >
                    {t("parties.address.remove")}
                  </Button>
                </Allowed>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Allowed permission="Parties.Companies.Update">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(
                (key) =>
                  client.post("/api/v1/companies/{companyId}/addresses", {
                    path: { companyId: company.id },
                    body: {
                      ...asAddressBody(createBody(values, addressNames)),
                      isPrimary: company.addresses.length === 0,
                    },
                    headers: { "If-Match": ifMatch(company), "Idempotency-Key": key },
                  }),
                { create: true },
              )
              .then((saved) => {
                if (saved !== undefined) {
                  setValues({ type: "postal" });
                  props.onChanged();
                }
              });
          }}
        >
          <h3 className="text-sm font-medium">{t("parties.address.add")}</h3>
          <Fields
            prefix="address"
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending || company.isErased}
            onChange={(name, value) => {
              setValues((previous) => ({ ...previous, [name]: value }));
            }}
          />
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
          <div className="flex justify-end">
            <Button type="submit" disabled={change.pending || company.isErased}>
              {t("parties.address.add")}
            </Button>
          </div>
        </form>
      </Allowed>
    </div>
  );
}

function CompanyActions(props: {
  readonly company: CompanyResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const [erasing, setErasing] = useState(false);
  const [confirm, setConfirm] = useState("");
  const { company } = props;
  const finish = (result: unknown): void => {
    if (result !== undefined) {
      setErasing(false);
      props.onChanged();
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {asking}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <div className="flex flex-col gap-4">
        <Allowed permission="Parties.Companies.Deactivate">
          <ActionRow
            help={t(
              company.status === "active"
                ? "parties.action.deactivate.help"
                : "parties.action.reactivate.help",
            )}
          >
            {company.status === "active" ? (
              <Button
                variant="outline"
                disabled={change.pending || company.isErased}
                onClick={() => {
                  ask(
                    {
                      title: t("parties.deactivate.title", { name: company.name }),
                      detail: t("parties.deactivate.detail"),
                      confirmLabel: t("parties.action.deactivate"),
                      cancelLabel: t("parties.cancel"),
                    },
                    () => {
                      void change
                        .run(() =>
                          client.post("/api/v1/companies/{companyId}/deactivate", {
                            path: { companyId: company.id },
                            headers: { "If-Match": ifMatch(company) },
                          }),
                        )
                        .then(finish);
                    },
                  );
                }}
              >
                {t("parties.action.deactivate")}
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled={change.pending || company.isErased}
                onClick={() => {
                  void change
                    .run(() =>
                      client.post("/api/v1/companies/{companyId}/reactivate", {
                        path: { companyId: company.id },
                        headers: { "If-Match": ifMatch(company) },
                      }),
                    )
                    .then(finish);
                }}
              >
                {t("parties.action.reactivate")}
              </Button>
            )}
          </ActionRow>
        </Allowed>
        <Allowed permission="Parties.Erase">
          <ActionRow help={t("parties.action.erase.help")}>
            <Button
              variant="destructive"
              disabled={change.pending || company.isErased}
              onClick={() => {
                setConfirm("");
                setErasing(true);
              }}
            >
              {t("parties.action.erase")}
            </Button>
          </ActionRow>
        </Allowed>
      </div>
      <Dialog
        open={erasing}
        title={t("parties.erase.title", { name: company.name })}
        onClose={() => {
          setErasing(false);
        }}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(
                (key) =>
                  client.post("/api/v1/companies/{companyId}/erase", {
                    path: { companyId: company.id },
                    headers: { "If-Match": ifMatch(company), "Idempotency-Key": key },
                  }),
                { create: true },
              )
              .then(finish);
          }}
        >
          <p className="text-sm">{t("parties.erase.warning", { name: company.name })}</p>
          <Input
            aria-label={t("parties.erase.confirmLabel")}
            value={confirm}
            onChange={(event) => {
              setConfirm(event.target.value);
            }}
          />
          <FormActions>
            <Button
              variant="outline"
              onClick={() => {
                setErasing(false);
              }}
            >
              {t("parties.cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={change.pending || confirm !== company.name}>
              {t("parties.action.erase")}
            </Button>
          </FormActions>
        </form>
      </Dialog>
    </div>
  );
}
