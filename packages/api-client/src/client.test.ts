import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { ApiError, createClient, dispositionName, ifMatch } from "./index.ts";
import type { Problem, RequestOptions } from "./index.ts";

interface Seen {
  url: string;
  method: string;
  headers: Headers;
  body: string | undefined;
}

// A fetch that records the request and answers with what the test says.
function fake(answer: () => Response): { fetch: typeof fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchFake: typeof fetch = (input, init) => {
    seen.push({
      url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return Promise.resolve(answer());
  };
  return { fetch: fetchFake, seen };
}

const json = (body: unknown, status = 200, type = "application/json"): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": type } });

const widget = {
  id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  name: "gear",
  createdAt: "2026-11-21T10:00:00Z",
  updatedAt: "2026-11-21T10:00:00Z",
};

describe("the typed client", () => {
  it("fills path parameters, writes the query and the filters, and sends the bearer token, tenant and language", async () => {
    const { fetch, seen } = fake(() => json(widget));
    const client = createClient({
      baseUrl: "https://api.example.com/",
      getToken: () => "t0ken",
      getTenant: () => "tenant-1",
      getLanguage: () => "cs",
      fetch,
    });

    const result = await client.get("/api/v1/widgets/{widgetId}", { path: { widgetId: "a/b c" } });

    expect(result).toEqual(widget);
    expect(seen[0]?.url).toBe("https://api.example.com/api/v1/widgets/a%2Fb%20c");
    expect(seen[0]?.headers.get("authorization")).toBe("Bearer t0ken");
    expect(seen[0]?.headers.get("x-eolent-tenant")).toBe("tenant-1");
    expect(seen[0]?.headers.get("accept-language")).toBe("cs");
  });

  it("sends the typed sort option as one comma-separated list, in order, and lets it replace query.sort", async () => {
    const { fetch, seen } = fake(() => json({ items: [], nextCursor: null }));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    await client.get("/api/v1/widgets", { sort: ["-name", "createdAt"], query: { limit: 5 } });
    await client.get("/api/v1/widgets", { sort: [] });
    await client.get("/api/v1/widgets", { sort: [], query: { sort: "name" } });
    await client.get("/api/v1/widgets", { sort: ["name"], query: { sort: "createdAt" } });

    expect(decodeURIComponent(seen[0]?.url ?? "")).toBe(
      "https://api.example.com/api/v1/widgets?limit=5&sort=-name,createdAt",
    );
    expect(seen[1]?.url).toBe("https://api.example.com/api/v1/widgets");
    // An empty sort option leaves a hand-written query.sort alone.
    expect(seen[2]?.url).toBe("https://api.example.com/api/v1/widgets?sort=name");
    expect(decodeURIComponent(seen[3]?.url ?? "")).toBe("https://api.example.com/api/v1/widgets?sort=name");
  });

  it("serialises query parameters and filters as the API conventions say", async () => {
    const { fetch, seen } = fake(() => json({ items: [], nextCursor: null }));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    await client.get("/api/v1/audit-logs", {
      query: { limit: 25, includeTotal: true, sort: "-occurredAt" },
      filter: { kind: ["create", "update"], "occurredAt[gte]": "2026-11-01T00:00:00Z", "actor.id": "u1" },
    });

    expect(decodeURIComponent(seen[0]?.url ?? "")).toBe(
      "https://api.example.com/api/v1/audit-logs?limit=25&includeTotal=true&sort=-occurredAt&filter[kind]=create,update&filter[occurredAt][gte]=2026-11-01T00:00:00Z&filter[actor.id]=u1",
    );
  });

  it("requires only the header parameters that are required, in the type of the options", () => {
    interface None {
      parameters: { header?: never };
    }
    interface OnlyOptional {
      parameters: { header: { "X-Trace"?: string } };
    }
    interface Mixed {
      parameters: { header: { "If-Match": string; "X-Trace"?: string } };
    }
    expectTypeOf<object>().toExtend<RequestOptions<None>>();
    expectTypeOf<object>().toExtend<RequestOptions<OnlyOptional>>();
    expectTypeOf<object>().not.toExtend<RequestOptions<Mixed>>();
    expectTypeOf<{ headers: { "If-Match": string } }>().toExtend<RequestOptions<Mixed>>();
    expectTypeOf<{ headers: { "X-Trace": string } }>().not.toExtend<RequestOptions<Mixed>>();
  });

  it("passes an optional Idempotency-Key header on a create, and a create without one still compiles", async () => {
    const { fetch, seen } = fake(() => json(widget, 201));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    await client.post("/api/v1/widgets", { body: { name: "gear" }, headers: { "Idempotency-Key": "key-1" } });
    await client.post("/api/v1/widgets", { body: { name: "gear" } });

    expect(seen[0]?.headers.get("idempotency-key")).toBe("key-1");
    expect(seen[1]?.headers.get("idempotency-key")).toBeNull();
  });

  it("builds the If-Match value from the version of a resource", () => {
    expect(ifMatch({ version: "abc123" })).toBe('"abc123"');
  });

  it("sends a JSON body, and a merge patch for a change", async () => {
    const { fetch, seen } = fake(() => json(widget, 201));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    await client.post("/api/v1/widgets", { body: { name: "gear" } });
    await client.patch("/api/v1/widgets/{widgetId}", {
      path: { widgetId: widget.id },
      body: { name: "cog" },
      headers: { "If-Match": '"v1"' },
    });

    expect(seen[0]?.headers.get("content-type")).toBe("application/json");
    expect(seen[0]?.body).toBe('{"name":"gear"}');
    expect(seen[1]?.method).toBe("PATCH");
    expect(seen[1]?.headers.get("content-type")).toBe("application/merge-patch+json");
  });

  it("throws the problem details of a failed response, with its code", async () => {
    const problem = {
      type: "urn:eolent:error:Eolent.Forbidden",
      title: "Not permitted",
      status: 403,
      code: "Eolent.Forbidden",
      traceId: "abc",
    };
    const { fetch } = fake(() => json(problem, 403, "application/problem+json"));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    const failure = await client.get("/api/v1/widgets").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("Eolent.Forbidden");
    expect((failure as ApiError).status).toBe(403);
    expect((failure as ApiError).problem.traceId).toBe("abc");
  });

  it("tells the application about a 401 before throwing it, and whether a token was sent", async () => {
    const problem = {
      type: "urn:eolent:error:Eolent.Unauthenticated",
      title: "Authentication is required",
      status: 401,
      code: "Eolent.Unauthenticated",
      traceId: "t",
    };
    const { fetch } = fake(() => json(problem, 401, "application/problem+json"));
    const calls: boolean[] = [];
    const onUnauthorized = (info: { readonly sentToken: boolean }): void => {
      calls.push(info.sentToken);
    };
    const withToken = createClient({
      baseUrl: "https://api.example.com",
      fetch,
      getToken: () => "tok",
      onUnauthorized,
    });
    const withoutToken = createClient({ baseUrl: "https://api.example.com", fetch, onUnauthorized });
    expect(await withToken.get("/api/v1/widgets").catch((error: unknown) => error)).toBeInstanceOf(ApiError);
    expect(await withoutToken.get("/api/v1/widgets").catch((error: unknown) => error)).toBeInstanceOf(
      ApiError,
    );
    expect(calls).toEqual([true, false]);
  });

  it("sends the browser's cookies only when asked to", async () => {
    const credentials: (RequestCredentials | undefined)[] = [];
    const fetchFake: typeof fetch = (_input, init) => {
      credentials.push(init?.credentials);
      return Promise.resolve(json({ items: [], nextCursor: null }, 200, "application/json"));
    };
    await createClient({ baseUrl: "https://api.example.com", fetch: fetchFake }).get("/api/v1/widgets");
    await createClient({ baseUrl: "https://api.example.com", fetch: fetchFake, credentials: "include" }).get(
      "/api/v1/widgets",
    );
    expect(credentials).toEqual([undefined, "include"]);
  });

  it("lets the application read an error body that is not problem details, and falls back when it declines or fails", async () => {
    const { fetch } = fake(() => json({ errors: { title: ["can't be blank"] } }, 422, "application/json"));
    const read = (response: { readonly status: number; readonly text: string }) => {
      const body = JSON.parse(response.text) as { errors: Record<string, string[]> };
      const field = Object.keys(body.errors)[0] ?? "";
      const message = body.errors[field]?.[0] ?? "";
      return {
        type: "urn:example:validation",
        title: `${field} ${message}`,
        status: response.status,
        code: "Example.Validation",
        traceId: "",
      };
    };
    const parsed = createClient({ baseUrl: "https://api.example.com", fetch, parseError: read });
    const failure = await parsed.get("/api/v1/widgets").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("Example.Validation");
    expect((failure as ApiError).status).toBe(422);
    expect((failure as ApiError).problem.title).toBe("title can't be blank");

    const declined = createClient({ baseUrl: "https://api.example.com", fetch, parseError: () => undefined });
    expect(((await declined.get("/api/v1/widgets").catch((error: unknown) => error)) as ApiError).code).toBe(
      "Eolent.Unexpected",
    );
    const lying = createClient({
      baseUrl: "https://api.example.com",
      fetch,
      parseError: (response) => ({ ...read(response), status: 200 }),
    });
    expect(((await lying.get("/api/v1/widgets").catch((error: unknown) => error)) as ApiError).status).toBe(
      422,
    );
    const shapeless = createClient({
      baseUrl: "https://api.example.com",
      fetch,
      parseError: () => ({ title: "no code" }) as unknown as Problem,
    });
    expect(((await shapeless.get("/api/v1/widgets").catch((error: unknown) => error)) as ApiError).code).toBe(
      "Eolent.Unexpected",
    );
    const broken = createClient({
      baseUrl: "https://api.example.com",
      fetch,
      parseError: () => {
        throw new Error("boom");
      },
    });
    expect(((await broken.get("/api/v1/widgets").catch((error: unknown) => error)) as ApiError).code).toBe(
      "Eolent.Unexpected",
    );
  });

  it("leaves no unhandled rejection when an async callback fails", async () => {
    const problem = {
      type: "urn:eolent:error:Eolent.Unauthenticated",
      title: "Authentication is required",
      status: 401,
      code: "Eolent.Unauthenticated",
      traceId: "t",
    };
    const { fetch } = fake(() => json(problem, 401, "application/problem+json"));
    const client = createClient({
      baseUrl: "https://api.example.com",
      fetch,
      getToken: () => "tok",
      onUnauthorized: () => Promise.reject(new Error("boom")),
    });
    const failure = await client.get("/api/v1/widgets").catch((error: unknown) => error);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect((failure as ApiError).status).toBe(401);
  });

  it("keeps the 401 error when the callback throws, and does not call it for other failures", async () => {
    const problem = {
      type: "urn:eolent:error:Eolent.Forbidden",
      title: "No",
      status: 403,
      code: "Eolent.Forbidden",
      traceId: "t",
    };
    let called = 0;
    const throwing = {
      onUnauthorized: () => {
        called += 1;
        throw new Error("boom");
      },
    };
    const forbidden = createClient({
      baseUrl: "https://api.example.com",
      fetch: fake(() => json(problem, 403, "application/problem+json")).fetch,
      ...throwing,
    });
    await forbidden.get("/api/v1/widgets").catch(() => undefined);
    expect(called).toBe(0);
    const unauthorized = createClient({
      baseUrl: "https://api.example.com",
      fetch: fake(() => json({ ...problem, status: 401 }, 401, "application/problem+json")).fetch,
      ...throwing,
    });
    const failure = await unauthorized.get("/api/v1/widgets").catch((error: unknown) => error);
    expect(called).toBe(1);
    expect((failure as ApiError).status).toBe(401);
  });

  it("makes a problem of a failure that is not problem details, so a caller always gets an ApiError", async () => {
    const { fetch } = fake(
      () =>
        new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } }),
    );
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    const failure = await client.get("/api/v1/widgets").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("Eolent.Unexpected");
    expect((failure as ApiError).status).toBe(502);
  });

  it("turns a success that is not JSON into an ApiError", async () => {
    const { fetch } = fake(
      () => new Response("<html>proxy</html>", { status: 200, headers: { "content-type": "text/html" } }),
    );
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    const failure = await client.get("/api/v1/widgets").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("Eolent.Unexpected");
  });

  it("returns nothing for a 204 and refuses a path parameter that is missing", async () => {
    const { fetch } = fake(() => new Response(null, { status: 204 }));
    const client = createClient({ baseUrl: "https://api.example.com", fetch });

    await expect(client.get("/api/v1/widgets")).resolves.toBeUndefined();
    // @ts-expect-error the path parameter is required by the type, and checked at run time as well
    await expect(client.get("/api/v1/widgets/{widgetId}", { path: {} })).rejects.toThrow(TypeError);
  });

  it("types the result of an operation from the description", () => {
    const client = createClient({ baseUrl: "https://api.example.com", fetch: fake(() => json({})).fetch });

    // Only the types are under test here: nothing is called.
    type List = Awaited<ReturnType<typeof client.get<"/api/v1/widgets">>>;
    type One = Awaited<ReturnType<typeof client.get<"/api/v1/widgets/{widgetId}">>>;
    type Create = Awaited<ReturnType<typeof client.post<"/api/v1/widgets">>>;

    expectTypeOf<List["items"][number]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<One["createdAt"]>().toEqualTypeOf<string>();
    expectTypeOf<Create["id"]>().toEqualTypeOf<string>();
    expect(client).toBeDefined();
  });

  it("rejects, at compile time, a path that does not exist, a wrong body and a missing body", () => {
    const client = createClient({ baseUrl: "https://api.example.com", fetch: fake(() => json({})).fetch });
    const never = (): void => {
      // @ts-expect-error there is no such path in the description
      void client.get("/api/v1/nothing");
      // @ts-expect-error the body of a create must have a name
      void client.post("/api/v1/widgets", { body: { nom: "gear" } });
      // @ts-expect-error a create needs its body
      void client.post("/api/v1/widgets");
      const change = { path: { widgetId: "1" }, body: { name: "x" } };
      // @ts-expect-error a change must send If-Match, the description declares the header as required
      void client.patch("/api/v1/widgets/{widgetId}", change);
      // @ts-expect-error the required header must be the If-Match header
      void client.patch("/api/v1/widgets/{widgetId}", { ...change, headers: { Other: "x" } });
      void client.patch("/api/v1/widgets/{widgetId}", { ...change, headers: { "If-Match": '"v1"' } });
      // An optional body (the new address of a sign-in reset) may be left out or given, and is still checked when given.
      void client.post("/api/v1/users/{userId}/actions/reset-sign-in", { path: { userId: "1" } });
      void client.post("/api/v1/users/{userId}/actions/reset-sign-in", { path: { userId: "1" }, body: {} });
      void client.post("/api/v1/users/{userId}/actions/reset-sign-in", {
        path: { userId: "1" },
        body: { email: "a@example.test" },
      });
      void client.post("/api/v1/users/{userId}/actions/reset-sign-in", {
        path: { userId: "1" },
        // @ts-expect-error the optional body has an email and nothing else
        body: { mail: "a@example.test" },
      });
      // @ts-expect-error an operation without a request body takes none
      void client.post("/api/v1/users/{userId}/actions/disable", { path: { userId: "1" }, body: {} });
      // @ts-expect-error widgets can be filtered by name only, as the description declares
      void client.get("/api/v1/widgets", { filter: { nonsense: "x" } });
      void client.get("/api/v1/widgets", { sort: ["name", "-createdAt"] });
      // @ts-expect-error widgets can be sorted by name and createdAt only, as the description declares
      void client.get("/api/v1/widgets", { sort: ["-nonsense"] });
      // @ts-expect-error a path that declares no sortable properties takes no sort
      void client.get("/api/v1/me/access", { sort: ["name"] });
      // @ts-expect-error a path that declares no filterable properties takes no filter
      void client.get("/api/v1/me/access", { filter: { name: "x" } });
      // @ts-expect-error a widget cannot be deleted: the description has no such operation
      void client.delete("/api/v1/widgets/{widgetId}", { path: { widgetId: "x" } });
    };
    expect(never).toBeTypeOf("function");
  });
});

describe("files: upload and download", () => {
  const record = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
  const stored = {
    id: "1b2c3d4e-0000-4000-8000-000000000001",
    name: "note.txt",
    contentType: "text/plain",
    size: 5,
    createdAt: "2026-12-17T10:00:00Z",
    updatedAt: "2026-12-17T10:00:00Z",
  };

  it("sends the file as the part `file` of a multipart form, with the token and no content type of its own", async () => {
    let form: FormData | undefined;
    let headers = new Headers();
    const client = createClient({
      baseUrl: "https://api.example.com",
      getToken: () => "t0ken",
      fetch: (_input, init) => {
        form = init?.body as FormData;
        headers = new Headers(init?.headers);
        return Promise.resolve(json(stored, 201));
      },
    });

    const result = await client.upload("/api/v1/widgets/{widgetId}/files", {
      path: { widgetId: record },
      file: new File(["hello"], "note.txt", { type: "text/plain" }),
    });

    expect(result).toEqual(stored);
    const part = form?.get("file");
    expect(part).toBeInstanceOf(File);
    expect((part as File).name).toBe("note.txt");
    expect(headers.get("authorization")).toBe("Bearer t0ken");
    expect(headers.has("content-type")).toBe(false);
  });

  it("needs a name for a plain Blob and takes the one it is given", async () => {
    const names: string[] = [];
    const client = createClient({
      baseUrl: "https://api.example.com",
      fetch: (_input, init) => {
        names.push(((init?.body as FormData).get("file") as File).name);
        return Promise.resolve(json(stored, 201));
      },
    });
    const path = { widgetId: record };

    await expect(
      client.upload("/api/v1/widgets/{widgetId}/files", { path, file: new Blob(["x"]) }),
    ).rejects.toThrow(/pass `name`/);
    await client.upload("/api/v1/widgets/{widgetId}/files", { path, file: new Blob(["x"]), name: "a.txt" });
    expect(names).toEqual(["a.txt"]);
  });

  it("throws an ApiError for a refusal, such as a file over the limit", async () => {
    const client = createClient({
      baseUrl: "https://api.example.com",
      fetch: () =>
        Promise.resolve(
          json(
            { type: "about:blank", title: "Too large", status: 413, code: "Eolent.PayloadTooLarge" },
            413,
            "application/problem+json",
          ),
        ),
    });

    const error = await client
      .upload("/api/v1/widgets/{widgetId}/files", {
        path: { widgetId: record },
        file: new File(["x"], "a.txt"),
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem.code).toBe("Eolent.PayloadTooLarge");
  });

  it("reports progress through XMLHttpRequest and reads the answer", async () => {
    class FakeRequest {
      upload: { onprogress?: (event: { lengthComputable: boolean; loaded: number; total: number }) => void } =
        {};
      onload?: () => void;
      onerror?: () => void;
      onabort?: () => void;
      status = 201;
      responseText = JSON.stringify(stored);
      withCredentials = false;
      sent: unknown;
      headers: Record<string, string> = {};
      open = (): void => undefined;
      setRequestHeader = (name: string, value: string): void => {
        this.headers[name.toLowerCase()] = value;
      };
      getResponseHeader = (): string => "application/json";
      abort = (): void => undefined;
      send = (body: unknown): void => {
        this.sent = body;
        this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 });
        this.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
        this.upload.onprogress?.({ lengthComputable: true, loaded: 10, total: 10 });
        this.onload?.();
      };
    }
    const request = new FakeRequest();
    const client = createClient({
      baseUrl: "https://api.example.com",
      getToken: () => "t0ken",
      xhr: () => request as unknown as XMLHttpRequest,
    });
    const progress: number[] = [];

    const result = await client.upload("/api/v1/widgets/{widgetId}/files", {
      path: { widgetId: record },
      file: new File(["hello"], "note.txt"),
      onProgress: ({ loaded, total }) => progress.push(loaded / total),
    });

    expect(result).toEqual(stored);
    expect(progress).toEqual([0.5, 1]);
    expect(request.headers.authorization).toBe("Bearer t0ken");
    expect(request.headers["content-type"]).toBeUndefined();
    expect(request.sent).toBeInstanceOf(FormData);
  });

  it("rejects at once when the signal is already aborted on the progress path (a request never sent fires no event)", async () => {
    const sent = vi.fn();
    const request = {
      upload: {},
      open: () => undefined,
      setRequestHeader: () => undefined,
      abort: vi.fn(),
      send: sent,
    };
    const client = createClient({
      baseUrl: "https://api.example.com",
      getToken: () => "t0ken",
      xhr: () => request as unknown as XMLHttpRequest,
    });
    const controller = new AbortController();
    controller.abort();

    await expect(
      client.upload("/api/v1/widgets/{widgetId}/files", {
        path: { widgetId: record },
        file: new File(["hello"], "note.txt"),
        onProgress: () => undefined,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("downloads the bytes with the token and reads the name from the header", async () => {
    let headers = new Headers();
    const client = createClient({
      baseUrl: "https://api.example.com",
      getToken: () => "t0ken",
      fetch: (_input, init) => {
        headers = new Headers(init?.headers);
        return Promise.resolve(
          new Response("hello", {
            status: 200,
            headers: {
              "content-type": "text/plain",
              "content-disposition": `attachment; filename="note.txt"; filename*=UTF-8''pozn%C3%A1mka.txt`,
            },
          }),
        );
      },
    });

    const file = await client.download("/api/v1/widgets/{widgetId}/files/{fileId}/content", {
      path: { widgetId: record, fileId: stored.id },
    });

    expect(await file.blob.text()).toBe("hello");
    expect(file.type).toBe("text/plain");
    expect(file.name).toBe("poznámka.txt");
    expect(headers.get("authorization")).toBe("Bearer t0ken");
  });

  it("throws an ApiError when the download is refused", async () => {
    const client = createClient({
      baseUrl: "https://api.example.com",
      fetch: () =>
        Promise.resolve(
          json(
            { type: "about:blank", title: "Not found", status: 404, code: "Eolent.NotFound" },
            404,
            "application/problem+json",
          ),
        ),
    });
    const error = await client
      .download("/api/v1/widgets/{widgetId}/files/{fileId}/content", {
        path: { widgetId: record, fileId: stored.id },
      })
      .catch((e: unknown) => e);
    expect((error as ApiError).problem.status).toBe(404);
  });

  it("reads a content disposition: the extended name first, then the quoted and the bare one", () => {
    expect(dispositionName(null)).toBeUndefined();
    expect(dispositionName(`attachment; filename="a b.txt"`)).toBe("a b.txt");
    expect(dispositionName(`attachment; filename="say \\"hi\\".txt"`)).toBe(`say "hi".txt`);
    expect(dispositionName("attachment; filename=plain.txt")).toBe("plain.txt");
    expect(dispositionName(`attachment; filename*=UTF-8''%E2%82%AC.txt`)).toBe("€.txt");
    expect(dispositionName("attachment")).toBeUndefined();
  });
});
