// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  HostJobsPage,
  JobsClientProvider,
  MissingClientError,
  TenantJobsPage,
  jobsMessages,
  jobsModule,
} from "./index.ts";

afterEach(cleanup);

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const problem = (status: number, code: string): ApiError =>
  new ApiError({ type: `urn:eolent:error:${code}`, title: "Refused", status, code, traceId: "trace-1" });

const touch = {
  name: "Widgets.Jobs.Touch",
  displayName: "Touch the widgets",
  description: "Marks every widget as seen.",
  tenancy: "perTenant",
  schedule: null,
  nextOccurrenceAt: null,
  paused: false,
  canBeStarted: true,
};

const daily = {
  name: "Widgets.Jobs.Daily",
  displayName: null,
  description: null,
  tenancy: "perTenant",
  schedule: { cron: "0 6 * * *", timeZone: "Europe/Prague", calendar: "workingDays:CZ" },
  nextOccurrenceAt: "2026-12-09T05:00:00Z",
  paused: false,
  canBeStarted: false,
};

const run = (status: string, id = "r1") => ({
  id,
  job: "Widgets.Jobs.Touch",
  tenantId: "t",
  scheduledAt: "2026-12-08T10:00:00Z",
  trigger: "manual",
  startedBy: { type: "user", id: "u1" },
  status,
  attempt: 1,
  startedAt: status === "queued" ? null : "2026-12-08T10:00:01Z",
  finishedAt: status === "succeeded" || status === "failed" ? "2026-12-08T10:00:02Z" : null,
  nextAttemptAt: null,
  error: status === "failed" ? "The widget store did not answer." : null,
  traceparent: null,
});

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: Client;
  calls: Call[];
} {
  const calls: Call[] = [];
  const on =
    (method: string) =>
    (path: string, options?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method, path, options });
      const answer = answers[`${method} ${path}`];
      if (answer === undefined) {
        return Promise.reject(new Error(`unexpected ${method} ${path}`));
      }
      try {
        return Promise.resolve(answer(options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error("failed"));
      }
    };
  return {
    client: {
      get: on("GET"),
      post: on("POST"),
      put: on("PUT"),
      patch: on("PATCH"),
      delete: on("DELETE"),
    } as unknown as Client,
    calls,
  };
}

function Wrapper(props: {
  readonly client: Client;
  readonly permissions: readonly string[];
  readonly culture?: "en" | "cs";
  readonly children: ReactNode;
}): ReactNode {
  const culture = props.culture ?? "en";
  const translator = createTranslator({
    culture,
    messages: jobsMessages[culture] ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <JobsClientProvider client={props.client}>{props.children}</JobsClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const tenantAnswers = (runs: () => unknown = () => ({ items: [run("succeeded")], nextCursor: null })) => ({
  "GET /api/v1/jobs": () => ({ items: [touch, daily], nextCursor: null }),
  "GET /api/v1/job-runs": runs,
});

async function open(name: string): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("link", { name }));
  return screen.findByRole("region", { name: new RegExp(name) });
}

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(jobsMessages.cs ?? {}).sort()).toEqual(Object.keys(jobsMessages.en ?? {}).sort());
  });
});

describe("the module", () => {
  it("registers the tenant pages for Jobs.Runs.Read and the host pages for Jobs.HostRuns.Read, and nothing without them (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(jobsModule());
    const tenant = createAccess({ tenantId: "t", permissions: ["Jobs.Runs.Read"], features: {} });
    expect(registry.routes(tenant).map((route) => route.path)).toEqual(["/jobs", "/jobs/:id"]);
    expect(registry.menu(tenant).map((item) => [item.label, item.group])).toEqual([
      ["jobs.menu.tenant", "administration"],
    ]);
    const host = createAccess({ tenantId: "t", permissions: ["Jobs.HostRuns.Read"], features: {} });
    expect(registry.routes(host).map((route) => route.path)).toEqual(["/host-jobs", "/host-jobs/:id"]);
    expect(registry.menu(host).map((item) => [item.label, item.group])).toEqual([["jobs.menu.host", "host"]]);
    for (const permissions of [[], ["Jobs.Runs"], ["Jobs.Schedules.Manage"], ["jobs.runs.read"]]) {
      const access = createAccess({ tenantId: "t", permissions, features: {} });
      expect(registry.routes(access)).toEqual([]);
      expect(registry.menu(access)).toEqual([]);
    }
  });

  it("says loudly when the client provider is missing", () => {
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    expect(() =>
      render(
        <I18nProvider translator={translator}>
          <TenantJobsPage />
        </I18nProvider>,
      ),
    ).toThrow(MissingClientError);
  });
});

describe("the jobs screen", () => {
  it("lists the jobs with their schedule, the next run and the paused state, and opens one with its runs, newest first", async () => {
    const { client, calls } = fakeClient({
      ...tenantAnswers(),
      "GET /api/v1/jobs": () => ({ items: [touch, { ...daily, paused: true }], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read"]}>
        <TenantJobsPage />
      </Wrapper>,
    );
    const touchRow = (await screen.findByRole("link", { name: "Touch the widgets" })).closest("tr");
    expect(within(touchRow as HTMLElement).getByText("Started by hand only")).toBeTruthy();
    // A job without a display name shows its name, and its calendar beside the time zone.
    const dailyRow = screen.getByRole("link", { name: "Widgets.Jobs.Daily" }).closest("tr") as HTMLElement;
    expect(within(dailyRow).getByText("0 6 * * *")).toBeTruthy();
    expect(within(dailyRow).getByText("Europe/Prague, on workingDays:CZ")).toBeTruthy();
    expect(within(dailyRow).getByText("Paused")).toBeTruthy();
    const detail = await open("Touch the widgets");
    expect(
      await within(await within(detail).findByRole("table", { name: "Runs" })).findByText("Succeeded"),
    ).toBeTruthy();
    expect(calls.find((call) => call.path === "/api/v1/job-runs")?.options).toMatchObject({
      filter: { job: "Widgets.Jobs.Touch" },
      sort: ["-scheduledAt"],
      query: { limit: 25 },
    });
    fireEvent.change(within(detail).getByLabelText("Status of the runs"), { target: { value: "failed" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({
        filter: { job: "Widgets.Jobs.Touch", status: "failed" },
      });
    });
  });

  it("offers Run now only when the backend says the caller may start the job, and Pause only with the permission and a schedule", async () => {
    const { client } = fakeClient(tenantAnswers());
    const view = render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read"]}>
        <TenantJobsPage />
      </Wrapper>,
    );
    let detail = await open("Touch the widgets");
    expect(within(detail).getByRole("button", { name: "Run now" })).toBeTruthy();
    // No schedule: nothing to pause, whatever the permission.
    expect(within(detail).queryByRole("button", { name: "Pause" })).toBeNull();
    detail = await open("Widgets.Jobs.Daily");
    expect(within(detail).queryByRole("button", { name: "Run now" })).toBeNull();
    expect(within(detail).queryByRole("button", { name: "Pause" })).toBeNull();
    view.unmount();
    render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read", "Jobs.Schedules.Manage"]}>
        <TenantJobsPage />
      </Wrapper>,
    );
    detail = await open("Widgets.Jobs.Daily");
    expect(within(detail).getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("starts a run with an idempotency key, once for a double click, keeps the key for a retry after a failure and takes a new one after a success", async () => {
    let answer: "conflict" | "ok" = "conflict";
    const { client, calls } = fakeClient({
      ...tenantAnswers(),
      "POST /api/v1/jobs/{jobName}/actions/run": async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        if (answer === "conflict") {
          throw problem(409, "Jobs.Runs.AlreadyRunning");
        }
        return run("queued", "r2");
      },
    });
    render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read"]}>
        <TenantJobsPage />
      </Wrapper>,
    );
    const detail = await open("Touch the widgets");
    const button = within(detail).getByRole("button", { name: "Run now" });
    fireEvent.click(button);
    fireEvent.click(button);
    // A refused action is a toast, not a part of the page.
    expect(await screen.findByText(/trace-1/)).toBeTruthy();
    const posts = () => calls.filter((call) => call.method === "POST");
    const lists = () => calls.filter((call) => call.path === "/api/v1/job-runs").length;
    const listsBefore = lists();
    expect(posts()).toHaveLength(1);
    const header = (call: Call | undefined): string | undefined =>
      (call?.options?.headers as Record<string, string> | undefined)?.["Idempotency-Key"];
    const first = header(posts()[0]);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(posts()[0]?.options).toMatchObject({ path: { jobName: "Widgets.Jobs.Touch" } });
    answer = "ok";
    fireEvent.click(button);
    await waitFor(() => {
      expect(posts()).toHaveLength(2);
    });
    expect(header(posts()[1])).toBe(first);
    expect(await screen.findByText("The job was started")).toBeTruthy();
    // The new run is in the list: the runs are loaded again after a start, and were not after the refusal.
    await waitFor(() => {
      expect(lists()).toBe(listsBefore + 1);
    });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBe(false);
    });
    fireEvent.click(button);
    await waitFor(() => {
      expect(posts()).toHaveLength(3);
    });
    expect(header(posts()[2])).not.toBe(first);
  });

  it("pauses and resumes the schedule and reads the jobs again", async () => {
    let paused = false;
    const { client, calls } = fakeClient({
      ...tenantAnswers(),
      "GET /api/v1/jobs": () => ({ items: [touch, { ...daily, paused }], nextCursor: null }),
      "POST /api/v1/jobs/{jobName}/actions/pause": () => {
        paused = true;
        return { ...daily, paused };
      },
      "POST /api/v1/jobs/{jobName}/actions/resume": () => {
        paused = false;
        return { ...daily, paused };
      },
    });
    render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read", "Jobs.Schedules.Manage"]}>
        <TenantJobsPage />
      </Wrapper>,
    );
    const detail = await open("Widgets.Jobs.Daily");
    fireEvent.click(within(detail).getByRole("button", { name: "Pause" }));
    expect(await within(detail).findByRole("button", { name: "Resume" })).toBeTruthy();
    // The state is the badge of the header, from the same read as the action; the list row shows it too.
    expect(screen.getByRole("region", { name: "Widgets.Jobs.Daily Paused" })).toBe(detail);
    expect(within(detail).getByText("Europe/Prague, on workingDays:CZ")).toBeTruthy();
    expect(screen.getByText("The schedule is paused. A run in progress continues.")).toBeTruthy();
    expect(calls.some((call) => call.path === "/api/v1/jobs/{jobName}/actions/pause")).toBe(true);
    fireEvent.click(within(detail).getByRole("button", { name: "Resume" }));
    expect(await within(detail).findByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it(
    "reads a run that has not ended again until it does, also after a failed read",
    { timeout: 15_000 },
    async () => {
      let reads = 0;
      const { client } = fakeClient({
        ...tenantAnswers(() => ({ items: [run("running")], nextCursor: null })),
        "GET /api/v1/job-runs/{jobRunId}": () => {
          reads += 1;
          // The first read fails (a 503): the next one is still made.
          if (reads === 1) {
            throw problem(503, "Eolent.Unavailable");
          }
          return run("succeeded");
        },
      });
      render(
        <Wrapper client={client} permissions={["Jobs.Runs.Read"]}>
          <TenantJobsPage />
        </Wrapper>,
      );
      const detail = await open("Touch the widgets");
      const runs = await within(detail).findByRole("table", { name: "Runs" });
      expect(await within(runs).findByText("Running")).toBeTruthy();
      expect(await within(runs).findByText("Succeeded", undefined, { timeout: 9_000 })).toBeTruthy();
      expect(reads).toBe(2);
    },
  );

  it("uses the host operations on the host page", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/host-jobs": () => ({
        // A backend may leave out the properties that are null (schedule, next occurrence, description): the page reads them as null.
        items: [
          {
            name: "Jobs.Runs.Prune",
            displayName: "Prune old runs",
            tenancy: "host",
            paused: false,
            canBeStarted: true,
          },
        ],
        nextCursor: null,
      }),
      "GET /api/v1/host-job-runs": () => ({ items: [], nextCursor: null }),
      "POST /api/v1/host-jobs/{jobName}/actions/run": () => run("queued"),
    });
    render(
      <Wrapper client={client} permissions={["Jobs.HostRuns.Read"]}>
        <HostJobsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Host jobs", level: 1 })).toBeTruthy();
    expect(screen.getByText("Started by hand only")).toBeTruthy();
    const detail = await open("Prune old runs");
    expect(await within(detail).findByText("This job has not run yet.")).toBeTruthy();
    fireEvent.click(within(detail).getByRole("button", { name: "Run now" }));
    await waitFor(() => {
      expect(calls.some((call) => call.path === "/api/v1/host-jobs/{jobName}/actions/run")).toBe(true);
    });
    expect(calls.some((call) => call.path.startsWith("/api/v1/jobs"))).toBe(false);
  });

  it("renders in Czech", async () => {
    const { client } = fakeClient(tenantAnswers());
    render(
      <Wrapper client={client} permissions={["Jobs.Runs.Read"]} culture="cs">
        <TenantJobsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Úlohy", level: 1 })).toBeTruthy();
    expect(screen.getByText("Spouští se jen ručně")).toBeTruthy();
  });
});

const send = {
  name: "Widgets.Jobs.Send",
  displayName: "Send the widgets",
  description: null,
  tenancy: "perTenant",
  schedule: null,
  nextOccurrenceAt: null,
  paused: false,
  canBeStarted: false,
  queue: true,
  canRetry: true,
};

const entry = (status: string, id = "e1", key = "widget-7") => ({
  ...run(status, id),
  job: "Widgets.Jobs.Send",
  trigger: "queue",
  startedBy: undefined,
  key,
});

const queueAnswers = (job: object, runs: readonly object[]) => ({
  "GET /api/v1/jobs": () => ({ items: [job], nextCursor: null }),
  "GET /api/v1/job-runs": () => ({ items: runs, nextCursor: null }),
});

function renderQueue(client: Client): void {
  window.history.replaceState(null, "", "/jobs");
  render(
    <Wrapper client={client} permissions={["Jobs.Runs.Read", "Jobs.Schedules.Manage"]}>
      <TenantJobsPage />
    </Wrapper>,
  );
}

describe("a queued job", () => {
  it("lists its entries with their keys and runs a failed one again", async () => {
    const { client, calls } = fakeClient({
      ...queueAnswers(send, [entry("failed"), entry("succeeded", "e2", "widget-8")]),
      "POST /api/v1/job-runs/{jobRunId}/actions/retry": () => entry("queued"),
      "GET /api/v1/job-runs/{jobRunId}": () => entry("succeeded"),
    });
    renderQueue(client);
    const detail = await open("Send the widgets");

    expect(await within(detail).findByText("widget-7")).toBeTruthy();
    expect(within(detail).queryByRole("button", { name: "Run now" })).toBeNull();
    expect(within(detail).queryByText("Next run")).toBeNull();
    // Only the failed entry offers it.
    const buttons = within(detail).getAllByRole("button", { name: /^Run again the entry/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(within(detail).getByRole("button", { name: "Run again the entry widget-7" }));

    await waitFor(() => {
      expect(within(detail).queryByRole("button", { name: "Run again the entry widget-7" })).toBeNull();
    });
    expect(calls.find((call) => call.method === "POST")?.options).toEqual({ path: { jobRunId: "e1" } });
  });

  it("runs all failed entries again and says how many", async () => {
    const { client, calls } = fakeClient({
      ...queueAnswers(send, [entry("failed")]),
      "POST /api/v1/jobs/{jobName}/actions/retry-failed": () => ({ count: 2 }),
    });
    renderQueue(client);
    const detail = await open("Send the widgets");

    fireEvent.click(await within(detail).findByRole("button", { name: "Run all failed again" }));

    expect(await screen.findByText("2 failed entries will run again.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.options).toEqual({
      path: { jobName: "Widgets.Jobs.Send" },
    });
  });

  it("offers nothing to run again to a caller who may not, and can still be paused", async () => {
    const { client } = fakeClient(queueAnswers({ ...send, canRetry: false }, [entry("failed")]));
    renderQueue(client);
    const detail = await open("Send the widgets");

    expect(await within(detail).findByText("widget-7")).toBeTruthy();
    expect(within(detail).queryByRole("button", { name: /Run (all failed )?again/ })).toBeNull();
    expect(within(detail).getByRole("button", { name: "Pause" })).toBeTruthy();
  });
});
