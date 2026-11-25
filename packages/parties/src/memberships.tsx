import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, useCulture, useSearchState, useT } from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  FormField,
  Input,
  LoadMore,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { CompanyPicker, PersonPicker, useRecordNames } from "./pickers.tsx";
import { Fields, FormActions, createBody } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { asMembershipBody } from "./types.ts";
import type { MembershipResponse } from "./types.ts";
import type { Problem } from "@eolent/api-client";
import { Stale } from "./companies.tsx";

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

/** The memberships: who works where, in force today or in the whole history, with the form of a new one and the end and reopen of an existing one. */
export function MembershipsPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const options = useOptions();
  // The filters are in the address (`?company=<id>&history=1`).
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
  const filtered = company !== "" || person !== "" || history;
  const [creating, setCreating] = useState(false);
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/memberships", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        filter: {
          ...(company === "" ? {} : { companyId: company }),
          ...(person === "" ? {} : { personId: person }),
          ...(history ? { asOf: "all" } : {}),
        },
        signal,
      }),
    [client, company, person, history],
  );
  const rows = useRecordNames(
    list.items.map((membership) => membership.companyId),
    list.items.map((membership) => membership.personId),
  );
  const nameOf = (list: readonly Option[], id: string): string =>
    list.find((item) => item.id === id)?.name ?? id;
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("parties.field.company")}</TableHead>
                <TableHead>{t("parties.field.person")}</TableHead>
                <TableHead>{t("parties.field.relationship")}</TableHead>
                <TableHead>{t("parties.field.validFrom")}</TableHead>
                <TableHead>{t("parties.field.validTo")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((membership) => (
                <TableRow key={membership.id}>
                  <TableCell>{rows.company(membership.companyId)}</TableCell>
                  <TableCell>{rows.person(membership.personId)}</TableCell>
                  <TableCell>
                    {nameOf(options.relationshipNames, membership.relationshipNameId)}
                    {membership.position === null ? "" : `, ${membership.position}`}
                  </TableCell>
                  <TableCell>{membership.validFrom}</TableCell>
                  <TableCell>{membership.validTo ?? <Badge>{t("parties.membership.open")}</Badge>}</TableCell>
                  <TableCell>
                    <MembershipActions membership={membership} onChanged={list.reload} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState>{t("parties.empty")}</EmptyState>
          ) : null}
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
