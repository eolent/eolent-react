import { confirmableWarnings, currentWarningHandler } from "./warnings.ts";
import type { WarningHandler } from "./warnings.ts";
import type { FilterableProperties } from "./generated/filterable.ts";
import type { SortableProperties } from "./generated/sortable.ts";
import type { components, paths } from "./generated/schema.ts";

/** The error format of the API (spec/error-format.md): what every non-success response says. */
export type Problem = components["schemas"]["Problem"];

/** A response that was not a success: the problem details the backend sent, or a synthetic one when the body was not problem details. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: Problem;
  /** True for a refusal of warnings that the person was asked about and did not confirm (spec/warnings.md): the person knows already. */
  declined = false;

  constructor(problem: Problem) {
    super(`${String(problem.status)} ${problem.code}: ${problem.title}`);
    this.name = "ApiError";
    this.status = problem.status;
    this.problem = problem;
  }

  /** The code of the error, for branching: clients branch on the code, never on the title or the detail. */
  get code(): string {
    return this.problem.code;
  }
}

export type Method = "get" | "post" | "put" | "patch" | "delete";

/** The paths of a description (the `paths` interface that openapi-typescript generates) that have an operation for the method. */
export type PathsOf<Ps, M extends Method> = {
  [P in keyof Ps]: M extends keyof Ps[P] ? (Ps[P][M] extends undefined ? never : P) : never;
}[keyof Ps];

/** The paths of the default description (the sample's) that have an operation for the method. */
export type PathsFor<M extends Method> = PathsOf<paths, M>;

type OperationOf<Ps, P extends keyof Ps, M extends Method> = M extends keyof Ps[P] ? Ps[P][M] : never;

type PathParameters<O> = O extends { parameters: { path: infer T } } ? T : never;
type QueryParameters<O> = O extends { parameters: { query?: infer Q } } ? Exclude<Q, undefined> : never;

// Only the header parameters the description marks as required become required options; optional ones (`"X-Trace"?: string`) stay optional.
type RequiredHeaders<H> = { [K in keyof H as object extends Pick<H, K> ? never : K]: H[K] };
type HeaderParameters<O> = O extends { parameters: { header: infer H } }
  ? [keyof RequiredHeaders<H>] extends [never]
    ? never
    : RequiredHeaders<H>
  : never;

type BodyContent<O> = O extends { requestBody: { content: infer C } } ? C[keyof C] : never;
// An operation whose request body is optional (`requestBody?:` in the generated types, such as the reset of a sign-in with its optional address) takes `body` but does not require it.
type OptionalBodyContent<O> = [BodyContent<O>] extends [never]
  ? O extends { requestBody?: { content: infer C } }
    ? C[keyof C]
    : never
  : never;

type SuccessStatus = 200 | 201 | 202;
type ResponseBody<O> = O extends { responses: infer R }
  ? {
      [S in keyof R & SuccessStatus]: R[S] extends { content: { "application/json": infer B } }
        ? B
        : undefined;
    }[keyof R & SuccessStatus]
  : never;

type Required_<K extends string, V> = [V] extends [never] ? unknown : Record<K, V>;
type Optional_<K extends string, V> = [V] extends [never] ? unknown : Partial<Record<K, V>>;

/**
 * The options of a call, as far as the operation needs them: `path` when it has path parameters, `body` when it takes one, `query` for its query parameters, and `filter` for the
 * `filter[property]` parameters of a list (spec/api-conventions.md section 5; a list means "any of"; a key such as `"occurredAt[gte]"` is a range bound), and `sort`
 * for the ordered property names of a list (`["-createdAt", "name"]`: a leading `-` means descending, the first name sorts first).
 */
export type RequestOptions<
  O,
  P extends string = string,
  F = FilterableProperties,
  S = SortableProperties,
> = Required_<"path", PathParameters<O>> &
  Optional_<"query", QueryParameters<O>> &
  Required_<"body", BodyContent<O>> &
  Optional_<"body", OptionalBodyContent<O>> &
  FilterOption<P, F> &
  SortOption<P, S> &
  HeaderOption<O> & {
    signal?: AbortSignal;
  };

type FilterValue = string | number | boolean | readonly (string | number | boolean)[];
type RangeOperator = "gte" | "gt" | "lte" | "lt";
type FilterKey<F extends string> = F | `${F}[${RangeOperator}]`;

// An operation that declares header parameters (If-Match on a change, spec/api-conventions.md section 7) requires them in `headers`; the others take optional extra headers.
type HeaderOption<O> = [HeaderParameters<O>] extends [never]
  ? { headers?: Record<string, string> }
  : { headers: HeaderParameters<O> & Record<string, string> };

// The filter option exists for the lists that declare filterable properties (x-eolent-filterable), and its keys are those properties, each also with a range operator (spec/api-conventions.md section 5 defines gte, gt, lte and lt for filters in general and the description does not say which properties are ordered, so the type offers them on every filterable property and the backend answers a bound that does not apply with a validation error).
type FilterOption<P extends string, F> = P extends keyof F
  ? F[P] extends string
    ? { filter?: Partial<Record<FilterKey<F[P]>, FilterValue>> }
    : unknown
  : unknown;

/** A sort key of a list: a sortable property, or `-` and the property for the descending order (spec/api-conventions.md section 5). */
export type SortKey<S extends string> = S | `-${S}`;

// The sort option exists for the lists that declare sortable properties (x-eolent-sortable). It is sent as the `sort` query parameter, comma-separated, and takes the place of `query.sort`.
type SortOption<P extends string, S> = P extends keyof S
  ? S[P] extends string
    ? { sort?: readonly SortKey<S[P]>[] }
    : unknown
  : unknown;

/**
 * What `upload` takes: the path parameters the operation has, the `file`, and optionally the name it gets on the record, extra headers, a signal and a function that is told how much has been sent.
 */
export type UploadOptions<O> = Required_<"path", PathParameters<O>> & {
  /** The file to send. */
  file: Blob;
  /** The name the file has on the record; the file's own name (`File.name`) when left out. A plain `Blob` has none, so it needs this. */
  name?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Called while the bytes go (not for a body the browser sends in one piece without telling): how many bytes of the request have gone and how many there are. */
  onProgress?: (progress: { readonly loaded: number; readonly total: number }) => void;
};

/** What `download` takes: the path parameters the operation has, extra headers and a signal. */
export type DownloadOptions<O> = Required_<"path", PathParameters<O>> & {
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

/** A file that `download` read: its bytes, the media type the backend gave it and the name its `Content-Disposition` header carried, when it did. */
export interface Downloaded {
  readonly blob: Blob;
  readonly type: string;
  readonly name: string | undefined;
}

export interface ClientOptions {
  /** The base URL of the backend, for example `https://api.example.com`. */
  baseUrl: string;
  /** The bearer token of the caller, read for each request (so a refreshed token is used at once). */
  getToken?: () => string | undefined | Promise<string | undefined>;
  /** The tenant to name in `X-Eolent-Tenant`, for a host principal acting within a tenant. */
  getTenant?: () => string | undefined;
  /** The language to ask for in `Accept-Language`. */
  getLanguage?: () => string | undefined;
  /** The `fetch` to use; the global one by default. */
  fetch?: typeof fetch;
  /** The `XMLHttpRequest` to use for an upload that reports its progress (`fetch` cannot); the global one by default. */
  xhr?: () => XMLHttpRequest;
  /**
   * Whether the browser sends its cookies with each request (`fetch`'s `credentials`); `fetch`'s own default (`same-origin`) when left out. An application behind a proxy that signs people in and adds the bearer
   * token (`@eolent/core/proxy`) passes `include`, so the proxy's session cookie goes with each request. The API is expected on the same origin; one on another origin must also answer CORS with `Access-Control-Allow-Credentials: true` and the exact origin, or the browser withholds its answers.
   */
  credentials?: RequestCredentials;
  /**
   * Called when the backend answers `401`, before the error is thrown: the application learns that the token it sent was refused (it was revoked, or the session ended) and can end the session instead of showing an error on every page.
   * Whether the call carried a token is told in `sentToken`: a `401` for a call without one only says that nobody is signed in. A failure of this callback does not change the error that is thrown.
   */
  onUnauthorized?: (info: { readonly sentToken: boolean }) => void | Promise<void>;
  /**
   * Asks the person about warnings (hub spec/warnings.md), in place of the handler of `setWarningHandler`. When the backend refuses a request only with warnings that may be confirmed and the answer is `true`,
   * the client sends the same request again with `Eolent-Confirm` and, where the request had an `Idempotency-Key`, a new one.
   */
  confirmWarnings?: WarningHandler;
  /**
   * Reads the body of a response that was not a success, for a backend whose errors are not Eolent problem details (a surface with its own error shape next to the Eolent one, `{"errors": {...}}`, say).
   * It gets the status, the text of the body and its content type, and returns the {@link Problem} to throw, or `undefined` to leave the body to the default reading (problem details, or a synthetic `Eolent.Unexpected`).
   * It runs for every response that is not a success, so it also gets what is not JSON: an empty body, a proxy's HTML page, a `5xx` text. It must decline (return `undefined`) for what it does not recognise.
   * A value without a string `code` and a numeric `status` counts as a refusal, and so does a function that throws; the `status` of the thrown error is always the HTTP status of the response, whatever the parser returned: the default reading applies, and the failure is not reported, so a parser that matters should log inside itself.
   */
  parseError?: (response: {
    readonly status: number;
    readonly text: string;
    readonly contentType: string;
  }) => Problem | undefined;
}

type Args<Ps, F, S, M extends Method, P extends PathsOf<Ps, M> & keyof Ps & string> =
  object extends RequestOptions<OperationOf<Ps, P, M>, P, F, S>
    ? [options?: RequestOptions<OperationOf<Ps, P, M>, P, F, S>]
    : [options: RequestOptions<OperationOf<Ps, P, M>, P, F, S>];

/**
 * The client of a description: `Ps` is the `paths` interface that openapi-typescript generated, `F` the filterable properties by path (`generated/filterable.ts`), `S` the sortable ones (`generated/sortable.ts`; none by default, so a client typed with two parameters has no typed `sort`). {@link Client} is the one of the default
 * description; a backend with other modules makes its own with `createClientFor`.
 */
export interface ClientOf<Ps, F, S = unknown> {
  get: <P extends PathsOf<Ps, "get"> & keyof Ps & string>(
    path: P,
    ...args: Args<Ps, F, S, "get", P>
  ) => Promise<ResponseBody<OperationOf<Ps, P, "get">>>;
  post: <P extends PathsOf<Ps, "post"> & keyof Ps & string>(
    path: P,
    ...args: Args<Ps, F, S, "post", P>
  ) => Promise<ResponseBody<OperationOf<Ps, P, "post">>>;
  put: <P extends PathsOf<Ps, "put"> & keyof Ps & string>(
    path: P,
    ...args: Args<Ps, F, S, "put", P>
  ) => Promise<ResponseBody<OperationOf<Ps, P, "put">>>;
  patch: <P extends PathsOf<Ps, "patch"> & keyof Ps & string>(
    path: P,
    ...args: Args<Ps, F, S, "patch", P>
  ) => Promise<ResponseBody<OperationOf<Ps, P, "patch">>>;
  delete: <P extends PathsOf<Ps, "delete"> & keyof Ps & string>(
    path: P,
    ...args: Args<Ps, F, S, "delete", P>
  ) => Promise<ResponseBody<OperationOf<Ps, P, "delete">>>;
  /**
   * Sends one file as `multipart/form-data` (the part is named `file`, as the operation of a file on a record wants it) and returns the answer's body. The bearer token, tenant and language are sent as for every call, and an answer that is not a success is an `ApiError`.
   * With `onProgress` the bytes go through `XMLHttpRequest`, because `fetch` cannot tell how far an upload has got.
   */
  upload: <P extends PathsOf<Ps, "post"> & keyof Ps & string>(
    path: P,
    options: UploadOptions<OperationOf<Ps, P, "post">>,
  ) => Promise<ResponseBody<OperationOf<Ps, P, "post">>>;
  /** Reads a file: the answer of a `GET` that is not JSON, with the bearer token the browser cannot add to a plain link. */
  download: <P extends PathsOf<Ps, "get"> & keyof Ps & string>(
    path: P,
    ...args: object extends DownloadOptions<OperationOf<Ps, P, "get">>
      ? [options?: DownloadOptions<OperationOf<Ps, P, "get">>]
      : [options: DownloadOptions<OperationOf<Ps, P, "get">>]
  ) => Promise<Downloaded>;
}

/** The client of the default description (the sample's golden file, `openapi/v1.json`). */
export type Client = ClientOf<paths, FilterableProperties, SortableProperties>;

type Scalar = string | number | boolean;

interface Untyped {
  path?: Record<string, Scalar | null | undefined>;
  query?: Record<string, Scalar | readonly Scalar[] | null | undefined>;
  body?: unknown;
  filter?: Record<string, Scalar | readonly Scalar[]>;
  sort?: readonly string[];
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function fill(template: string, parameters: Untyped["path"]): string {
  return template.replace(/\{([^{}]+)\}/g, (_match, name: string) => {
    const value = parameters?.[name];
    if (value === undefined || value === null) {
      throw new TypeError(`The path ${template} needs the parameter ${name}.`);
    }
    return encodeURIComponent(String(value));
  });
}

function queryString(query: Untyped["query"], filter: Untyped["filter"], sort: Untyped["sort"]): string {
  const pairs: string[] = [];
  const add = (name: string, value: Scalar | readonly Scalar[] | null | undefined): void => {
    if (value === undefined || value === null) {
      return;
    }
    const text = Array.isArray(value) ? value.map(String).join(",") : String(value);
    pairs.push(
      `${encodeURIComponent(name).replace(/%5B/gi, "[").replace(/%5D/gi, "]")}=${encodeURIComponent(text)}`,
    );
  };
  for (const [name, value] of Object.entries(query ?? {})) {
    // A sort option with names replaces a hand-written query.sort, so that the one order is sent once; an empty one leaves it alone.
    if (name !== "sort" || sort === undefined || sort.length === 0) {
      add(name, value);
    }
  }
  if (sort !== undefined && sort.length > 0) {
    add("sort", sort);
  }
  for (const [property, value] of Object.entries(filter ?? {})) {
    // filter[occurredAt][gte] is written "occurredAt[gte]": the property name and the operator.
    const bracket = property.indexOf("[");
    add(
      bracket < 0 ? `filter[${property}]` : `filter[${property.slice(0, bracket)}]${property.slice(bracket)}`,
      value,
    );
  }
  return pairs.length === 0 ? "" : `?${pairs.join("&")}`;
}

interface UntypedUpload extends Untyped {
  file: Blob;
  name?: string | undefined;
  onProgress?: ((progress: { readonly loaded: number; readonly total: number }) => void) | undefined;
}

/** The name in a `Content-Disposition` header: `filename*` (RFC 6266, UTF-8) when it is there, otherwise `filename`. */
export function dispositionName(value: string | null): string | undefined {
  if (value === null) {
    return undefined;
  }
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(value)?.[1];
  if (extended !== undefined) {
    try {
      return decodeURIComponent(extended);
    } catch {
      // A name that is not valid percent-encoding falls back to the plain one.
    }
  }
  const quoted = /filename="((?:[^"\\]|\\.)*)"/i.exec(value)?.[1];
  return quoted === undefined ? /filename=([^;]+)/i.exec(value)?.[1]?.trim() : quoted.replace(/\\(.)/g, "$1");
}

// The request of an upload that reports its progress: `fetch` cannot, `XMLHttpRequest` can.
function sendWithProgress(
  options: ClientOptions,
  url: string,
  headers: Record<string, string>,
  form: FormData,
  given: UntypedUpload,
): Promise<{ status: number; text: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    const request = options.xhr?.() ?? new XMLHttpRequest();
    request.open("POST", url);
    for (const [name, value] of Object.entries(headers)) {
      request.setRequestHeader(name, value);
    }
    if (options.credentials === "include") {
      request.withCredentials = true;
    }
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        given.onProgress?.({ loaded: event.loaded, total: event.total });
      }
    };
    request.onload = () => {
      resolve({
        status: request.status,
        text: request.responseText,
        contentType: request.getResponseHeader("content-type") ?? "",
      });
    };
    request.onerror = () => {
      reject(new TypeError("The upload failed: the request did not reach the server."));
    };
    request.onabort = () => {
      reject(new DOMException("The upload was cancelled.", "AbortError"));
    };
    if (given.signal) {
      if (given.signal.aborted) {
        // abort() on a request that was never sent fires no event, so the promise is settled here.
        reject(new DOMException("The upload was cancelled.", "AbortError"));
        return;
      }
      given.signal.addEventListener("abort", () => {
        request.abort();
      });
    }
    request.send(form);
  });
}

// A relative base URL is resolved against this placeholder, so the same comparison serves an absolute and a relative one.
const relativeReference = "http://relative.invalid";

/**
 * Whether `url` goes to the origin of `base` (hub ADR 0022, decision 3: the access token is sent only to the application's own API). A path that would leave it, such as
 * `//other.example/x` after a relative base or `@other.example/x` after an absolute one, does not.
 */
export function sameOrigin(base: string, url: string): boolean {
  try {
    return (
      new URL(url, relativeReference).origin === new URL(base === "" ? "/" : base, relativeReference).origin
    );
  } catch {
    return false;
  }
}

function problemOf(status: number, text: string, contentType: string): Problem {
  if (contentType.includes("json")) {
    try {
      const parsed = JSON.parse(text) as Partial<Problem>;
      if (typeof parsed.code === "string" && typeof parsed.title === "string") {
        return { type: `urn:eolent:error:${parsed.code}`, traceId: "", ...parsed, status } as Problem;
      }
    } catch {
      // Not JSON after all: fall through to the synthetic problem.
    }
  }
  return {
    type: "urn:eolent:error:Eolent.Unexpected",
    title: "The response was not an Eolent error",
    status,
    code: "Eolent.Unexpected",
    traceId: "",
    detail: text.slice(0, 200),
  };
}

/**
 * The `If-Match` value for a change of a versioned resource: its `version` in double quotes, the same as the `ETag` the backend sent
 * (spec/api-conventions.md section 7). The client returns response bodies and not headers, so this is how a caller gets the value: `headers: { "If-Match": ifMatch(widget) }`.
 */
export function ifMatch(resource: { readonly version: string }): string {
  return `"${resource.version}"`;
}

/**
 * Creates a client typed by a description: `client.get("/api/v1/widgets", { query: { limit: 10 } })`. The path, the options and the result are typed from the description the types were generated from, so a path that
 * does not exist, a missing path parameter or a wrong body is a compile error. A response that is not a success throws an {@link ApiError}; a `204` returns `undefined`.
 */
export function createClientFor<Ps, F, S = unknown>(options: ClientOptions): ClientOf<Ps, F, S> {
  // Trailing slashes are cut by a loop, not by a regular expression that backtracks on a long run of them.
  let base = options.baseUrl;
  while (base.endsWith("/")) {
    base = base.slice(0, -1);
  }

  // The address and the headers every call has: the origin check comes first, so that the token is never read for a request that leaves the origin.
  const prepare = async (
    template: string,
    given: Untyped | undefined,
    accept: string,
    query = "",
  ): Promise<{
    readonly url: string;
    readonly headers: Record<string, string>;
    readonly token: string | undefined;
  }> => {
    const url = `${base}${fill(template, given?.path)}${query}`;
    // Checked before the token is read: the token never reaches a request to another origin (hub ADR 0022). An outside service is called with createServiceClient.
    if (!sameOrigin(base, url)) {
      throw new TypeError(
        `The Eolent client sends requests only to the origin of its baseUrl, and ${template} leaves it. Call an outside service through an operation of your module, or with createServiceClient.`,
      );
    }
    const headers: Record<string, string> = { accept, ...given?.headers };
    const token = await options.getToken?.();
    if (token) {
      headers.authorization = `Bearer ${token}`;
    }
    const tenant = options.getTenant?.();
    if (tenant) {
      headers["x-eolent-tenant"] = tenant;
    }
    const language = options.getLanguage?.();
    if (language) {
      headers["accept-language"] = language;
    }
    return { url, headers, token };
  };

  // What a response that is not a success becomes: the callback for a 401, then the parser of the backend's errors, then the default reading.
  const reject = (status: number, text: string, contentType: string, token: string | undefined): never => {
    if (status === 401) {
      try {
        // An async callback (one that calls `invalidate`, say) must not leave a rejection unhandled, and must not hide the 401.
        void Promise.resolve(options.onUnauthorized?.({ sentToken: Boolean(token) })).catch(() => undefined);
      } catch {
        // The callback must not hide the 401 that the caller gets.
      }
    }
    let custom: Problem | undefined;
    try {
      const candidate = options.parseError?.({ status, text, contentType });
      // What a parser returns is checked for the two members that callers branch on: a value without them is a refusal to read, not an error to throw. The HTTP status is the authority, as in the default reading.
      if (candidate && typeof candidate.code === "string" && typeof candidate.status === "number") {
        custom = { ...candidate, status };
      }
    } catch {
      // A failing parser must not hide the error: the default reading applies.
    }
    throw new ApiError(custom ?? problemOf(status, text, contentType));
  };

  const call = async (method: Method, template: string, given: Untyped | undefined): Promise<unknown> => {
    const { url, headers, token } = await prepare(
      template,
      given,
      "application/json, application/problem+json",
      queryString(given?.query, given?.filter, given?.sort),
    );
    const init: RequestInit = { method: method.toUpperCase(), headers };
    if (options.credentials !== undefined) {
      init.credentials = options.credentials;
    }
    if (given?.body !== undefined) {
      init.body = JSON.stringify(given.body);
      // A change by JSON Merge Patch says so (spec/api-conventions.md section 3); every other body is JSON.
      headers["content-type"] ??= method === "patch" ? "application/merge-patch+json" : "application/json";
    }
    if (given?.signal) {
      init.signal = given.signal;
    }
    const confirmed = new Set<string>();
    // The caller's idempotency keys as given: a confirmed request's key is made from them.
    const idempotency = Object.entries(headers).filter(([name]) => name.toLowerCase() === "idempotency-key");
    let response: Response;
    let text: string;
    for (;;) {
      response = await (options.fetch ?? fetch)(url, init);

      if (response.status === 204) {
        return undefined;
      }
      text = await response.text();
      if (response.ok) {
        break;
      }
      try {
        return reject(response.status, text, response.headers.get("content-type") ?? "", token);
      } catch (error) {
        const ask = options.confirmWarnings ?? currentWarningHandler();
        const warnings = error instanceof ApiError ? confirmableWarnings(error.problem) : undefined;
        if (!(error instanceof ApiError) || warnings === undefined || ask === undefined || method === "get") {
          throw error;
        }
        if (!(await ask(warnings)) || given?.signal?.aborted === true) {
          error.declined = true;
          throw error;
        }
        for (const warning of warnings) {
          confirmed.add(warning.confirm);
        }
        headers["eolent-confirm"] = [...confirmed].join(", ");
        // Another request than the refused one, so it has its own key (spec/warnings.md section 3), and the same one every
        // time: a retry with the caller's key that confirms the same warnings finds the answer of the request already done.
        for (const [name, key] of idempotency) {
          headers[name] = confirmedKey(key, confirmed);
        }
      }
    }
    if (text.length === 0) {
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      // A success that is not JSON (a proxy's page answered with 200, say) is still an error of this client, never a raw SyntaxError.
      throw new ApiError(problemOf(response.status, text, "text/plain"));
    }
  };

  const upload = async (template: string, given: UntypedUpload): Promise<unknown> => {
    const { url, headers, token } = await prepare(
      template,
      given,
      "application/json, application/problem+json",
    );
    const form = new FormData();
    const name = given.name ?? (given.file instanceof File ? given.file.name : undefined);
    if (name === undefined) {
      throw new TypeError("A Blob has no name: pass `name` to upload it.");
    }
    form.append("file", given.file, name);
    // The content type is the browser's: it adds the boundary of the form.
    let status: number;
    let text: string;
    let contentType: string;
    if (given.onProgress === undefined) {
      const init: RequestInit = { method: "POST", headers, body: form };
      if (options.credentials !== undefined) {
        init.credentials = options.credentials;
      }
      if (given.signal) {
        init.signal = given.signal;
      }
      const response = await (options.fetch ?? fetch)(url, init);
      status = response.status;
      text = await response.text();
      contentType = response.headers.get("content-type") ?? "";
    } else {
      ({ status, text, contentType } = await sendWithProgress(options, url, headers, form, given));
    }
    if (status < 200 || status >= 300) {
      return reject(status, text, contentType, token);
    }
    if (text.length === 0) {
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ApiError(problemOf(status, text, "text/plain"));
    }
  };

  const download = async (template: string, given?: Untyped): Promise<Downloaded> => {
    const { url, headers, token } = await prepare(template, given, "*/*, application/problem+json");
    const init: RequestInit = { method: "GET", headers };
    if (options.credentials !== undefined) {
      init.credentials = options.credentials;
    }
    if (given?.signal) {
      init.signal = given.signal;
    }
    const response = await (options.fetch ?? fetch)(url, init);
    if (!response.ok) {
      return reject(
        response.status,
        await response.text(),
        response.headers.get("content-type") ?? "",
        token,
      );
    }
    return {
      blob: await response.blob(),
      type: response.headers.get("content-type") ?? "application/octet-stream",
      name: dispositionName(response.headers.get("content-disposition")),
    };
  };

  const on = (method: Method) => (path: string, given?: Untyped) => call(method, path, given);
  return {
    upload,
    download,
    get: on("get"),
    post: on("post"),
    put: on("put"),
    patch: on("patch"),
    delete: on("delete"),
  } as unknown as ClientOf<Ps, F, S>;
}

/** Creates the client of the default description (the sample's golden file); a backend with other modules makes its own with `createClientFor`. */
export function createClient(options: ClientOptions): Client {
  return createClientFor<paths, FilterableProperties, SortableProperties>(options);
}

// A UUID-shaped key made from the caller's key and what was confirmed: the same input gives the same key. It is not a secret, so a
// plain hash (FNV-1a in two lanes) will do; `crypto.subtle` does not exist on a page served without HTTPS.
function confirmedKey(key: string, confirmed: ReadonlySet<string>): string {
  const text = JSON.stringify([key, ...[...confirmed].sort()]);
  const lanes = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b].map((seed) => {
    let hash = seed;
    for (let i = 0; i < text.length; i += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  });
  const hex = lanes.join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
