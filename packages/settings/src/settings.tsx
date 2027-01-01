import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import { ProblemAlert, useAsk, useCulture, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { FormActions } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Code,
  Dialog,
  EmptyState,
  FormField,
  Input,
  Page,
  RowActions,
  Section,
  Select,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { moduleOf, settingsApi, valueOf, valueTypes } from "./types.ts";
import type { Setting, SettingScope, SettingsApi } from "./types.ts";

/** Whether a value is absent: a backend may leave out a property that is null. */
function none(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

function useMoment(): (iso: string | null | undefined) => string {
  const culture = useCulture();
  return useMemo(
    () => (iso: string | null | undefined) => {
      if (none(iso) || iso === "") {
        return "";
      }
      const parsed = new Date(iso);
      if (Number.isNaN(parsed.getTime())) {
        return iso;
      }
      try {
        return new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeStyle: "short" }).format(parsed);
      } catch {
        return iso;
      }
    },
    [culture],
  );
}

const isSecret = (setting: Setting): boolean => setting.valueType === "secret";

/** The tenant's settings, for `/settings`. */
export function TenantSettingsPage(): ReactNode {
  return <SettingsPage scope="tenant" />;
}

/** The deployment's (global) settings, for host operators, for `/host-settings`. */
export function HostSettingsPage(): ReactNode {
  return <SettingsPage scope="host" />;
}

/**
 * The settings of a scope, grouped by module: the value that applies (and whether it is set here or comes from the next level), changed in a dialog, cleared after a question. A secret setting shows only whether it is
 * set and when it was changed: there is no value to show, and the dialog that replaces it starts empty every time and keeps what was typed only while it is open.
 */
export function SettingsPage(props: { readonly scope: SettingScope }): ReactNode {
  const t = useT();
  const client = useClient();
  const api = useMemo(() => settingsApi(client, props.scope), [client, props.scope]);
  const { result, reload } = useResource((signal) => api.list(signal), [api]);
  const [editing, setEditing] = useState<Setting | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const settings = result.state === "done" ? result.value.items : [];
  const groups = useMemo(() => {
    const byModule = new Map<string, Setting[]>();
    for (const setting of settings) {
      const module = moduleOf(setting.name);
      byModule.set(module, [...(byModule.get(module) ?? []), setting]);
    }
    return [...byModule.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [settings]);
  return (
    <Page
      title={t(`settings.title.${props.scope}`)}
      detail={
        <Dialog
          open={editing !== undefined}
          dismissible={!busy}
          title={editing === undefined ? "" : t("settings.edit.title", { name: editing.name })}
          onClose={() => {
            setEditing(undefined);
          }}
        >
          {editing === undefined ? null : (
            <SettingForm
              key={editing.name}
              api={api}
              setting={editing}
              onPending={setBusy}
              onSaved={() => {
                setEditing(undefined);
                reload();
              }}
              onCancel={() => {
                setEditing(undefined);
              }}
            />
          )}
        </Dialog>
      }
    >
      <Text size="base" tone="muted">
        {t(`settings.help.${props.scope}`)}
      </Text>
      {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
      {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
      {result.state === "done" &&
      result.value.nextCursor !== null &&
      result.value.nextCursor !== undefined ? (
        <Text size="base" tone="muted">
          {t("settings.more")}
        </Text>
      ) : null}
      {result.state === "done" && settings.length === 0 ? (
        <EmptyState>{t("settings.none")}</EmptyState>
      ) : null}
      {groups.map(([module, items]) => (
        <Section key={module} title={module}>
          <Table aria-label={module}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings.field.name")}</TableHead>
                <TableHead>{t("settings.field.type")}</TableHead>
                <TableHead>{t("settings.field.value")}</TableHead>
                <TableHead>{t("settings.field.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((setting) => (
                <SettingRow
                  key={setting.name}
                  api={api}
                  setting={setting}
                  onEdit={() => {
                    setEditing(setting);
                  }}
                  onChanged={reload}
                />
              ))}
            </TableBody>
          </Table>
        </Section>
      ))}
    </Page>
  );
}

function TypeLabel(props: { readonly valueType: string }): ReactNode {
  const t = useT();
  return (
    <>
      {(valueTypes as readonly string[]).includes(props.valueType)
        ? t(`settings.type.${props.valueType}`)
        : props.valueType}
    </>
  );
}

/** The value that applies, as text: a yes or no for a boolean, the text or the number as they are. */
function Value(props: { readonly setting: Setting }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const { setting } = props;
  if (isSecret(setting)) {
    return setting.isSet ? (
      <Stack direction="horizontal" gap="xs" align="center" wrap>
        <Badge variant="success">{t("settings.secret.set")}</Badge>
        {none(setting.updatedAt) ? null : (
          <Text as="span" size="sm" tone="muted">
            {t("settings.secret.changed", { at: moment(setting.updatedAt) })}
          </Text>
        )}
      </Stack>
    ) : (
      <Badge variant="outline">{t("settings.secret.notSet")}</Badge>
    );
  }
  const value: unknown = (setting as { value?: unknown }).value;
  const text =
    none(value) || value === ""
      ? t("settings.value.empty")
      : typeof value === "boolean"
        ? t(value ? "settings.value.true" : "settings.value.false")
        : typeof value === "string"
          ? value
          : JSON.stringify(value);
  return (
    <Stack direction="horizontal" gap="xs" align="center" wrap>
      <Text as="span">{text}</Text>
      {setting.isSet ? null : (
        <Text as="span" size="sm" tone="muted">
          {t("settings.value.inherited")}
        </Text>
      )}
      {setting.scope === "user" ? (
        <Text as="span" size="sm" tone="muted">
          {t("settings.value.userDefault")}
        </Text>
      ) : null}
    </Stack>
  );
}

function SettingRow(props: {
  readonly api: SettingsApi;
  readonly setting: Setting;
  readonly onEdit: () => void;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const [ask, asking] = useAsk();
  const { setting } = props;
  return (
    <TableRow>
      <TableCell>
        <Stack gap="xs">
          <Code size="sm">{setting.name}</Code>
          {setting.name === "Localization.ContentLanguages" ? (
            <Text size="sm" tone="muted">
              {t("settings.contentLanguages.note")}
            </Text>
          ) : null}
        </Stack>
      </TableCell>
      <TableCell>
        <TypeLabel valueType={setting.valueType} />
      </TableCell>
      <TableCell>
        <Stack gap="xs">
          <Value setting={setting} />
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        </Stack>
      </TableCell>
      <TableCell actions>
        <Allowed permission={props.api.manage}>
          {asking}
          <RowActions>
            <Button
              size="sm"
              variant="outline"
              aria-label={t(
                // The name a screen reader hears starts with the visible text (WCAG 2.5.3): Set, Replace or Change.
                isSecret(setting)
                  ? setting.isSet
                    ? "settings.action.replace.named"
                    : "settings.action.set.named"
                  : "settings.action.change.named",
                {
                  name: setting.name,
                },
              )}
              onClick={props.onEdit}
            >
              {t(
                isSecret(setting)
                  ? setting.isSet
                    ? "settings.action.replace"
                    : "settings.action.set"
                  : "settings.action.change",
              )}
            </Button>
            {setting.isSet ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={change.pending}
                aria-label={t("settings.action.clear.named", { name: setting.name })}
                onClick={() => {
                  ask(
                    {
                      title: t("settings.clear.title", { name: setting.name }),
                      detail: t(isSecret(setting) ? "settings.clear.secret" : "settings.clear.detail"),
                      confirmLabel: t("settings.action.clear"),
                      cancelLabel: t("settings.cancel"),
                    },
                    () => {
                      void change
                        .run(() => props.api.clear(setting.name), { success: t("settings.cleared") })
                        .then((done) => {
                          if (done !== undefined) {
                            props.onChanged();
                          }
                        });
                    },
                  );
                }}
              >
                {t("settings.action.clear")}
              </Button>
            ) : null}
          </RowActions>
        </Allowed>
      </TableCell>
    </TableRow>
  );
}

/** The form of one value. For a secret the field is a password field that starts empty and is never filled from the backend; what was typed lives only in this form, which is unmounted when the dialog closes. */
function SettingForm(props: {
  readonly api: SettingsApi;
  readonly setting: Setting;
  readonly onPending: (pending: boolean) => void;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const { setting, onPending } = props;
  const secret = isSecret(setting);
  const current: unknown = (setting as { value?: unknown }).value;
  const [typed, setTyped] = useState(() =>
    secret
      ? ""
      : none(current)
        ? setting.valueType === "boolean"
          ? "false"
          : ""
        : typeof current === "string"
          ? current
          : JSON.stringify(current),
  );
  const [emptySecret, setEmptySecret] = useState(false);
  const id = "setting-value";
  const fieldError = emptySecret ? t("settings.secret.empty") : change.fields.value;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // An empty secret is never sent: clearing is its own action, and an empty value is refused by the backend anyway.
        if (secret && typed.trim() === "") {
          setEmptySecret(true);
          return;
        }
        onPending(true);
        void change
          .run(() => props.api.set(setting.name, valueOf(setting.valueType, typed)), {
            success: t("settings.saved"),
          })
          .then((saved) => {
            onPending(false);
            if (saved !== undefined) {
              setTyped("");
              props.onSaved();
            }
          });
      }}
    >
      <Stack>
        <Text size="base" tone="muted">
          {t(secret ? "settings.secret.help" : "settings.edit.help")}
        </Text>
        <FormField
          htmlFor={id}
          label={t(secret ? "settings.field.newSecret" : "settings.field.value")}
          error={fieldError}
        >
          {setting.valueType === "boolean" ? (
            <Select
              id={id}
              value={typed}
              disabled={change.pending}
              aria-invalid={fieldError === undefined ? undefined : true}
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            >
              <option value="true">{t("settings.value.true")}</option>
              <option value="false">{t("settings.value.false")}</option>
            </Select>
          ) : (
            <Input
              id={id}
              type={secret ? "password" : "text"}
              autoComplete={secret ? "new-password" : "off"}
              spellCheck={false}
              inputMode={
                setting.valueType === "integer" || setting.valueType === "number" ? "decimal" : undefined
              }
              value={typed}
              disabled={change.pending}
              aria-invalid={fieldError === undefined ? undefined : true}
              onChange={(event) => {
                setTyped(event.target.value);
                setEmptySecret(false);
              }}
            />
          )}
        </FormField>
        {change.problem === undefined || change.fields.value !== undefined ? null : (
          <ProblemAlert problem={change.problem} />
        )}
        <FormActions>
          <Button variant="outline" disabled={change.pending} onClick={props.onCancel}>
            {t("settings.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending}>
            {t("settings.save")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}
