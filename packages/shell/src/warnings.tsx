import { setWarningHandler } from "@eolent/api-client";
import type { Problem, Warning } from "@eolent/api-client";
import { ConfirmDialog, Stack, Text } from "@eolent/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useT } from "./i18n.tsx";

interface Asked {
  readonly warnings: readonly Warning[];
  readonly answer: (confirmed: boolean) => void;
}

/**
 * The question about the warnings of a request (hub spec/warnings.md), mounted by the shell: it is the handler of the API client (`setWarningHandler`), so every form, delete and action of the application asks
 * without code of its own. One question at a time; the next waits.
 */
export function WarningsQuestion(): ReactNode {
  const t = useT();
  const [asked, setAsked] = useState<readonly Asked[]>([]);
  // What is still unanswered when the shell goes away is answered with no.
  const open = useRef(new Set<Asked>());
  useEffect(() => {
    const unanswered = open.current;
    const release = setWarningHandler(
      (warnings) =>
        new Promise<boolean>((resolve) => {
          const question: Asked = {
            warnings,
            answer: (confirmed) => {
              unanswered.delete(question);
              setAsked((previous) => previous.filter((other) => other !== question));
              resolve(confirmed);
            },
          };
          unanswered.add(question);
          setAsked((previous) => [...previous, question]);
        }),
    );
    return () => {
      release();
      for (const question of unanswered) {
        question.answer(false);
      }
    };
  }, []);
  const question = asked[0];
  return (
    <ConfirmDialog
      open={question !== undefined}
      title={t("shell.warnings.title")}
      confirmLabel={t("shell.warnings.confirm")}
      cancelLabel={t("shell.record.cancel")}
      onConfirm={() => {
        question?.answer(true);
      }}
      onCancel={() => {
        question?.answer(false);
      }}
    >
      <Stack>
        {(question?.warnings ?? []).map((warning) => (
          <Text key={warning.confirm} size="base">
            {warning.detail ?? t("shell.warnings.unnamed")}
          </Text>
        ))}
      </Stack>
    </ConfirmDialog>
  );
}

/** Whether a form with these fields shows the message of this field or of a part of one (`addresses/0/city`). */
export function shownByField(field: string, shown: readonly string[]): boolean {
  return shown.some((name) => field === name || field.startsWith(`${name}/`));
}

/**
 * The messages of the items of a refusal, each once: all of them, or only those that no field of a form shows. With `shown` (the fields the form renders), an item of another field is one that no field shows; without it,
 * every item that names a field is taken as shown.
 */
export function itemDetails(
  problem: Problem,
  which: "all" | "withoutField",
  shown?: readonly string[],
): readonly string[] {
  if (problem.code !== "Eolent.Validation") {
    return [];
  }
  const items = (problem.errors ?? []) as readonly {
    readonly detail?: string;
    readonly pointer?: string;
    readonly parameter?: string;
  }[];
  return [
    ...new Set(
      items.flatMap((item) =>
        item.detail === undefined || (which === "withoutField" && atField(item, shown)) ? [] : [item.detail],
      ),
    ),
  ];
}

function atField(
  item: { readonly pointer?: string; readonly parameter?: string },
  shown: readonly string[] | undefined,
): boolean {
  const field = item.pointer === undefined ? item.parameter : item.pointer.replace(/^\//, "");
  return field !== undefined && (shown === undefined || shownByField(field, shown));
}
