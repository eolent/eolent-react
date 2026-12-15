import { useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, RecordLink, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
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
import type { Gadget, GadgetLink } from "./client.tsx";
import { NewLinkForm } from "./forms.tsx";

/** The dated links of a gadget to widgets: the open ones, or all of them with the history on. */
export function Links(props: { readonly gadget: Gadget }): ReactNode {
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

export function Hierarchy(props: { readonly gadget: Gadget }): ReactNode {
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
    <Stack as="ul" gap="xs" aria-label={t("sample.gadgets.hierarchy")}>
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
