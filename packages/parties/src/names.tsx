import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { useAsk, ProblemAlert, useCulture, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import {
  Badge,
  Button,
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
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { Fields, FormActions } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { asTextsBody } from "./types.ts";
import type { RelationshipNameResponse } from "./types.ts";
import { Stale } from "./companies.tsx";

/** The languages a relationship name has a display text in. */
const languages = ["en", "cs"] as const;

/** The relationship names of the tenant (owner, employee, ...): the list with the deactivated ones, a new name, a rename, deactivate and reactivate, and the starting set. */
export function RelationshipNamesPage(): ReactNode {
  const t = useT();
  const culture = useCulture();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const [editing, setEditing] = useState<RelationshipNameResponse | "new" | undefined>(undefined);
  const latest = useRef<readonly RelationshipNameResponse[]>([]);
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/relationship-names", { query: { includeDeactivated: true }, signal }),
    [client],
  );
  const language = culture.split("-")[0] ?? "en";
  if (result.state === "done") {
    latest.current = result.value.items;
  }
  // The record to rename is the newest one of that id: after a refused change and a reload the form sends the new version, while the typed values stay (the form is keyed by the id, not the version).
  const renaming =
    editing === undefined || editing === "new"
      ? undefined
      : (latest.current.find((item) => item.id === editing.id) ?? editing);
  return (
    <Card>
      {asking}
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h1">{t("parties.names.title")}</CardTitle>
        <div className="flex gap-2">
          <Allowed permission="Parties.RelationshipNames.Manage">
            <Button
              variant="outline"
              disabled={change.pending}
              onClick={() => {
                void change
                  .run(() => client.post("/api/v1/relationship-names/starting-set"))
                  .then((done) => {
                    if (done !== undefined) {
                      reload();
                    }
                  });
              }}
            >
              {t("parties.names.startingSet")}
            </Button>
            <Button
              onClick={() => {
                setEditing("new");
              }}
            >
              {t("parties.names.new")}
            </Button>
          </Allowed>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
        {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
        {result.state === "done" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("parties.field.code")}</TableHead>
                <TableHead>{t("parties.field.displayName")}</TableHead>
                <TableHead>{t("parties.field.status")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.value.items.map((name) => (
                <TableRow key={name.id}>
                  <TableCell>{name.code}</TableCell>
                  <TableCell>{name.texts[language] ?? name.texts.en ?? ""}</TableCell>
                  <TableCell>
                    <Badge variant={name.isActive ? "default" : "secondary"}>
                      {t(name.isActive ? "parties.status.active" : "parties.status.deactivated")}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex gap-2">
                    <Allowed permission="Parties.RelationshipNames.Manage">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(name);
                        }}
                      >
                        {t("parties.names.rename")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={change.pending}
                        onClick={() => {
                          const run = (): void => {
                            const action = name.isActive ? "deactivate" : "reactivate";
                            void change
                              .run(() =>
                                client.post(`/api/v1/relationship-names/{relationshipNameId}/${action}`, {
                                  path: { relationshipNameId: name.id },
                                  headers: { "If-Match": ifMatch(name) },
                                }),
                              )
                              .then((done) => {
                                if (done !== undefined) {
                                  reload();
                                }
                              });
                          };
                          if (name.isActive) {
                            ask(
                              {
                                title: t("parties.deactivate.title", { name: name.code }),
                                detail: t("parties.deactivate.detail"),
                                confirmLabel: t("parties.action.deactivate"),
                                cancelLabel: t("parties.cancel"),
                              },
                              run,
                            );
                          } else {
                            run();
                          }
                        }}
                      >
                        {t(name.isActive ? "parties.action.deactivate" : "parties.action.reactivate")}
                      </Button>
                    </Allowed>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
      <Dialog
        open={editing !== undefined}
        title={t(editing === "new" ? "parties.names.new" : "parties.names.rename")}
        onClose={() => {
          setEditing(undefined);
        }}
      >
        {editing === undefined ? null : (
          <NameForm
            key={editing === "new" ? "new" : editing.id}
            name={renaming}
            onSaved={() => {
              setEditing(undefined);
              reload();
            }}
            onCancel={() => {
              setEditing(undefined);
            }}
            onReload={reload}
          />
        )}
      </Dialog>
    </Card>
  );
}

function NameForm(props: {
  readonly name: RelationshipNameResponse | undefined;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({
    code: props.name?.code ?? "",
    ...Object.fromEntries(languages.map((language) => [language, props.name?.texts[language] ?? ""])),
  });
  const specs: readonly FieldSpec[] = [
    ...(props.name === undefined
      ? [
          {
            name: "code",
            label: t("parties.field.code"),
            help: t("parties.help.code"),
            required: true,
          } satisfies FieldSpec,
        ]
      : []),
    ...languages.map((language) => ({ name: language, label: t("parties.field.textIn", { language }) })),
  ];
  // A text left empty is sent as null, which removes the language (a merge patch).
  const texts = (): Record<string, string> =>
    asTextsBody(
      Object.fromEntries(
        languages.map((language) => [
          language,
          (values[language] ?? "").trim() === "" ? null : (values[language] ?? "").trim(),
        ]),
      ),
    );
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const name = props.name;
        void change
          .run(
            (key) =>
              name === undefined
                ? client.post("/api/v1/relationship-names", {
                    body: { code: (values.code ?? "").trim() || null, texts: texts() },
                    headers: { "Idempotency-Key": key },
                  })
                : client.patch("/api/v1/relationship-names/{relationshipNameId}", {
                    path: { relationshipNameId: name.id },
                    body: { texts: texts() },
                    headers: { "If-Match": ifMatch(name) },
                  }),
            { create: props.name === undefined },
          )
          .then((saved) => {
            if (saved !== undefined) {
              props.onSaved();
            }
          });
      }}
    >
      <Fields
        prefix="name"
        specs={specs}
        values={values}
        errors={change.fields}
        disabled={change.pending}
        onChange={(name, value) => {
          setValues((previous) => ({ ...previous, [name]: value }));
        }}
      />
      <Stale stale={change.stale} onReload={props.onReload} />
      {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
      <FormActions>
        <Button variant="outline" onClick={props.onCancel}>
          {t("parties.cancel")}
        </Button>
        <Button type="submit" disabled={change.pending}>
          {t("parties.save")}
        </Button>
      </FormActions>
    </form>
  );
}
