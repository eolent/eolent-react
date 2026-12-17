import { Button, Inline, Input, Stack, Text } from "@eolent/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { problemOf } from "./data.tsx";
import { useT } from "./i18n.tsx";
import { useToast } from "./toast.tsx";

/** What `useFilesAtCreation` gives the create form. */
export interface FilesAtCreation {
  /** The files chosen so far; nothing is sent until the record is saved. */
  readonly files: readonly File[];
  readonly setFiles: (files: readonly File[]) => void;
  /** Stops the file being sent and the ones after it; the record stays and the notice names every file that was not added. */
  readonly cancel: () => void;
  /** True while the files are being sent: the form keeps its buttons off so the record is not created twice. */
  readonly sending: boolean;
  /**
   * Sends the chosen files to the record just created, one after the other, and tells the person which ones were not added (the record stays; they add those from its page). Resolves when all were tried, and
   * never rejects: a refused file is a notice, not a failed create. It resolves `false` when the form was closed while the files were on their way: the page must then not move to the new record.
   */
  readonly send: (add: (file: File, signal: AbortSignal) => Promise<unknown>) => Promise<boolean>;
}

/**
 * Files while a record is being created (plan `FILE-ATTACHMENTS-PLAN.md`, decision FA4): the record is saved first and the files follow. If a file fails, the record stays and a notice names the files to add again.
 */
export function useFilesAtCreation(): FilesAtCreation {
  const t = useT();
  const toasts = useToast();
  const [files, setFiles] = useState<readonly File[]>([]);
  const [sending, setSending] = useState(false);
  const latest = useRef({ t, toasts });
  latest.current = { t, toasts };
  const running = useRef<AbortController | undefined>(undefined);
  const cancelled = useRef(false);
  const mounted = useRef(true);
  // Read through a function: the value changes while an upload is awaited, which a flow analysis of one function cannot see.
  const stopped = (): boolean => cancelled.current;
  const cancel = useCallback((): void => {
    cancelled.current = true;
    running.current?.abort();
  }, []);
  // A form that is closed while files are on their way stops them: nothing is sent behind the person's back.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancel();
    };
  }, [cancel]);
  const send = useCallback(
    async (add: (file: File, signal: AbortSignal) => Promise<unknown>): Promise<boolean> => {
      const refused: string[] = [];
      let last: unknown;
      cancelled.current = false;
      setSending(true);
      for (const file of files) {
        if (stopped()) {
          refused.push(file.name);
          continue;
        }
        const controller = new AbortController();
        running.current = controller;
        try {
          await add(file, controller.signal);
        } catch (error) {
          refused.push(file.name);
          // A file the person stopped is only named; a refusal is also explained.
          if (!controller.signal.aborted) {
            last = error;
          }
        }
      }
      running.current = undefined;
      setSending(false);
      if (refused.length > 0) {
        latest.current.toasts.notify(
          latest.current.t("shell.files.createdWithout", { names: refused.join(", ") }),
          "info",
        );
        if (last !== undefined) {
          latest.current.toasts.problem(problemOf(last));
        }
      }
      return mounted.current;
    },
    [files],
  );
  return { files, setFiles, sending, cancel, send };
}

/** The chooser of the create form: the files to add after the record is saved, each with _Remove_. */
export function FilesToAdd(props: {
  readonly files: readonly File[];
  readonly onChange: (files: readonly File[]) => void;
  readonly accept?: string;
  readonly disabled?: boolean;
  /** True while the files are being sent: the chooser is off and _Cancel_ shows. */
  readonly sending?: boolean;
  readonly onCancel?: () => void;
}): ReactNode {
  const t = useT();
  const choose = (event: ChangeEvent<HTMLInputElement>): void => {
    const chosen = [...(event.target.files ?? [])];
    // Cleared so that choosing the same file again is a change.
    event.target.value = "";
    if (chosen.length > 0) {
      props.onChange([...props.files, ...chosen]);
    }
  };
  return (
    <Stack gap="sm">
      <Text as="span" size="sm" tone="muted">
        {t("shell.files.atCreation")}
      </Text>
      <Input
        type="file"
        multiple
        aria-label={t("shell.files.add")}
        {...(props.accept === undefined ? {} : { accept: props.accept })}
        disabled={props.disabled === true}
        onChange={choose}
      />
      {props.sending === true && (
        <Inline gap="md" wrap>
          <Text as="span" size="sm" tone="muted" role="status">
            {t("shell.files.sendingAtCreation")}
          </Text>
          {props.onCancel !== undefined && (
            <Button variant="outline" size="sm" onClick={props.onCancel}>
              {t("shell.files.cancel")}
            </Button>
          )}
        </Inline>
      )}
      {props.files.map((file, index) => (
        <Inline key={`${file.name}-${String(index)}`} gap="md" wrap>
          <Text as="span" size="sm">
            {file.name}
          </Text>
          <Button
            variant="outline"
            size="sm"
            disabled={props.disabled === true}
            aria-label={t("shell.files.removeChosenLabel", { name: file.name })}
            onClick={() => {
              props.onChange(props.files.filter((_, at) => at !== index));
            }}
          >
            {t("shell.files.remove")}
          </Button>
        </Inline>
      ))}
    </Stack>
  );
}
