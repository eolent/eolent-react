import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Allowed, usePermission } from "@eolent/core/react";
import { useAsk, ProblemAlert, useT, useCreateRequest } from "@eolent/shell";
import { useChange, useList } from "@eolent/shell/data";
import { Fields, FormActions, StaleNotice, patchBody } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  LoadMore,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";

/** What a catalog entity has in common: an identifier, a version for `If-Match` and an active or deactivated state. */
export interface CatalogItem {
  readonly id: string;
  readonly version: string;
  readonly status: string;
}

/** A page of a list as the API answers it. */
export interface CatalogPage<T> {
  readonly items: readonly T[];
  readonly nextCursor?: string | null | undefined;
}

/** How a catalog screen talks to the backend and what it shows: the calls are typed by the caller, the screen is the same for units, tax rates, products and the rest. */
export interface CatalogConfig<T extends CatalogItem> {
  /** The key of the title in the module's messages. */
  readonly title: string;
  /** The key of the "new" button. */
  readonly newLabel: string;
  /** The permission that manages the entity (create, change, deactivate). */
  readonly managePermission: string;
  readonly columns: readonly { readonly label: string; readonly render: (item: T) => ReactNode }[];
  /** The fields of the form, from the translator. */
  readonly specs: (t: (key: string) => string) => readonly FieldSpec[];
  /** The values of a new item's form. */
  readonly blank: Values;
  /** The values of the form for an existing item. */
  readonly valuesOf: (item: T) => Values;
  readonly load: (cursor: string | undefined, signal: AbortSignal) => Promise<CatalogPage<T>>;
  readonly create: (values: Values, idempotencyKey: string) => Promise<T>;
  /** Sends the changed fields of an item (the merge patch built from the form). */
  readonly update: (item: T, changed: Record<string, string | null>) => Promise<T>;
  readonly setActive: (item: T, active: boolean) => Promise<T>;
  /** The names of the form fields that a change may send. */
  readonly fieldNames: readonly string[];
}

/** A catalog list with its create and change dialogs, deactivate and reactivate: the same screen for every master-data entity of Invoicing. */
export function CatalogScreen<T extends CatalogItem>(props: {
  readonly config: CatalogConfig<T>;
  readonly extra?: ((item: T) => ReactNode) | undefined;
}): ReactNode {
  const t = useT();
  const { config } = props;
  const [editing, setEditing] = useState<T | "new" | undefined>(undefined);
  const [selected, setSelected] = useState<string | undefined>(undefined);
  useCreateRequest(() => {
    setEditing("new");
  });
  // The config is made again on every render of the page that owns it, so the list must not depend on it (it would load again after every render): the loader is read from the newest config, and the list starts again only when another entity is shown.
  const latest = useRef(config);
  latest.current = config;
  const list = useList((cursor, signal) => latest.current.load(cursor, signal), [config.title]);
  const change = useChange();
  const [ask, asking] = useAsk();
  const found = list.items.find((item) => item.id === selected);
  return (
    <div className="flex flex-col gap-6">
      {asking}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t(config.title)}</CardTitle>
          <Allowed permission={config.managePermission}>
            <Button
              onClick={() => {
                setEditing("new");
              }}
            >
              {t(config.newLabel)}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <StaleNotice
            stale={change.stale}
            onReload={() => {
              change.clear();
              list.reload();
            }}
            title={t("invoicing.stale.title")}
            detail={t("invoicing.stale.detail")}
            reloadLabel={t("invoicing.stale.reload")}
          />
          {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
          <Table>
            <TableHeader>
              <TableRow>
                {config.columns.map((column) => (
                  <TableHead key={column.label}>{t(column.label)}</TableHead>
                ))}
                <TableHead>{t("invoicing.field.status")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => (
                <TableRow key={item.id} aria-selected={item.id === selected}>
                  {config.columns.map((column) => (
                    <TableCell key={column.label}>{column.render(item)}</TableCell>
                  ))}
                  <TableCell>
                    <Badge variant={item.status === "active" ? "default" : "secondary"}>
                      {t(`invoicing.status.${item.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex gap-2">
                    {props.extra === undefined ? null : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelected(item.id === selected ? undefined : item.id);
                        }}
                      >
                        {t("invoicing.open")}
                      </Button>
                    )}
                    <Allowed permission={config.managePermission}>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(item);
                        }}
                      >
                        {t("invoicing.edit")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={change.pending}
                        onClick={() => {
                          const run = (): void => {
                            void change
                              .run(() => config.setActive(item, item.status !== "active"))
                              .then((done) => {
                                if (done !== undefined) {
                                  list.reload();
                                }
                              });
                          };
                          if (item.status === "active") {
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
                        {t(item.status === "active" ? "invoicing.deactivate" : "invoicing.reactivate")}
                      </Button>
                    </Allowed>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState
              action={
                <Allowed permission={config.managePermission}>
                  <Button
                    onClick={() => {
                      setEditing("new");
                    }}
                  >
                    {t(config.newLabel)}
                  </Button>
                </Allowed>
              }
            >
              {t("invoicing.none")}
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
      {found === undefined || props.extra === undefined ? null : props.extra(found)}
      <Dialog
        open={editing !== undefined}
        title={t(editing === "new" ? config.newLabel : "invoicing.edit")}
        onClose={() => {
          setEditing(undefined);
        }}
      >
        {editing === undefined ? null : (
          <CatalogForm
            key={editing === "new" ? "new" : editing.id}
            config={config}
            item={
              editing === "new" ? undefined : (list.items.find((item) => item.id === editing.id) ?? editing)
            }
            onSaved={() => {
              setEditing(undefined);
              list.reload();
            }}
            onCancel={() => {
              setEditing(undefined);
            }}
            onReload={list.reload}
          />
        )}
      </Dialog>
    </div>
  );
}

function CatalogForm<T extends CatalogItem>(props: {
  readonly config: CatalogConfig<T>;
  readonly item: T | undefined;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const { config, item } = props;
  const change = useChange();
  const allowed = usePermission(config.managePermission);
  const original = item === undefined ? config.blank : config.valuesOf(item);
  // What the user typed, field by field; every other field shows the newest loaded record.
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const changed = patchBody(values, original, config.fieldNames);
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
          .run((key) => (item === undefined ? config.create(values, key) : config.update(item, changed)), {
            create: item === undefined,
          })
          .then((saved) => {
            if (saved !== undefined) {
              props.onSaved();
            }
          });
      }}
    >
      <Fields
        prefix="catalog"
        specs={config.specs(t)}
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
      <FormActions>
        <Button variant="outline" onClick={props.onCancel}>
          {t("invoicing.cancel")}
        </Button>
        <Button
          type="submit"
          disabled={change.pending || !allowed || (item !== undefined && Object.keys(changed).length === 0)}
        >
          {t(item === undefined ? "invoicing.create" : "invoicing.save")}
        </Button>
      </FormActions>
    </form>
  );
}
