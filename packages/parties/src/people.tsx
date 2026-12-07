import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { ErpFilterableProperties, ErpSortableProperties } from "@eolent/api-client/erp";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  useAsk,
  ProblemAlert,
  RecordLink,
  useIsoSuggestions,
  useDate,
  useGridQuery,
  useSearchState,
  useSelectedRecord,
  useT,
  useUnsavedChanges,
  useCreateRequest,
} from "@eolent/shell";
import { hasErrorCode, useChange, useList, useResource } from "@eolent/shell/data";
import {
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
  Label,
  LoadMore,
  Spinner,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { ActionRow } from "./action-row.tsx";
import { statusFilter, useGridLabels } from "./grid.ts";
import { useClient } from "./client.tsx";
import { Fields, FormActions, createBody, patchBody, valuesOf } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Stale, StatusBadge } from "./companies.tsx";
import { asPersonBody } from "./types.ts";
import type { PersonResponse } from "./types.ts";

const names = ["firstName", "lastName", "title", "email", "phone", "language", "note"] as const;

function usePersonSpecs(): readonly FieldSpec[] {
  const t = useT();
  const iso = useIsoSuggestions();
  return [
    { name: "firstName", label: t("parties.field.firstName"), required: true },
    { name: "lastName", label: t("parties.field.lastName"), required: true },
    { name: "title", label: t("parties.field.title") },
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

type PeoplePath = "/api/v1/people";
// What the list declares (x-eolent-sortable and x-eolent-filterable); the search `q` is the list's own parameter and stays in the toolbar.
const sortable: readonly ErpSortableProperties[PeoplePath][] = ["createdAt"];
const filterable: readonly ErpFilterableProperties[PeoplePath][] = ["status"];

/** The people of the tenant: a searchable list, the form of a new person (a namesake needs a confirmation by someone who may give it), and the detail of the selected one. */
export function PeoplePage(): ReactNode {
  const t = useT();
  const client = useClient();
  // The search is in the address (`?q=acme`); the sort and the state filter are too (`?sort=-createdAt&filter[status]=deactivated`), so a filtered list can be linked and reloaded.
  const [{ q }, setSearch] = useSearchState({ q: "" });
  const grid = useGridQuery<ErpSortableProperties[PeoplePath], ErpFilterableProperties[PeoplePath]>({
    sortable,
    filterable,
  });
  // Nothing chosen is the active ones: the status is always sent.
  const status = grid.apiFilter.status ?? "active";
  const filtered = q.trim() !== "" || grid.filtered;
  const date = useDate();
  const [selected, setSelected] = useSelectedRecord("/people");
  const [creating, setCreating] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/people", {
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
  const columns = useMemo<readonly GridColumn<PersonResponse>[]>(
    () => [
      {
        id: "name",
        header: t("parties.field.name"),
        hideable: false,
        cell: (person) => (
          <RecordLink
            base="/people"
            id={person.id}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            onSelect={() => {
              select.current(person.id);
            }}
          >
            {person.lastName} {person.firstName}
          </RecordLink>
        ),
      },
      { id: "email", header: t("parties.field.email"), cell: (person) => person.email ?? "" },
      {
        id: "status",
        header: t("parties.field.status"),
        filter: statusFilter(t),
        cell: (person) => <StatusBadge status={person.status} erased={person.isErased} />,
      },
      {
        id: "createdAt",
        header: t("parties.field.createdAt"),
        sortable: true,
        cell: (person) => date(person.createdAt),
      },
    ],
    [t, date],
  );
  const labels = useGridLabels("active");
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("parties.people.title")}</CardTitle>
          <Allowed permission="Parties.People.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("parties.people.new")}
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
            getRowId={(person) => person.id}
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
                      <Allowed permission="Parties.People.Create">
                        <Button
                          onClick={() => {
                            setCreating(true);
                          }}
                        >
                          {t("parties.people.new")}
                        </Button>
                      </Allowed>
                    )
                  }
                >
                  {t(filtered ? "parties.empty" : "parties.people.none")}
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
        <PersonDetail
          key={selected}
          id={selected}
          onChanged={list.reload}
          onClose={() => {
            setSelected(undefined);
          }}
        />
      )}
      <Dialog
        open={creating}
        title={t("parties.people.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewPerson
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

/** The namesake rule (P3): the backend refuses a second person with the same name unless someone who may confirm says it is a different human. */
function Namesake(props: {
  readonly shown: boolean;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactNode {
  const t = useT();
  return props.shown ? (
    <Allowed permission="Parties.People.ConfirmDistinct">
      <div className="flex items-center gap-2">
        <input
          id="confirm-distinct"
          type="checkbox"
          checked={props.checked}
          onChange={(event) => {
            props.onChange(event.target.checked);
          }}
        />
        <Label htmlFor="confirm-distinct">{t("parties.person.confirmDistinct")}</Label>
      </div>
    </Allowed>
  ) : null;
}

function NewPerson(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = usePersonSpecs();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const [distinct, setDistinct] = useState(false);
  const namesake = hasErrorCode(change.problem, "Parties.Person.NameExists");
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run(
            (key) =>
              client.post("/api/v1/people", {
                body: { ...asPersonBody(createBody(values, names)), confirmDistinct: distinct },
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((person) => {
            if (person !== undefined) {
              props.onCreated(person.id);
            }
          });
      }}
    >
      <Fields
        prefix="new-person"
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending}
        onChange={(name, value) => {
          setValues((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <Namesake shown={namesake} checked={distinct} onChange={setDistinct} />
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

function PersonDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/people/{personId}", { path: { personId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {result.value.firstName} {result.value.lastName}{" "}
          <StatusBadge status={result.value.status} erased={result.value.isErased} />
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("parties.close")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <PersonForm person={result.value} onSaved={done} onReload={reload} />
        <PersonActions person={result.value} onChanged={done} />
      </CardContent>
    </Card>
  );
}

function PersonForm(props: {
  readonly person: PersonResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = usePersonSpecs();
  const change = useChange();
  const original = valuesOf(props.person, names);
  // What the user typed, field by field; every other field shows the loaded record, so a reload brings in what someone else changed in a field this user left alone.
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Parties.People.Update");
  const [distinct, setDistinct] = useState(false);
  const body = patchBody(values, original, names);
  useUnsavedChanges(Object.keys(body).length > 0);
  const namesake = hasErrorCode(change.problem, "Parties.Person.NameExists");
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
            client.patch("/api/v1/people/{personId}", {
              path: { personId: props.person.id },
              body: { ...body, ...(distinct ? { confirmDistinct: true } : {}) },
              headers: { "If-Match": ifMatch(props.person) },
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
        prefix="person"
        columns={2}
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending || !allowed || props.person.isErased}
        onChange={(name, value) => {
          setEdits((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <Namesake shown={namesake} checked={distinct} onChange={setDistinct} />
      <Stale
        stale={change.stale}
        onReload={() => {
          change.clear();
          props.onReload();
        }}
      />
      {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
      <Allowed permission="Parties.People.Update">
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={change.pending || Object.keys(body).length === 0 || props.person.isErased}
          >
            {t("parties.save")}
          </Button>
        </div>
      </Allowed>
    </form>
  );
}

function PersonActions(props: {
  readonly person: PersonResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const [erasing, setErasing] = useState(false);
  const [confirm, setConfirm] = useState("");
  const { person } = props;
  const label = `${person.firstName} ${person.lastName}`;
  const finish = (result: unknown): void => {
    if (result !== undefined) {
      setErasing(false);
      props.onChanged();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {asking}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <div className="flex flex-col gap-4">
        <Allowed permission="Parties.People.Deactivate">
          <ActionRow
            help={t(
              person.status === "active"
                ? "parties.action.deactivate.help"
                : "parties.action.reactivate.help",
            )}
          >
            {person.status === "active" ? (
              <Button
                variant="outline"
                disabled={change.pending || person.isErased}
                onClick={() => {
                  ask(
                    {
                      title: t("parties.deactivate.title", { name: label }),
                      detail: t("parties.deactivate.detail"),
                      confirmLabel: t("parties.action.deactivate"),
                      cancelLabel: t("parties.cancel"),
                    },
                    () => {
                      void change
                        .run(() =>
                          client.post("/api/v1/people/{personId}/deactivate", {
                            path: { personId: person.id },
                            headers: { "If-Match": ifMatch(person) },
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
                disabled={change.pending || person.isErased}
                onClick={() => {
                  void change
                    .run(() =>
                      client.post("/api/v1/people/{personId}/reactivate", {
                        path: { personId: person.id },
                        headers: { "If-Match": ifMatch(person) },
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
              disabled={change.pending || person.isErased}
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
        title={t("parties.erase.title", { name: label })}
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
                  client.post("/api/v1/people/{personId}/erase", {
                    path: { personId: person.id },
                    headers: { "If-Match": ifMatch(person), "Idempotency-Key": key },
                  }),
                { create: true },
              )
              .then(finish);
          }}
        >
          <p className="text-sm">{t("parties.erase.warning", { name: label })}</p>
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
            <Button type="submit" variant="destructive" disabled={change.pending || confirm !== label}>
              {t("parties.action.erase")}
            </Button>
          </FormActions>
        </form>
      </Dialog>
    </div>
  );
}
