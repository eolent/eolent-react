import { usePermission } from "@eolent/core/react";
import type { Problem } from "@eolent/api-client";
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Inline,
  Spinner,
  Stack,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAsk } from "./ask.tsx";
import { useChange, useResource } from "./data.tsx";
import type { Page } from "./data.tsx";
import { useDateTime, useT } from "./i18n.tsx";
import { ProblemAlert } from "./problem.tsx";
import { useSearchState } from "./router.tsx";

// The screens of an entity that is soft-deleted (hub ADR 0039, spec/soft-delete.md): the _Deleted_ view of its list, the Restore and Purge buttons of a deleted row and the notice of a deleted record that is opened by its address.
// What they show is a convenience: the server alone decides who may list, restore and purge, and answers `403` or `404` to anyone else.

/** What the caller may do with the deleted records of one entity, read from the permissions `<prefix>.Restore` and `<prefix>.Purge`. */
export interface SoftDeleteAccess {
  readonly canRestore: boolean;
  readonly canPurge: boolean;
  /** Restore or Purge: the deleted list answers `403` to anyone else, so the _Deleted_ view is offered to these callers only. */
  readonly canSeeDeleted: boolean;
}

/** The permissions of the entity `Module.Plural` (`Notes.Notes`) that concern its deleted records. */
export function useSoftDeleteAccess(prefix: string): SoftDeleteAccess {
  const canRestore = usePermission(`${prefix}.Restore`);
  const canPurge = usePermission(`${prefix}.Purge`);
  return useMemo(
    () => ({ canRestore, canPurge, canSeeDeleted: canRestore || canPurge }),
    [canRestore, canPurge],
  );
}

/** Whether a list shows its deleted records, kept in the address (`?deleted=1`) so that the view can be linked, reloaded and left with Back. It is never true for a caller who may not see deleted records. */
export function useDeletedScope(access: SoftDeleteAccess): readonly [boolean, (deleted: boolean) => void] {
  const [{ deleted }, update] = useSearchState({ deleted: "" });
  return [
    access.canSeeDeleted && deleted === "1",
    (show) => {
      update({ deleted: show ? "1" : "" });
    },
  ];
}

/**
 * The _Active_ and _Deleted_ choice in the toolbar of a list page (`toolbar` of `useListPage`), like `OwnerScopeFilter`: two toggle buttons in a group named _Records_, texts `shell.deleted.*`. Show it only to a caller for whom
 * `useSoftDeleteAccess(...).canSeeDeleted` is true.
 */
export function DeletedScopeFilter(props: {
  readonly value: boolean;
  readonly onChange: (deleted: boolean) => void;
  /** The name of the choice for assistive technology (default: the shell's _Records_). */
  readonly label?: string;
}): ReactNode {
  const t = useT();
  const choice = (deleted: boolean, text: string): ReactNode => (
    <Button
      variant={props.value === deleted ? "default" : "outline"}
      size="sm"
      aria-pressed={props.value === deleted}
      onClick={() => {
        props.onChange(deleted);
      }}
    >
      {text}
    </Button>
  );
  return (
    <div role="group" aria-label={props.label ?? t("shell.deleted.scope")}>
      <Stack direction="horizontal" gap="sm" align="center">
        {choice(false, t("shell.deleted.live"))}
        {choice(true, t("shell.deleted.deleted"))}
      </Stack>
    </div>
  );
}

/** What `useDeletedRows` needs: who may do what, and the two calls. */
export interface DeletedRowsOptions<T extends object> {
  readonly access: SoftDeleteAccess;
  /** Restores the row's record (`POST .../actions/restore`). */
  readonly restore: (row: T) => Promise<unknown>;
  /** Purges the row's record (`POST .../actions/purge`). */
  readonly purge: (row: T) => Promise<unknown>;
  /** The property of the row that holds when it was deleted (default `deletedAt`). */
  readonly deletedAt?: string;
}

/** What `useDeletedRows` gives back. */
export interface DeletedRows<T extends object> {
  /** The columns of the _Deleted_ view to add to the page's own: when the record was deleted, and the buttons Restore (for a caller who may restore) and Purge (for one who may purge). Stable while the access is. */
  readonly columns: readonly GridColumn<T>[];
  /** The question before a purge: put it in the page's `dialogs`. */
  readonly dialog: ReactNode;
  /** Changes after every restore and purge: put it in the `deps` of the list page, so the list is read again. */
  readonly changes: number;
}

/**
 * The buttons of a deleted row, for the _Deleted_ view of a list page: _Restore_ at once, _Purge_ after a question (it cannot be taken back); each runs through `useChange` (one at a time, a refusal as a toast), says what it did in a
 * toast and makes the list read again (`changes`).
 */
export function useDeletedRows<T extends object>(options: DeletedRowsOptions<T>): DeletedRows<T> {
  const t = useT();
  const dateTime = useDateTime();
  const [ask, asking] = useAsk();
  const change = useChange();
  const [changes, setChanges] = useState(0);
  const latest = useRef(options);
  latest.current = options;
  // `change` is a new object on every render: the callbacks below read it through a ref, so the columns keep one identity while the access and the texts stay the same.
  const changing = useRef(change);
  changing.current = change;
  const { canRestore, canPurge } = options.access;
  const deletedAt = options.deletedAt ?? "deletedAt";
  const done = useCallback((call: () => Promise<unknown>, success: string): void => {
    void changing.current
      .run(() => call().then(() => true as const), { success, failure: "toast" })
      .then((value) => {
        if (value !== undefined) {
          setChanges((count) => count + 1);
        }
      });
  }, []);
  const restore = useCallback(
    (row: T): void => {
      done(() => latest.current.restore(row), t("shell.deleted.restored"));
    },
    [done, t],
  );
  const purge = useCallback(
    (row: T): void => {
      ask(
        {
          title: t("shell.deleted.purge.title"),
          detail: t("shell.deleted.purge.detail"),
          confirmLabel: t("shell.deleted.purge.confirm"),
          cancelLabel: t("shell.record.cancel"),
          destructive: true,
        },
        () => {
          done(() => latest.current.purge(row), t("shell.deleted.purged"));
        },
      );
    },
    [ask, done, t],
  );
  const columns = useMemo<readonly GridColumn<T>[]>(
    () => [
      {
        id: "deletedAt",
        header: t("shell.deleted.at"),
        cell: (row) => dateTime((row as Readonly<Record<string, unknown>>)[deletedAt] as string | undefined),
        hideable: false,
      },
      {
        id: "deletedActions",
        header: t("shell.deleted.actions"),
        cell: (row) => (
          <Inline gap="sm" wrap>
            {canRestore ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  restore(row);
                }}
              >
                {t("shell.deleted.restore")}
              </Button>
            ) : null}
            {canPurge ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  purge(row);
                }}
              >
                {t("shell.deleted.purge")}
              </Button>
            ) : null}
          </Inline>
        ),
        hideable: false,
      },
    ],
    [canRestore, canPurge, deletedAt, dateTime, purge, restore, t],
  );
  return { columns, dialog: asking, changes };
}

/**
 * Looks for a deleted record by its id in the deleted list, page after page, for as many pages as `maxPages` (the API cannot filter the deleted list by id). `loadPage` reads one page of `filter[deleted]=true`. Answers the row,
 * or undefined when the record is not among the pages read (it was never there, was purged, or the caller may not see it).
 */
export async function findDeleted<T extends { readonly id: string }>(
  id: string,
  loadPage: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>,
  signal: AbortSignal,
  maxPages = 10,
): Promise<T | undefined> {
  let cursor: string | undefined;
  for (let read = 0; read < maxPages; read += 1) {
    const page = await loadPage(cursor, signal);
    const found = page.items.find((item) => item.id === id);
    if (found !== undefined) {
      return found;
    }
    if (page.nextCursor === undefined || page.nextCursor === null || page.nextCursor === "") {
      return undefined;
    }
    cursor = page.nextCursor;
  }
  return undefined;
}

/** What `DeletedRecordNotice` needs. */
export interface DeletedRecordNoticeProps {
  /** The `404` the read of the record answered: shown as it is when the record is not a deleted one the caller may see. */
  readonly problem: Problem;
  readonly access: SoftDeleteAccess;
  /** Looks for the record among the deleted ones (`findDeleted` over the deleted list); undefined when it is not there. */
  readonly find: (
    signal: AbortSignal,
  ) => Promise<{ readonly deletedAt?: string | null | undefined } | undefined>;
  readonly restore: () => Promise<unknown>;
  readonly purge: () => Promise<unknown>;
  /** After a restore: the page reads the record again and its list. */
  readonly onRestored: () => void;
  /** After a purge: the page closes the record and reads its list again. */
  readonly onPurged: () => void;
}

/**
 * What a record that is opened by its address shows when it is deleted (`notFound` of `RecordSection`): for a caller who may restore or purge, a notice with _Restore_ and _Purge_, for anyone else, or for a record that is not
 * among the deleted ones, the plain not found. The API answers `404` for a deleted record whoever asks, so the notice looks for it in the deleted list.
 */
export function DeletedRecordNotice(props: DeletedRecordNoticeProps): ReactNode {
  const t = useT();
  const dateTime = useDateTime();
  const [ask, asking] = useAsk();
  const change = useChange();
  const { access, find } = props;
  // The latest `find` is read through a ref: an inline function in the caller's `notFound` is new on every render and must not read the deleted list again each time.
  const latestFind = useRef(find);
  latestFind.current = find;
  const lookup = useCallback(
    (signal: AbortSignal) => (access.canSeeDeleted ? latestFind.current(signal) : Promise.resolve(undefined)),
    [access.canSeeDeleted],
  );
  const { result } = useResource(lookup, [lookup]);
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed" || result.value === undefined) {
    return <ProblemAlert problem={props.problem} />;
  }
  const deletedAt = result.value.deletedAt;
  const act = (call: () => Promise<unknown>, success: string, then: () => void): void => {
    void change
      .run(() => call().then(() => true as const), { success, failure: "toast" })
      .then((value) => {
        if (value !== undefined) {
          then();
        }
      });
  };
  return (
    <Stack>
      <Alert>
        <AlertTitle>{t("shell.deleted.banner.title")}</AlertTitle>
        <AlertDescription>
          {deletedAt === undefined || deletedAt === null || deletedAt === ""
            ? t("shell.deleted.banner.detail")
            : t("shell.deleted.banner.detailAt", { date: dateTime(deletedAt) })}{" "}
          {access.canRestore ? t("shell.deleted.banner.hint") : null}
        </AlertDescription>
        <AlertActions>
          {access.canRestore ? (
            <Button
              variant="outline"
              size="sm"
              disabled={change.pending}
              onClick={() => {
                act(props.restore, t("shell.deleted.restored"), props.onRestored);
              }}
            >
              {t("shell.deleted.restore")}
            </Button>
          ) : null}
          {access.canPurge ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={change.pending}
              onClick={() => {
                ask(
                  {
                    title: t("shell.deleted.purge.title"),
                    detail: t("shell.deleted.purge.detail"),
                    confirmLabel: t("shell.deleted.purge.confirm"),
                    cancelLabel: t("shell.record.cancel"),
                    destructive: true,
                  },
                  () => {
                    act(props.purge, t("shell.deleted.purged"), props.onPurged);
                  },
                );
              }}
            >
              {t("shell.deleted.purge")}
            </Button>
          ) : null}
        </AlertActions>
      </Alert>
      {asking}
    </Stack>
  );
}
