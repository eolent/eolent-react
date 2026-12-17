import { Button, Inline, Input, Stack, Text } from "@eolent/ui";
import { useCallback, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { problemOf } from "./data.tsx";
import { useT } from "./i18n.tsx";
import { useToast } from "./toast.tsx";

/** What `useFilesAtCreation` gives the create form. */
export interface FilesAtCreation {
  /** The files chosen so far; nothing is sent until the record is saved. */
  readonly files: readonly File[];
  readonly setFiles: (files: readonly File[]) => void;
  /** True while the files are being sent: the form keeps its buttons off so the record is not created twice. */
  readonly sending: boolean;
  /**
   * Sends the chosen files to the record just created, one after the other, and tells the person which ones were not added (the record stays; they add those from its page). Resolves when all were tried, and
   * never rejects: a refused file is a notice, not a failed create.
   */
  readonly send: (add: (file: File, signal: AbortSignal) => Promise<unknown>) => Promise<void>;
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
  const send = useCallback(
    async (add: (file: File, signal: AbortSignal) => Promise<unknown>): Promise<void> => {
      const refused: string[] = [];
      let last: unknown;
      setSending(true);
      for (const file of files) {
        try {
          await add(file, new AbortController().signal);
        } catch (error) {
          refused.push(file.name);
          last = error;
        }
      }
      setSending(false);
      if (refused.length > 0) {
        latest.current.toasts.notify(
          latest.current.t("shell.files.createdWithout", { names: refused.join(", ") }),
          "info",
        );
        latest.current.toasts.problem(problemOf(last));
      }
      // `files` is the list of this render: the form that is closed after a create does not send twice.
    },
    [files],
  );
  return { files, setFiles, sending, send };
}

/** The chooser of the create form: the files to add after the record is saved, each with _Remove_. */
export function FilesToAdd(props: {
  readonly files: readonly File[];
  readonly onChange: (files: readonly File[]) => void;
  readonly accept?: string;
  readonly disabled?: boolean;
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
