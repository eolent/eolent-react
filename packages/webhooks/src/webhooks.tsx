import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  ProblemAlert,
  RecordLink,
  useAsk,
  useCulture,
  useSelectedRecord,
  useT,
  useToast,
  useUnsavedChanges,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import { FormActions, StaleNotice } from "@eolent/shell/forms";
import {
  ActionRow,
  Badge,
  Button,
  Choice,
  Code,
  Detail,
  DetailList,
  Dialog,
  EmptyState,
  FormField,
  Heading,
  Input,
  LoadMore,
  Page,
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
  Textarea,
  Toolbar,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import {
  deliveryStatusAliases,
  deliveryStatuses,
  eventTypesOf,
  transientDeliveryStatuses,
  webhooksApi,
} from "./types.ts";
import type { Delivery, Subscription, SubscriptionWithSecret, WebhookScope, WebhooksApi } from "./types.ts";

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
        return new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeStyle: "medium" }).format(parsed);
      } catch {
        return iso;
      }
    },
    [culture],
  );
}

function ActiveBadge(props: { readonly active: boolean }): ReactNode {
  const t = useT();
  return props.active ? (
    <Badge variant="success">{t("webhooks.state.active")}</Badge>
  ) : (
    <Badge variant="secondary">{t("webhooks.state.paused")}</Badge>
  );
}

function DeliveryStatus(props: { readonly status: string }): ReactNode {
  const t = useT();
  const status = deliveryStatusAliases[props.status] ?? props.status;
  const known = [...deliveryStatuses, ...transientDeliveryStatuses].some((value) => value === status);
  const variant = status === "succeeded" ? "success" : status === "failed" ? "destructive" : "outline";
  return <Badge variant={variant}>{known ? t(`webhooks.delivery.${status}`) : props.status}</Badge>;
}

/** The tenant's webhook subscriptions, for `/webhook-subscriptions` and `/webhook-subscriptions/<id>`. */
export function TenantWebhooksPage(): ReactNode {
  return <WebhooksPage scope="tenant" />;
}

/** The host's webhook subscriptions (events without a tenant), for host operators, for `/host-webhook-subscriptions` and `/host-webhook-subscriptions/<id>`. */
export function HostWebhooksPage(): ReactNode {
  return <WebhooksPage scope="host" />;
}

/**
 * The webhook subscriptions of a scope: the list, a new subscription, and the open one (`<base>/<id>`) with its deliveries. The signing secret that a create or a rotation returns is shown once, in a dialog that
 * closes only when the person says it is stored; it is kept only in that dialog's state and is gone when it closes.
 */
export function WebhooksPage(props: { readonly scope: WebhookScope }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const client = useClient();
  const api = useMemo(() => webhooksApi(client, props.scope), [client, props.scope]);
  const [selected, setSelected] = useSelectedRecord(api.base);
  const { result, reload } = useResource((signal) => api.list(signal), [api]);
  const list = {
    items: result.state === "done" ? result.value.items : [],
    more: result.state === "done" && result.value.more,
    loading: result.state === "loading",
    problem: result.state === "failed" ? result.problem : undefined,
    reload,
  };
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<SubscriptionWithSecret | undefined>(undefined);
  const open = list.items.find((subscription) => subscription.id === selected);
  return (
    <Page
      title={t(`webhooks.title.${props.scope}`)}
      actions={
        <Button
          onClick={() => {
            setCreating(true);
          }}
        >
          {t("webhooks.new")}
        </Button>
      }
      detail={
        <>
          {selected === undefined ? null : (
            <SubscriptionDetail
              key={selected}
              api={api}
              id={selected}
              fromList={open}
              listLoading={list.loading}
              onChanged={list.reload}
              onSecret={setShown}
              onDeleted={() => {
                setSelected(undefined);
                list.reload();
              }}
              onClose={() => {
                setSelected(undefined);
              }}
            />
          )}
          <Dialog
            open={creating}
            dismissible={!busy}
            title={t("webhooks.new")}
            onClose={() => {
              setCreating(false);
            }}
          >
            <NewSubscription
              api={api}
              onPending={setBusy}
              onCreated={(created) => {
                setCreating(false);
                setShown(created);
                setSelected(created.id);
                list.reload();
              }}
              onCancel={() => {
                setCreating(false);
              }}
            />
          </Dialog>
          {shown === undefined ? null : (
            <SecretDialog
              secret={shown.secret}
              onClose={() => {
                setShown(undefined);
              }}
            />
          )}
        </>
      }
    >
      <Text size="base" tone="muted">
        {t(`webhooks.help.${props.scope}`)}
      </Text>
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      {!list.loading && list.problem === undefined && list.items.length === 0 ? (
        <EmptyState>{t("webhooks.none")}</EmptyState>
      ) : null}
      {list.items.length === 0 ? null : (
        <Table aria-label={t(`webhooks.title.${props.scope}`)}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("webhooks.field.url")}</TableHead>
              <TableHead>{t("webhooks.field.eventTypes")}</TableHead>
              <TableHead>{t("webhooks.field.state")}</TableHead>
              <TableHead>{t("webhooks.field.secretSetAt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((subscription) => (
              <TableRow key={subscription.id} aria-selected={subscription.id === selected}>
                <TableCell>
                  <RecordLink
                    base={api.base}
                    id={subscription.id}
                    variant="ghost"
                    size="sm"
                    onSelect={() => {
                      setSelected(subscription.id);
                    }}
                  >
                    {subscription.url}
                  </RecordLink>
                </TableCell>
                <TableCell>{subscription.eventTypes.join(", ")}</TableCell>
                <TableCell>
                  <ActiveBadge active={subscription.active} />
                </TableCell>
                <TableCell>{moment(subscription.secretSetAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {list.more ? (
        <Text size="base" tone="muted">
          {t("webhooks.moreThanListed")}
        </Text>
      ) : null}
    </Page>
  );
}

/**
 * The signing secret, shown once. The dialog cannot be dismissed with Escape or by a click outside it, only with _I have stored it_, so the secret is not lost by a slip; it lives in this component's props and
 * disappears with it. Nothing else of the page, the address or a toast ever holds it.
 */
export function SecretDialog(props: { readonly secret: string; readonly onClose: () => void }): ReactNode {
  const t = useT();
  const toasts = useToast();
  // Set when copying is not possible here (no Clipboard API outside a secure context, or the browser refused): the dialog then says to select the secret, which stays on the screen.
  const [copyFailed, setCopyFailed] = useState(false);
  return (
    <Dialog open dismissible={false} title={t("webhooks.secret.title")} onClose={props.onClose}>
      <Stack gap="md">
        <Text size="base">{t("webhooks.secret.once")}</Text>
        <Code size="base" boxed aria-label={t("webhooks.secret.label")}>
          {props.secret}
        </Code>
        <Text size="base" tone="muted">
          {t("webhooks.secret.help")}
        </Text>
        {copyFailed ? (
          <Text size="base" role="status">
            {t("webhooks.secret.copyFailed")}
          </Text>
        ) : null}
        <FormActions>
          <Button
            variant="outline"
            onClick={() => {
              // The Clipboard API is undefined outside a secure context, and a write can be refused: either way nothing throws and the dialog says to select the secret by hand.
              const clipboard = (navigator as { clipboard?: Clipboard }).clipboard;
              if (clipboard === undefined) {
                setCopyFailed(true);
                return;
              }
              clipboard
                .writeText(props.secret)
                .then(() => {
                  setCopyFailed(false);
                  toasts.notify(t("webhooks.secret.copied"), "success");
                })
                .catch(() => {
                  setCopyFailed(true);
                });
            }}
          >
            {t("webhooks.secret.copy")}
          </Button>
          <Button onClick={props.onClose}>{t("webhooks.secret.stored")}</Button>
        </FormActions>
      </Stack>
    </Dialog>
  );
}

function NewSubscription(props: {
  readonly api: WebhooksApi;
  readonly onPending: (pending: boolean) => void;
  readonly onCreated: (created: SubscriptionWithSecret) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const [url, setUrl] = useState("");
  const [types, setTypes] = useState("");
  const { onPending } = props;
  useEffect(() => {
    onPending(change.pending);
    return () => {
      onPending(false);
    };
  }, [change.pending, onPending]);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void change
          .run((key) => props.api.create(url.trim(), eventTypesOf(types), key), {
            create: true,
            success: t("webhooks.created"),
          })
          .then((created) => {
            if (created !== undefined) {
              props.onCreated(created);
            }
          });
      }}
    >
      <Stack>
        <SubscriptionFields
          prefix="new-subscription"
          url={url}
          types={types}
          errors={change.fields}
          disabled={change.pending}
          onUrl={setUrl}
          onTypes={setTypes}
        />
        {change.problem === undefined || Object.keys(change.fields).length > 0 ? null : (
          <ProblemAlert problem={change.problem} />
        )}
        <FormActions>
          <Button variant="outline" disabled={change.pending} onClick={props.onCancel}>
            {t("webhooks.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending}>
            {t("webhooks.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

function SubscriptionFields(props: {
  readonly prefix: string;
  readonly url: string;
  readonly types: string;
  readonly errors: Readonly<Record<string, string>>;
  readonly disabled: boolean;
  readonly onUrl: (url: string) => void;
  readonly onTypes: (types: string) => void;
}): ReactNode {
  const t = useT();
  const urlError = props.errors.url;
  const typesError =
    props.errors.eventTypes ??
    Object.entries(props.errors).find(([pointer]) => pointer.startsWith("eventTypes/"))?.[1];
  return (
    <>
      <FormField
        htmlFor={`${props.prefix}-url`}
        label={t("webhooks.field.url")}
        help={t("webhooks.help.url")}
        error={urlError}
        required
      >
        <Input
          id={`${props.prefix}-url`}
          type="url"
          inputMode="url"
          spellCheck={false}
          value={props.url}
          disabled={props.disabled}
          aria-invalid={urlError === undefined ? undefined : true}
          onChange={(event) => {
            props.onUrl(event.target.value);
          }}
        />
      </FormField>
      <FormField
        htmlFor={`${props.prefix}-types`}
        label={t("webhooks.field.eventTypes")}
        help={t("webhooks.help.eventTypes")}
        error={typesError}
        required
      >
        <Textarea
          id={`${props.prefix}-types`}
          mono
          rows={3}
          spellCheck={false}
          value={props.types}
          disabled={props.disabled}
          aria-invalid={typesError === undefined ? undefined : true}
          onChange={(event) => {
            props.onTypes(event.target.value);
          }}
        />
      </FormField>
    </>
  );
}

function SubscriptionDetail(props: {
  readonly api: WebhooksApi;
  readonly id: string;
  readonly fromList: Subscription | undefined;
  readonly listLoading: boolean;
  readonly onChanged: () => void;
  readonly onSecret: (subscription: SubscriptionWithSecret) => void;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const { api } = props;
  const { get } = api;
  // The tenant scope reads the subscription (its version is needed for a change); the host scope has no such read and shows the row of the list.
  const { result, reload } = useResource(
    (signal) => (get === undefined ? Promise.resolve(undefined) : get(props.id, signal)),
    [get, props.id],
  );
  if (
    result.state === "loading" ||
    (get === undefined && props.fromList === undefined && props.listLoading)
  ) {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const subscription = result.value ?? props.fromList;
  if (subscription === undefined) {
    return (
      <Section title={props.id}>
        <Text size="base" tone="muted">
          {t("webhooks.notFound")}
        </Text>
      </Section>
    );
  }
  return (
    <SubscriptionView
      // Keyed by the id, not the version: loading the current version after a 412 keeps the form and what was typed in it, as the stale notice says.
      key={subscription.id}
      api={api}
      subscription={subscription}
      onReload={reload}
      onChanged={() => {
        reload();
        props.onChanged();
      }}
      onSecret={props.onSecret}
      onDeleted={props.onDeleted}
      onClose={props.onClose}
    />
  );
}

function SubscriptionView(props: {
  readonly api: WebhooksApi;
  readonly subscription: Subscription;
  readonly onReload: () => void;
  readonly onChanged: () => void;
  readonly onSecret: (subscription: SubscriptionWithSecret) => void;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const moment = useMoment();
  const { api, subscription } = props;
  return (
    <Section
      title={
        <>
          {subscription.url} <ActiveBadge active={subscription.active} />
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("webhooks.close")}
        </Button>
      }
    >
      <DetailList columns={{ sm: 2 }} gap="md">
        <Detail label={t("webhooks.field.eventTypes")}>{subscription.eventTypes.join(", ")}</Detail>
        <Detail label={t("webhooks.field.secretSetAt")}>{moment(subscription.secretSetAt)}</Detail>
        <Detail label={t("webhooks.field.createdAt")}>{moment(subscription.createdAt)}</Detail>
        <Detail label={t("webhooks.field.id")}>{subscription.id}</Detail>
      </DetailList>
      {api.update === undefined ? null : (
        <EditSubscription
          update={api.update}
          subscription={subscription}
          onReload={props.onReload}
          onSaved={props.onChanged}
        />
      )}
      <SubscriptionActions
        api={api}
        subscription={subscription}
        onSecret={(rotated) => {
          props.onSecret(rotated);
          props.onChanged();
        }}
        onDeleted={props.onDeleted}
      />
      <Deliveries api={api} subscriptionId={subscription.id} />
    </Section>
  );
}

function EditSubscription(props: {
  readonly update: NonNullable<WebhooksApi["update"]>;
  readonly subscription: Subscription;
  readonly onReload: () => void;
  readonly onSaved: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const { subscription } = props;
  const loadedTypes = subscription.eventTypes.join("\n");
  const [url, setUrl] = useState(subscription.url);
  const [types, setTypes] = useState(loadedTypes);
  const [active, setActive] = useState(subscription.active);
  const dirty = url !== subscription.url || types !== loadedTypes || active !== subscription.active;
  useUnsavedChanges(dirty);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const nextTypes = eventTypesOf(types);
        void change
          .run(() =>
            props.update(subscription, {
              ...(url.trim() === subscription.url ? {} : { url: url.trim() }),
              ...(nextTypes.join("\n") === loadedTypes ? {} : { eventTypes: nextTypes }),
              ...(active === subscription.active ? {} : { active }),
            }),
          )
          .then((saved) => {
            if (saved !== undefined) {
              props.onSaved();
            }
          });
      }}
    >
      <Stack>
        <Heading level={3} size="base" weight="semibold">
          {t("webhooks.edit.title")}
        </Heading>
        <SubscriptionFields
          prefix="subscription"
          url={url}
          types={types}
          errors={change.fields}
          disabled={change.pending}
          onUrl={setUrl}
          onTypes={setTypes}
        />
        <Choice
          label={t("webhooks.field.active")}
          checked={active}
          disabled={change.pending}
          onChange={(event) => {
            setActive(event.target.checked);
          }}
        />
        <StaleNotice
          stale={change.stale}
          onReload={props.onReload}
          title={t("webhooks.stale.title")}
          detail={t("webhooks.stale.detail")}
          reloadLabel={t("webhooks.stale.reload")}
        />
        {change.problem === undefined || change.stale || Object.keys(change.fields).length > 0 ? null : (
          <ProblemAlert problem={change.problem} />
        )}
        <Toolbar>
          <Button type="submit" disabled={change.pending || !dirty}>
            {t("webhooks.save")}
          </Button>
        </Toolbar>
      </Stack>
    </form>
  );
}

function SubscriptionActions(props: {
  readonly api: WebhooksApi;
  readonly subscription: Subscription;
  readonly onSecret: (rotated: SubscriptionWithSecret) => void;
  readonly onDeleted: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const [ask, asking] = useAsk();
  const { api, subscription } = props;
  return (
    <Stack gap="md">
      {asking}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <ActionRow help={t("webhooks.rotate.help")}>
        <Button
          variant="outline"
          disabled={change.pending}
          onClick={() => {
            ask(
              {
                title: t("webhooks.rotate.title"),
                detail: t("webhooks.rotate.detail"),
                confirmLabel: t("webhooks.rotate"),
                cancelLabel: t("webhooks.cancel"),
              },
              () => {
                void change
                  .run(() => api.rotate(subscription.id), { success: null })
                  .then((rotated) => {
                    if (rotated !== undefined) {
                      props.onSecret(rotated);
                    }
                  });
              },
            );
          }}
        >
          {t("webhooks.rotate")}
        </Button>
      </ActionRow>
      <ActionRow help={t("webhooks.delete.help")}>
        <Button
          variant="destructive"
          disabled={change.pending}
          onClick={() => {
            ask(
              {
                title: t("webhooks.delete.title", { url: subscription.url }),
                detail: t("webhooks.delete.detail"),
                confirmLabel: t("webhooks.delete"),
                cancelLabel: t("webhooks.cancel"),
              },
              () => {
                void change
                  .run(() => api.remove(subscription.id), { success: t("webhooks.deleted") })
                  .then((done) => {
                    if (done !== undefined) {
                      props.onDeleted();
                    }
                  });
              },
            );
          }}
        >
          {t("webhooks.delete")}
        </Button>
      </ActionRow>
    </Stack>
  );
}

function Deliveries(props: { readonly api: WebhooksApi; readonly subscriptionId: string }): ReactNode {
  const t = useT();
  const { api, subscriptionId } = props;
  const [status, setStatus] = useState("");
  const deliveries = useList(
    (cursor, signal) => api.deliveries(subscriptionId, status, cursor, signal),
    [api, subscriptionId, status],
  );
  return (
    <Stack gap="md">
      <Heading level={3} size="base" weight="semibold">
        {t("webhooks.deliveries.title")}
      </Heading>
      <Toolbar>
        <Select
          aria-label={t("webhooks.deliveries.filter")}
          maxWidth="sm"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
          }}
        >
          <option value="">{t("webhooks.deliveries.anyStatus")}</option>
          {deliveryStatuses.map((value) => (
            <option key={value} value={value}>
              {t(`webhooks.delivery.${value}`)}
            </option>
          ))}
        </Select>
        <Button variant="ghost" onClick={deliveries.reload}>
          {t("webhooks.deliveries.refresh")}
        </Button>
      </Toolbar>
      {deliveries.problem === undefined ? null : (
        <ProblemAlert problem={deliveries.problem} onRetry={deliveries.reload} />
      )}
      {!deliveries.loading && deliveries.problem === undefined && deliveries.items.length === 0 ? (
        <EmptyState>{t(status === "" ? "webhooks.deliveries.none" : "webhooks.deliveries.empty")}</EmptyState>
      ) : null}
      {deliveries.items.length === 0 ? null : (
        <Table aria-label={t("webhooks.deliveries.title")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("webhooks.deliveries.event")}</TableHead>
              <TableHead>{t("webhooks.deliveries.status")}</TableHead>
              <TableHead>{t("webhooks.deliveries.attempts")}</TableHead>
              <TableHead>{t("webhooks.deliveries.last")}</TableHead>
              <TableHead>{t("webhooks.deliveries.next")}</TableHead>
              <TableHead>{t("webhooks.field.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deliveries.items.map((delivery) => (
              <DeliveryRow key={delivery.id} api={api} delivery={delivery} />
            ))}
          </TableBody>
        </Table>
      )}
      <LoadMore
        hasMore={deliveries.hasMore}
        loading={deliveries.loading}
        onMore={deliveries.more}
        label={t("webhooks.more")}
        loadingLabel={t("shell.loading")}
      />
    </Stack>
  );
}

/** One delivery with _Resend_: the answer of the resend (the delivery, sent again with the same `webhook-id`) replaces the row. */
function DeliveryRow(props: { readonly api: WebhooksApi; readonly delivery: Delivery }): ReactNode {
  const t = useT();
  const moment = useMoment();
  const change = useChange();
  // The answer of a resend, kept only for the list item it was made from: a reload brings a new object, and the row shows the list's own status.
  const [resent, setResent] = useState<{ readonly source: Delivery; readonly value: Delivery } | undefined>(
    undefined,
  );
  const delivery = resent?.source === props.delivery ? resent.value : props.delivery;
  const lastStatus = none(delivery.lastStatus) ? "" : String(delivery.lastStatus);
  const lastError = none(delivery.lastError) ? "" : delivery.lastError;
  return (
    <TableRow>
      <TableCell>
        <Stack gap="xs">
          <Text as="span">{delivery.eventType}</Text>
          <Code size="sm">{delivery.eventId}</Code>
        </Stack>
      </TableCell>
      <TableCell>
        <DeliveryStatus status={delivery.status} />
      </TableCell>
      <TableCell>{delivery.attempts}</TableCell>
      <TableCell>
        <Stack gap="xs">
          <Text as="span">{moment(delivery.lastAttemptAt)}</Text>
          {lastStatus === "" && lastError === "" ? null : (
            <Text as="span" size="sm" tone="muted">
              {[lastStatus, lastError].filter((part) => part !== "").join(" · ")}
            </Text>
          )}
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        </Stack>
      </TableCell>
      <TableCell>{moment(delivery.nextAttemptAt)}</TableCell>
      <TableCell actions>
        <Button
          size="sm"
          variant="outline"
          disabled={change.pending}
          aria-label={t("webhooks.resend.named", { event: delivery.eventId })}
          onClick={() => {
            void change
              .run(() => props.api.resend(delivery.id), { success: t("webhooks.resent") })
              .then((sent) => {
                if (sent !== undefined) {
                  setResent({ source: props.delivery, value: sent });
                }
              });
          }}
        >
          {t("webhooks.resend")}
        </Button>
      </TableCell>
    </TableRow>
  );
}
