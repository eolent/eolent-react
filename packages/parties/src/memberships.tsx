import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { ErpFilterableProperties, ErpSortableProperties } from "@eolent/api-client/erp";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, useCulture, useDate, useGridQuery, useSearchState, useT } from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataGrid,
  Dialog,
  EmptyState,
  FormField,
  Input,
  LoadMore,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useGridLabels } from "./grid.ts";
import { CompanyPicker, PersonPicker, useRecordNames } from "./pickers.tsx";
import { Fields, FormActions, createBody } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { asMembershipBody } from "./types.ts";
import type { MembershipResponse } from "./types.ts";
import type { Problem } from "@eolent/api-client";
import { Stale } from "./companies.tsx";

type MembershipsPath = "/api/v1/memberships";
// What the list declares (x-eolent-sortable and x-eolent-filterable). The company, the person and the whole history are filters too, and they stay in the toolbar: a company and a person are chosen from a list, not typed.
const sortable: readonly ErpSortableProperties[MembershipsPath][] = ["createdAt"];
const filterable: readonly ErpFilterableProperties[MembershipsPath][] = ["relationshipNameId"];

const names = ["companyId", "personId", "relationshipNameId", "validFrom", "validTo", "position"] as const;

interface Option {
  readonly id: string;
  readonly name: string;
}

interface Options {
  /** Every relationship name, deactivated ones too: an old membership keeps the name it was made with. */
  readonly relationshipNames: readonly Option[];
  /** The relationship names that a new membership may use. */
  readonly activeNames: readonly Option[];
  readonly problem: Problem | undefined;
  readonly reload: () => void;
}

/** The relationship names of the tenant (a short list). A failed load is reported to the page, not hidden behind an empty select. Companies and people are chosen with pickers that search the backend. */
function useOptions(): Options {
  const client = useClient();
  const language = useCulture().split("-")[0] ?? "en";
  const { result, reload } = useResource(
    async (signal) => {
      const relationshipNames = await client.get("/api/v1/relationship-names", {
        query: { includeDeactivated: true },
        signal,
      });
      const names = relationshipNames.items.map((item) => ({
        id: item.id,
        name: item.texts[language] ?? item.texts.en ?? item.code,
        active: item.isActive,
      }));
      return { relationshipNames: names, activeNames: names.filter((item) => item.active) };
    },
    [client, language],
  );
  return result.state === "done"
    ? { ...result.value, problem: undefined, reload }
    : {
        relationshipNames: [],
        activeNames: [],
        problem: result.state === "failed" ? result.problem : undefined,
        reload,
      };
}

const nameOf = (list: readonly Option[], id: string): string =>
  list.find((item) => item.id === id)?.name ?? id;

/** The memberships: who works where, in force today or in the whole history, with the form of a new one and the end and reopen of an existing one. */
export function MembershipsPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const options = useOptions();
  const grid = useGridQuery<ErpSortableProperties[MembershipsPath], ErpFilterableProperties[MembershipsPath]>(
    {
      sortable,
      filterable,
    },
  );
  const labels = useGridLabels();
  // The pickers and the history are in the address (`?company=<id>&history=1`); the sort and the relationship are too, as the API names them (`sort=-createdAt&filter[relationshipNameId]=<id>`).
  const [{ company, person, history: historyText }, setFilters] = useSearchState({
    company: "",
    person: "",
    history: "",
  });
  const history = historyText === "1";
  const setCompany = (value: string): void => {
    setFilters({ company: value });
  };
  const setPerson = (value: string): void => {
    setFilters({ person: value });
  };
  const setHistory = (value: boolean): void => {
    setFilters({ history: value ? "1" : "" });
  };
  const filtered = company !== "" || person !== "" || history || grid.filtered;
  const [creating, setCreating] = useState(false);
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/memberships", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        sort: grid.apiSort,
        filter: {
          ...(grid.apiFilter.relationshipNameId === undefined
            ? {}
            : { relationshipNameId: grid.apiFilter.relationshipNameId }),
          ...(company === "" ? {} : { companyId: company }),
          ...(person === "" ? {} : { personId: person }),
          ...(history ? { asOf: "all" } : {}),
        },
        signal,
      }),
    [client, company, person, history, grid.key],
  );
  const rows = useRecordNames(
    list.items.map((membership) => membership.companyId),
    list.items.map((membership) => membership.personId),
  );
  // The columns are built once per language and the relationship names (a column whose cell is a new function would remount its cells, and a row action would lose its state); the cells read the names of the rows just loaded, and the reload of the list, through a ref.
  const latest = useRef({ rows, reload: list.reload });
  latest.current = { rows, reload: list.reload };
  const relationshipNames = options.relationshipNames;
  const columns = useMemo<readonly GridColumn<MembershipResponse>[]>(
    () => [
      {
        id: "companyId",
        header: t("parties.field.company"),
        hideable: false,
        cell: (m) => latest.current.rows.company(m.companyId),
      },
      {
        id: "personId",
        header: t("parties.field.person"),
        cell: (m) => latest.current.rows.person(m.personId),
      },
      {
        id: "relationshipNameId",
        header: t("parties.field.relationship"),
        filter: {
          kind: "select",
          options: relationshipNames.map((item) => ({ value: item.id, label: item.name })),
        },
        cell: (m) => (
          <>
            {nameOf(relationshipNames, m.relationshipNameId)}
            {m.position === null ? "" : `, ${m.position}`}
          </>
        ),
      },
      { id: "validFrom", header: t("parties.field.validFrom"), cell: (m) => m.validFrom },
      {
        id: "validTo",
        header: t("parties.field.validTo"),
        cell: (m) => m.validTo ?? <Badge>{t("parties.membership.open")}</Badge>,
      },
      {
        id: "createdAt",
        header: t("parties.field.createdAt"),
        sortable: true,
        cell: (m) => date(m.createdAt),
      },
      {
        id: "actions",
        header: t("parties.grid.actions"),
        hideable: false,
        cell: (m) => <MembershipActions membership={m} onChanged={latest.current.reload} />,
      },
    ],
    [t, date, relationshipNames],
  );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("parties.memberships.title")}</CardTitle>
          <Allowed permission="Parties.Memberships.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("parties.memberships.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <CompanyPicker
              id="filter-company"
              label={t("parties.field.company")}
              emptyLabel={t("parties.filter.anyCompany")}
              value={company}
              onChange={setCompany}
            />
            <PersonPicker
              id="filter-person"
              label={t("parties.field.person")}
              emptyLabel={t("parties.filter.anyPerson")}
              value={person}
              onChange={setPerson}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={history}
                onChange={(event) => {
                  setHistory(event.target.checked);
                }}
              />
              {t("parties.filter.history")}
            </label>
            {filtered ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFilters({ company: "", person: "", history: "" });
                  grid.clear();
                }}
              >
                {t("parties.filter.clear")}
              </Button>
            ) : null}
          </div>
          {options.problem === undefined ? null : (
            <ProblemAlert problem={options.problem} onRetry={options.reload} />
          )}
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <DataGrid
            columns={columns}
            rows={list.items}
            getRowId={(membership) => membership.id}
            labels={labels}
            sort={grid.sort}
            onSortChange={grid.onSortChange}
            filters={grid.filters}
            onFiltersChange={grid.onFiltersChange}
            loading={list.loading}
            empty={list.problem === undefined ? <EmptyState>{t("parties.empty")}</EmptyState> : undefined}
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
      <Dialog
        open={creating}
        title={t("parties.memberships.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewMembership
          options={options}
          onCreated={() => {
            setCreating(false);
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

function NewMembership(props: {
  readonly options: Options;
  readonly onCreated: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const choose = (list: readonly Option[]): NonNullable<FieldSpec["options"]> => [
    { value: "", label: "" },
    ...list.map((item) => ({ value: item.id, label: item.name })),
  ];
  const specs: readonly FieldSpec[] = [
    {
      name: "relationshipNameId",
      label: t("parties.field.relationship"),
      type: "select",
      options: choose(props.options.activeNames),
    },
    { name: "validFrom", label: t("parties.field.validFrom"), type: "date" },
    { name: "validTo", label: t("parties.field.validTo"), type: "date" },
    { name: "position", label: t("parties.field.position") },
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
              client.post("/api/v1/memberships", {
                body: asMembershipBody(createBody(values, names)),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((created) => {
            if (created !== undefined) {
              props.onCreated();
            }
          });
      }}
    >
      <CompanyPicker
        id="membership-companyId"
        label={t("parties.field.company")}
        value={values.companyId ?? ""}
        error={change.fields.companyId}
        disabled={change.pending}
        onChange={(id) => {
          setValues((previous) => ({ ...previous, companyId: id }));
        }}
      />
      <PersonPicker
        id="membership-personId"
        label={t("parties.field.person")}
        value={values.personId ?? ""}
        error={change.fields.personId}
        disabled={change.pending}
        onChange={(id) => {
          setValues((previous) => ({ ...previous, personId: id }));
        }}
      />
      <Fields
        prefix="membership"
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

function MembershipActions(props: {
  readonly membership: MembershipResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ending, setEnding] = useState(false);
  const [day, setDay] = useState("");
  // After a refusal because the membership changed, only this membership is read again (the list is not, so the dialog and what was typed stay); its version is then the one sent.
  const [fresh, setFresh] = useState<MembershipResponse | undefined>(undefined);
  const membership = fresh?.id === props.membership.id ? fresh : props.membership;
  const reloadOne = (): void => {
    void client
      .get("/api/v1/memberships/{membershipId}", { path: { membershipId: props.membership.id } })
      .then(setFresh, () => {
        props.onChanged();
      });
  };
  const finish = (result: unknown): void => {
    if (result !== undefined) {
      setEnding(false);
      props.onChanged();
    }
  };
  return (
    <div className="flex items-center gap-2">
      <Allowed permission="Parties.Memberships.End">
        {membership.validTo === null ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setDay("");
              setEnding(true);
            }}
          >
            {t("parties.membership.end")}
          </Button>
        ) : null}
      </Allowed>
      <Allowed permission="Parties.Memberships.Update">
        {membership.validTo === null ? null : (
          <Button
            size="sm"
            variant="outline"
            disabled={change.pending}
            onClick={() => {
              void change
                .run(() =>
                  client.post("/api/v1/memberships/{membershipId}/reopen", {
                    path: { membershipId: membership.id },
                    headers: { "If-Match": ifMatch(membership) },
                  }),
                )
                .then(finish);
            }}
          >
            {t("parties.membership.reopen")}
          </Button>
        )}
      </Allowed>
      <Dialog
        open={ending}
        title={t("parties.membership.end")}
        onClose={() => {
          setEnding(false);
        }}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(() =>
                client.post("/api/v1/memberships/{membershipId}/end", {
                  path: { membershipId: membership.id },
                  body: { validTo: day === "" ? null : day },
                  headers: { "If-Match": ifMatch(membership) },
                }),
              )
              .then(finish);
          }}
        >
          <FormField htmlFor="end-day" label={t("parties.field.validTo")} error={change.fields.validTo}>
            <Input
              id="end-day"
              type="date"
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
              }}
            />
          </FormField>
          <Stale stale={change.stale} onReload={reloadOne} />
          {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
          <FormActions>
            <Button
              variant="outline"
              onClick={() => {
                setEnding(false);
              }}
            >
              {t("parties.cancel")}
            </Button>
            <Button type="submit" disabled={change.pending || day === ""}>
              {t("parties.membership.end")}
            </Button>
          </FormActions>
        </form>
      </Dialog>
    </div>
  );
}
