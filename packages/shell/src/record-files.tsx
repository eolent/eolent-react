import type { Problem } from "@eolent/api-client";
import {
  Button,
  EmptyState,
  Inline,
  Input,
  Link,
  LoadMore,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@eolent/ui";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { useAsk } from "./ask.tsx";
import { problemOf, useList } from "./data.tsx";
import type { Page } from "./data.tsx";
import { useCulture, useDateTime, useT } from "./i18n.tsx";
import { ProblemAlert } from "./problem.tsx";
import { saveFile } from "./save-file.ts";
import { useToast, useToastsShown } from "./toast.tsx";

/** A file of a record as the API lists it (hub `spec/files.md`). */
export interface RecordFile {
  readonly id: string;
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
  readonly createdAt: string;
  /** Who added it, by name, when the backend knows. */
  readonly createdByName?: string | null | undefined;
  /** The address of the published copy of a picture (hub `spec/files.md` section 8), when it is published. */
  readonly publicUrl?: string | null | undefined;
}

/** The props of `RecordFiles`. */
export interface RecordFilesProps {
  /** One page of the record's files, from the cursor of the page before it. */
  readonly list: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<RecordFile>>;
  /** Reads a file's bytes (`client.download`); the section offers them for saving under the name the backend gave, or else the file's own. */
  readonly download: (
    file: RecordFile,
    signal: AbortSignal,
  ) => Promise<{ readonly blob: Blob; readonly name?: string | undefined }>;
  /**
   * Sends one file (`client.upload`) and reports how far it has got. Left out for a person who may not add files: there is then no way to choose one. Files are sent one after the other, and
   * the section shows each with its progress and a way to cancel it.
   */
  readonly upload?: (
    file: File,
    progress: (loaded: number, total: number) => void,
    signal: AbortSignal,
  ) => Promise<unknown>;
  /** Removes a file. Left out for a person who may not: there is then no _Remove_. The section asks before it calls this. */
  readonly remove?: (file: RecordFile) => Promise<unknown>;
  /**
   * Publishes a copy of a picture at an address that opens without sign-in (`PUT .../files/{fileId}/public-image`). Left out for a person who may not, or when the entity has no public pictures.
   * The section offers it for JPEG and PNG files and asks first.
   */
  readonly publish?: (file: RecordFile) => Promise<unknown>;
  /** Takes a public address back (`DELETE .../public-image`). Left out for a person who may not: the address is then shown, without _Take back_. */
  readonly unpublish?: (file: RecordFile) => Promise<unknown>;
  /** The `accept` of the file chooser (`.pdf,image/*`), when the record takes only some kinds; the backend decides what it accepts. */
  readonly accept?: string;
  /** Called after a file was added or removed (a record page that shows a count reloads it). */
  readonly onChanged?: () => void;
}

interface Sending {
  readonly key: number;
  readonly name: string;
  readonly percent: number;
  readonly problem: Problem | undefined;
}

/** The published copy is linked only at an address of the web: a relative one, or http and https, never one a click would run. */
function isLinkable(address: string): boolean {
  try {
    const { protocol } = new URL(address, window.location.href);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

const units = ["B", "KB", "MB", "GB"] as const;

/** `1.5 MB`: a size in the unit that reads best, in the reader's number format. */
function sizeOf(bytes: number, culture: string): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = new Intl.NumberFormat(culture, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value);
  return `${shown} ${units[unit] ?? "B"}`;
}

/**
 * The files of a record (plan `docs/plans/record-page.md`, hub `spec/files.md`): a table of its files with _Download_ and, for whoever may change the record, _Remove_ (after a question) and
 * a chooser to add files that sends them one after the other with a progress text and _Cancel_. It is a related part of a `RecordSection`, and it knows no path: the page gives it the four calls,
 * typed from its own description. Who may add or remove is told by leaving `upload` and `remove` out.
 */
export function RecordFiles(props: RecordFilesProps): ReactNode {
  const t = useT();
  const culture = useCulture();
  const dateTime = useDateTime();
  const toasts = useToast();
  const toastsShown = useToastsShown();
  const [ask, askDialog] = useAsk();
  // The calls of the latest render are the ones that run: a page builds them afresh each time, and a new function must not reload the list.
  const latest = useRef(props);
  latest.current = props;
  const list = useList<RecordFile>((cursor, signal) => latest.current.list(cursor, signal), []);
  const [sending, setSending] = useState<readonly Sending[]>([]);
  const [busy, setBusy] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const controllers = useRef(new Map<number, AbortController>());
  const counter = useRef(0);
  const chooser = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const running = controllers.current;
    return () => {
      mounted.current = false;
      for (const controller of running.values()) {
        controller.abort();
      }
    };
  }, []);

  const fail = (failure: Problem): void => {
    if (toastsShown) {
      toasts.problem(failure);
    } else {
      setProblem(failure);
    }
  };

  const addAll = async (files: readonly File[]): Promise<void> => {
    const upload = latest.current.upload;
    if (upload === undefined) {
      return;
    }
    let added = 0;
    for (const file of files) {
      counter.current += 1;
      const key = counter.current;
      const controller = new AbortController();
      controllers.current.set(key, controller);
      const update = (change: (item: Sending) => Sending): void => {
        if (mounted.current) {
          setSending((all) => all.map((item) => (item.key === key ? change(item) : item)));
        }
      };
      setSending((all) => [...all, { key, name: file.name, percent: 0, problem: undefined }]);
      try {
        await upload(
          file,
          (loaded, total) => {
            update((item) => ({
              ...item,
              percent: total === 0 ? 0 : Math.min(100, Math.floor((loaded / total) * 100)),
            }));
          },
          controller.signal,
        );
        added += 1;
        toasts.notify(t("shell.files.added", { name: file.name }), "success");
        if (mounted.current) {
          setSending((all) => all.filter((item) => item.key !== key));
        }
      } catch (error) {
        if (controller.signal.aborted) {
          if (mounted.current) {
            setSending((all) => all.filter((item) => item.key !== key));
          }
        } else {
          update((item) => ({ ...item, problem: problemOf(error) }));
        }
      } finally {
        controllers.current.delete(key);
      }
    }
    if (added > 0 && mounted.current) {
      list.reload();
      latest.current.onChanged?.();
    }
  };

  const choose = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = [...(event.target.files ?? [])];
    // Cleared so that choosing the same file again is a change.
    event.target.value = "";
    if (files.length > 0) {
      void addAll(files);
    }
  };

  const open = async (file: RecordFile): Promise<void> => {
    if (busy !== undefined) {
      return;
    }
    setBusy(file.id);
    setProblem(undefined);
    try {
      const got = await latest.current.download(file, new AbortController().signal);
      saveFile(got.blob, got.name ?? file.name);
    } catch (error) {
      fail(problemOf(error));
    } finally {
      if (mounted.current) {
        setBusy(undefined);
      }
    }
  };

  const take = async (file: RecordFile): Promise<void> => {
    const remove = latest.current.remove;
    if (remove === undefined) {
      return;
    }
    setBusy(file.id);
    setProblem(undefined);
    try {
      await remove(file);
      toasts.notify(t("shell.files.removed", { name: file.name }), "success");
      list.reload();
      latest.current.onChanged?.();
    } catch (error) {
      fail(problemOf(error));
    } finally {
      if (mounted.current) {
        setBusy(undefined);
      }
    }
  };

  const share = async (
    file: RecordFile,
    call: ((file: RecordFile) => Promise<unknown>) | undefined,
    done: string,
  ): Promise<void> => {
    if (call === undefined) {
      return;
    }
    setBusy(file.id);
    setProblem(undefined);
    try {
      await call(file);
      toasts.notify(t(done, { name: file.name }), "success");
      list.reload();
      latest.current.onChanged?.();
    } catch (error) {
      fail(problemOf(error));
    } finally {
      if (mounted.current) {
        setBusy(undefined);
      }
    }
  };

  // The column is there only where there is something in it.
  const publishing = props.publish !== undefined || list.items.some((file) => Boolean(file.publicUrl));
  const columns = 4 + (publishing ? 1 : 0) + (props.remove === undefined ? 0 : 1);
  return (
    <Stack gap="md">
      {props.upload !== undefined && (
        <Inline gap="md" wrap>
          <Input
            ref={chooser}
            type="file"
            multiple
            aria-label={t("shell.files.add")}
            {...(props.accept === undefined ? {} : { accept: props.accept })}
            onChange={choose}
          />
        </Inline>
      )}
      {sending.map((item) => (
        <Stack key={item.key} gap="sm">
          {item.problem === undefined ? (
            <Inline gap="md" wrap>
              <Text as="span" size="sm" tone="muted" role="status">
                {t("shell.files.sending", { name: item.name, percent: item.percent })}
              </Text>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  controllers.current.get(item.key)?.abort();
                }}
              >
                {t("shell.files.cancel")}
              </Button>
            </Inline>
          ) : (
            <>
              <Text as="span" size="sm" role="status">
                {t("shell.files.failed", { name: item.name })}
              </Text>
              <ProblemAlert problem={item.problem} />
              <Inline>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSending((all) => all.filter((other) => other.key !== item.key));
                  }}
                >
                  {t("shell.files.dismiss")}
                </Button>
              </Inline>
            </>
          )}
        </Stack>
      ))}
      {problem !== undefined && <ProblemAlert problem={problem} />}
      {list.problem !== undefined && <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      {list.items.length === 0 && !list.loading && list.problem === undefined ? (
        <EmptyState>{t("shell.files.empty")}</EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("shell.files.name")}</TableHead>
              <TableHead>{t("shell.files.size")}</TableHead>
              <TableHead>{t("shell.files.addedOn")}</TableHead>
              <TableHead>{t("shell.files.by")}</TableHead>
              {publishing && <TableHead>{t("shell.files.public")}</TableHead>}
              {props.remove !== undefined && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((file) => (
              <TableRow key={file.id}>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy !== undefined}
                    aria-label={t("shell.files.downloadLabel", { name: file.name })}
                    onClick={() => void open(file)}
                  >
                    {file.name}
                  </Button>
                </TableCell>
                <TableCell>{sizeOf(file.size, culture)}</TableCell>
                <TableCell>{dateTime(file.createdAt)}</TableCell>
                <TableCell>{file.createdByName ?? ""}</TableCell>
                {publishing && (
                  <TableCell>
                    {file.publicUrl ? (
                      <Inline gap="sm" wrap>
                        {isLinkable(file.publicUrl) ? (
                          <Link
                            href={file.publicUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t("shell.files.publicAddressLabel", { name: file.name })}
                          >
                            {t("shell.files.publicAddress")}
                          </Link>
                        ) : (
                          file.publicUrl
                        )}
                        {props.unpublish !== undefined && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy !== undefined}
                            aria-label={t("shell.files.unpublishLabel", { name: file.name })}
                            onClick={() => {
                              ask(
                                {
                                  title: t("shell.files.unpublishTitle", { name: file.name }),
                                  detail: t("shell.files.unpublishDetail"),
                                  confirmLabel: t("shell.files.unpublish"),
                                  cancelLabel: t("shell.record.cancel"),
                                  destructive: true,
                                },
                                () => void share(file, latest.current.unpublish, "shell.files.unpublished"),
                              );
                            }}
                          >
                            {t("shell.files.unpublish")}
                          </Button>
                        )}
                      </Inline>
                    ) : (
                      props.publish !== undefined &&
                      (file.contentType === "image/jpeg" || file.contentType === "image/png") && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy !== undefined}
                          aria-label={t("shell.files.publishLabel", { name: file.name })}
                          onClick={() => {
                            ask(
                              {
                                title: t("shell.files.publishTitle", { name: file.name }),
                                detail: t("shell.files.publishDetail"),
                                confirmLabel: t("shell.files.publish"),
                                cancelLabel: t("shell.record.cancel"),
                              },
                              () => void share(file, latest.current.publish, "shell.files.published"),
                            );
                          }}
                        >
                          {t("shell.files.publish")}
                        </Button>
                      )
                    )}
                  </TableCell>
                )}
                {props.remove !== undefined && (
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy !== undefined}
                      aria-label={t("shell.files.removeLabel", { name: file.name })}
                      onClick={() => {
                        ask(
                          {
                            title: t("shell.files.removeTitle", { name: file.name }),
                            detail: t("shell.files.removeDetail"),
                            confirmLabel: t("shell.files.remove"),
                            cancelLabel: t("shell.record.cancel"),
                            destructive: true,
                          },
                          () => void take(file),
                        );
                      }}
                    >
                      {t("shell.files.remove")}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {list.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns}>{t("shell.loading")}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}
      <LoadMore
        hasMore={list.hasMore}
        loading={list.loading}
        onMore={list.more}
        label={t("shell.list.more")}
        loadingLabel={t("shell.loading")}
      />
      {askDialog}
    </Stack>
  );
}
