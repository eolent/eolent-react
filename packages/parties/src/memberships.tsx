import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, useCulture, useT } from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  FormField,
  Input,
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
import { Fields, createBody } from "@eolent/shell/forms";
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
  /** Every company, deactivated ones too: the names of the rows of the list. */
  readonly companies: readonly Option[];
  readonly people: readonly Option[];
  /** Every relationship name, deactivated ones too: an old membership keeps the name it was made with. */
  readonly relationshipNames: readonly Option[];
  /** The relationship names that a new membership may use. */
  readonly activeNames: readonly Option[];
  readonly problem: Problem | undefined;
  readonly reload: () => void;
}

/** The lookups of the page: the companies and people of the tenant (the first 200 of each), and the relationship names. A failed load is reported to the page, not hidden behind empty selects. */
function useOptions(): Options {
  const client = useClient();
  const language = useCulture().split("-")[0] ?? "en";
  const { result, reload } = useResource(
    async (signal) => {
      const [companies, people, relationshipNames] = await Promise.all([
        client.get("/api/v1/companies", {
          query: { limit: 200 },
          filter: { status: "active,deactivated" },
          signal,
        }),
        client.get("/api/v1/people", {
          query: { limit: 200 },
          filter: { status: "active,deactivated" },
          signal,
        }),
        // `includeDeactivated` is not declared in the description yet (open question 29), so it is added to the typed options.
        client.get("/api/v1/relationship-names", { query: { includeDeactivated: true }, signal } as never),
      ]);
      const names = relationshipNames.items.map((item) => ({
        id: item.id,
        name: item.texts[language] ?? item.texts.en ?? item.code,
        active: item.isActive,
      }));
      return {
        companies: companies.items.map((item) => ({ id: item.id, name: item.name })),
        people: people.items.map((item) => ({ id: item.id, name: `${item.lastName} ${item.firstName}` })),
        relationshipNames: names,
        activeNames: names.filter((item) => item.active),
      };
    },
    [client, language],
  );
  return result.state === "done"
    ? { ...result.value, problem: undefined, reload }
    : {
        companies: [],
        people: [],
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
  const [company, setCompany] = useState("");
  const [person, setPerson] = useState("");
  const [history, setHistory] = useState(false);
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
  const nameOf = (list: readonly Option[], id: string): string =>
    list.find((item) => item.id === id)?.name ?? id;
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t("parties.memberships.title")}</CardTitle>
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
            <Select
              aria-label={t("parties.field.company")}
              className="max-w-56"
              value={company}
              onChange={(event) => {
                setCompany(event.target.value);
              }}
            >
              <option value="">{t("parties.filter.anyCompany")}</option>
              {options.companies.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t("parties.field.person")}
              className="max-w-56"
              value={person}
              onChange={(event) => {
                setPerson(event.target.value);
              }}
            >
              <option value="">{t("parties.filter.anyPerson")}</option>
              {options.people.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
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
                  <TableCell>{nameOf(options.companies, membership.companyId)}</TableCell>
                  <TableCell>{nameOf(options.people, membership.personId)}</TableCell>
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
            <p className="text-sm text-muted-foreground">{t("parties.empty")}</p>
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
      name: "companyId",
      label: t("parties.field.company"),
      type: "select",
      options: choose(props.options.companies),
    },
    {
      name: "personId",
      label: t("parties.field.person"),
      type: "select",
      options: choose(props.options.people),
    },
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
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={props.onCancel}>
          {t("parties.cancel")}
        </Button>
        <Button type="submit" disabled={change.pending}>
          {t("parties.create")}
        </Button>
      </div>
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
          <div className="flex justify-end gap-2">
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
          </div>
        </form>
      </Dialog>
    </div>
  );
}
