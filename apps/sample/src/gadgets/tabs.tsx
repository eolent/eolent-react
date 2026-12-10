import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import { ProblemAlert, RecordLink, useAsk, useT, useUnsavedChanges } from "@eolent/shell";
import { hasErrorCode, useChange, useResource } from "@eolent/shell/data";
import { Fields, StaleNotice, patchBody, valuesOf } from "@eolent/shell/forms";
import type { Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Choice,
  Dialog,
  FormField,
  Input,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  Toolbar,
  TreeItem,
} from "@eolent/ui";
import { useBenchClient } from "./client.tsx";
import type { Gadget, GadgetLink, NewGadget } from "./client.tsx";
import { Distinct, NewLinkForm, nameTaken, useGadgetSpecs } from "./forms.tsx";
import { GadgetPicker } from "./pickers.tsx";

const names = ["name", "parentId", "countryCode", "currencyCode"] as const;

function Stale(props: { readonly stale: boolean; readonly onReload: () => void }): ReactNode {
  const t = useT();
  return (
    <StaleNotice
      stale={props.stale}
      onReload={props.onReload}
      title={t("sample.gadgets.stale.title")}
      detail={t("sample.gadgets.stale.detail")}
      reloadLabel={t("sample.gadgets.stale.reload")}
    />
  );
}

/** The two-column edit form of a gadget, with the guard of unsaved changes, and its deactivation. */
export function DetailsTab(props: {
  readonly gadget: Gadget;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const specs = useGadgetSpecs();
  const change = useChange();
  const action = useChange();
  const [ask, asking] = useAsk();
  const { gadget } = props;
  const original = valuesOf(gadget, names);
  const [edits, setEdits] = useState<Values>({});
  const [distinct, setDistinct] = useState(false);
  const [asked, setAsked] = useState(false);
  if (!asked && hasErrorCode(change.problem, nameTaken)) {
    setAsked(true);
  }
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Gadgets.Gadgets.Update");
  const body = patchBody(values, original, names);
  const unchanged = Object.keys(body).length === 0;
  useUnsavedChanges(!unchanged);
  const set = (name: string, value: string): void => {
    setEdits((previous) => ({ ...previous, [name]: value }));
    if (name === "name") {
      // Another name is another question.
      setDistinct(false);
    }
  };
  const toggle = (): void => {
    const path = gadget.active
      ? "/api/v1/gadgets/{gadgetId}/actions/deactivate"
      : "/api/v1/gadgets/{gadgetId}/actions/reactivate";
    void action
      .run(() =>
        client.post(path, { path: { gadgetId: gadget.id }, headers: { "If-Match": ifMatch(gadget) } }),
      )
      .then((saved) => {
        if (saved !== undefined) {
          props.onSaved();
        }
      });
  };
  return (
    <Stack gap="xl">
      {asking}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!allowed) {
            return;
          }
          void change
            .run(() =>
              client.patch("/api/v1/gadgets/{gadgetId}", {
                path: { gadgetId: gadget.id },
                body: {
                  ...(body as unknown as Partial<NewGadget>),
                  ...(distinct ? { confirmDistinct: true } : {}),
                },
                headers: { "If-Match": ifMatch(gadget) },
              }),
            )
            .then((saved) => {
              if (saved !== undefined) {
                setEdits({});
                setAsked(false);
                // The answer was for this save only: a later name that is taken asks again.
                setDistinct(false);
                props.onSaved();
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix="gadget"
            columns={2}
            specs={specs}
            values={values}
            errors={change.fields}
            disabled={change.pending || !allowed}
            onChange={set}
          />
          <GadgetPicker
            id="gadget-parentId"
            label={t("sample.gadgets.parent")}
            emptyLabel={t("sample.gadgets.noParent")}
            except={gadget.id}
            value={values.parentId ?? ""}
            error={change.fields.parentId}
            disabled={change.pending || !allowed}
            onChange={(id) => {
              set("parentId", id);
            }}
          />
          <Distinct shown={asked} checked={distinct} onChange={setDistinct} />
          <Stale
            stale={change.stale}
            onReload={() => {
              change.clear();
              props.onReload();
            }}
          />
          {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
          <Allowed permission="Gadgets.Gadgets.Update">
            <Stack direction="horizontal" justify="end">
              <Button type="submit" disabled={change.pending || unchanged}>
                {t("sample.gadgets.save")}
              </Button>
            </Stack>
          </Allowed>
        </Stack>
      </form>
      <Allowed permission="Gadgets.Gadgets.Deactivate">
        <Stack gap="sm">
          {action.problem === undefined ? null : <ProblemAlert problem={action.problem} />}
          <Stack direction="horizontal">
            <Button
              variant={gadget.active ? "destructive" : "outline"}
              disabled={action.pending}
              onClick={() => {
                if (!gadget.active) {
                  toggle();
                  return;
                }
                ask(
                  {
                    title: t("sample.gadgets.deactivate.title", { name: gadget.name }),
                    detail: t("sample.gadgets.deactivate.detail"),
                    confirmLabel: t("sample.gadgets.deactivate"),
                    cancelLabel: t("sample.gadgets.cancel"),
                    destructive: true,
                  },
                  toggle,
                );
              }}
            >
              {t(gadget.active ? "sample.gadgets.deactivate" : "sample.gadgets.reactivate")}
            </Button>
          </Stack>
        </Stack>
      </Allowed>
    </Stack>
  );
}

/** The dated links of a gadget to widgets: the open ones, or all of them with the history on. */
export function LinksTab(props: { readonly gadget: Gadget }): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const [history, setHistory] = useState(false);
  const [creating, setCreating] = useState(false);
  const { result, reload } = useResource(
    (signal) =>
      client.get("/api/v1/gadgets/{gadgetId}/links", {
        path: { gadgetId: props.gadget.id },
        ...(history ? {} : { filter: { open: "true" } }),
        signal,
      }),
    [client, props.gadget.id, history],
  );
  return (
    <Stack>
      <Toolbar>
        <Text as="div" size="base">
          <Choice
            label={t("sample.gadgets.history")}
            checked={history}
            onChange={(event) => {
              setHistory(event.target.checked);
            }}
          />
        </Text>
        <Allowed permission="Gadgets.Links.Create">
          <Button
            variant="outline"
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("sample.gadgets.link.new")}
          </Button>
        </Allowed>
      </Toolbar>
      {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
      {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
      {result.state === "done" && result.value.items.length === 0 ? (
        <Text size="base" tone="muted">
          {t("sample.gadgets.link.none")}
        </Text>
      ) : null}
      {result.state === "done" && result.value.items.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sample.gadgets.widget")}</TableHead>
              <TableHead>{t("sample.gadgets.validFrom")}</TableHead>
              <TableHead>{t("sample.gadgets.validTo")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.value.items.map((link) => (
              <TableRow key={link.id}>
                <TableCell>{link.widgetName}</TableCell>
                <TableCell>{link.validFrom}</TableCell>
                <TableCell>{link.validTo ?? <Badge>{t("sample.gadgets.link.open")}</Badge>}</TableCell>
                <TableCell actions>
                  <Allowed permission="Gadgets.Links.End">
                    {link.validTo === null ? <EndLink link={link} onEnded={reload} /> : null}
                  </Allowed>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      <Dialog
        open={creating}
        title={t("sample.gadgets.link.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewLinkForm
          gadgetId={props.gadget.id}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      </Dialog>
    </Stack>
  );
}

// Ending a link asks first: the dialog names the day and its button says what it does.
function EndLink(props: { readonly link: GadgetLink; readonly onEnded: () => void }): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const change = useChange();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const close = (): void => {
    setOpen(false);
  };
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setDay("");
          change.clear();
          setOpen(true);
        }}
      >
        {t("sample.gadgets.link.end")}
      </Button>
      <Dialog
        open={open}
        title={t("sample.gadgets.link.end.title", { name: props.link.widgetName })}
        onClose={close}
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void change
              .run(() =>
                client.post("/api/v1/gadget-links/{linkId}/actions/end", {
                  path: { linkId: props.link.id },
                  body: { validTo: day },
                  headers: { "If-Match": ifMatch(props.link) },
                }),
              )
              .then((ended) => {
                if (ended !== undefined) {
                  close();
                  props.onEnded();
                }
              });
          }}
        >
          <Stack>
            <FormField
              htmlFor="end-link-day"
              label={t("sample.gadgets.validTo")}
              error={change.fields.validTo}
            >
              <Input
                id="end-link-day"
                type="date"
                value={day}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
            </FormField>
            {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
            <Stack direction="horizontal" gap="sm" justify="end">
              <Button variant="outline" onClick={close}>
                {t("sample.gadgets.cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={change.pending || day === ""}>
                {t("sample.gadgets.link.end")}
              </Button>
            </Stack>
          </Stack>
        </form>
      </Dialog>
    </>
  );
}

/** The tree the gadget is in: from its topmost parent down, each gadget under its parent. */
export function treeOf(
  gadgets: readonly Gadget[],
  id: string,
): readonly { readonly gadget: Gadget; readonly depth: number }[] {
  const byId = new Map(gadgets.map((gadget) => [gadget.id, gadget]));
  const seen = new Set<string>();
  let root = byId.get(id);
  while (root?.parentId != null && byId.has(root.parentId) && !seen.has(root.id)) {
    seen.add(root.id);
    root = byId.get(root.parentId);
  }
  const nodes: { gadget: Gadget; depth: number }[] = [];
  const walked = new Set<string>();
  const walk = (gadget: Gadget, depth: number): void => {
    if (walked.has(gadget.id)) {
      return;
    }
    walked.add(gadget.id);
    nodes.push({ gadget, depth });
    for (const child of gadgets.filter((item) => item.parentId === gadget.id)) {
      walk(child, depth + 1);
    }
  };
  if (root !== undefined) {
    walk(root, 0);
  }
  return nodes;
}

export function HierarchyTab(props: { readonly gadget: Gadget }): ReactNode {
  const t = useT();
  const client = useBenchClient();
  // The bench has few gadgets: one page of the largest size holds its trees.
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/gadgets", { query: { limit: 200 }, signal }),
    [client],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  return (
    <Stack as="ul" gap="xs" aria-label={t("sample.gadgets.tab.hierarchy")}>
      {treeOf(result.value.items, props.gadget.id).map(({ gadget, depth }) => (
        <TreeItem key={gadget.id} data-depth={depth} level={depth}>
          {gadget.id === props.gadget.id ? (
            <Text as="span" weight="medium">
              {gadget.name}
            </Text>
          ) : (
            <RecordLink base="/gadgets" id={gadget.id}>
              {gadget.name}
            </RecordLink>
          )}
        </TreeItem>
      ))}
    </Stack>
  );
}
