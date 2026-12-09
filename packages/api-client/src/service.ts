import { sameOrigin } from "./client.ts";

/**
 * A response of an outside service that was not a success. `body` holds the start of what the service sent (at most 200 characters), for a log or a developer, not for the screen:
 * an outside service's own error text is never shown to the user as it is (hub ADR 0022, decision 7).
 */
export class ServiceError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string) {
    super(`The outside service answered ${String(status)}`);
    this.name = "ServiceError";
    this.status = status;
    this.body = body.slice(0, 200);
  }
}

export interface ServiceClientOptions {
  /** The origin and base path of the outside service, for example `https://maps.example.com/v1`. Every request stays on this origin. */
  baseUrl: string;
  /**
   * The credential for this service, read for each request and sent as `Authorization: Bearer`: a token from the person's own sign-in to the service. Never the Eolent session's token
   * (hub ADR 0022, decision 3); a key the service issues for browsers usually goes in `headers` or `query` instead, as the service documents.
   */
  getToken?: () => string | undefined | Promise<string | undefined>;
  /** Headers sent with every request, for example a browser key's header. */
  headers?: Record<string, string>;
  /** The `fetch` to use; the global one by default. */
  fetch?: typeof fetch;
  /** How long a request may take before it is cancelled, in milliseconds; 10 seconds by default. */
  timeoutMs?: number;
}

type Scalar = string | number | boolean;

/** The options of one request to an outside service. */
export interface ServiceRequest {
  /** Query parameters; `undefined` and `null` values are left out, a list is sent comma-separated. */
  query?: Record<string, Scalar | readonly Scalar[] | null | undefined>;
  /** A body, sent as JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** A client of one outside service: each method takes a path under the `baseUrl` and returns the parsed JSON body (`undefined` for an empty one). */
export interface ServiceClient {
  get: <T = unknown>(path: string, request?: ServiceRequest) => Promise<T>;
  post: <T = unknown>(path: string, request?: ServiceRequest) => Promise<T>;
  put: <T = unknown>(path: string, request?: ServiceRequest) => Promise<T>;
  patch: <T = unknown>(path: string, request?: ServiceRequest) => Promise<T>;
  delete: <T = unknown>(path: string, request?: ServiceRequest) => Promise<T>;
}

function queryString(query: ServiceRequest["query"]): string {
  const pairs: string[] = [];
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) {
      continue;
    }
    const text = Array.isArray(value) ? value.map(String).join(",") : String(value);
    pairs.push(`${encodeURIComponent(name)}=${encodeURIComponent(text)}`);
  }
  return pairs.length === 0 ? "" : `?${pairs.join("&")}`;
}

/**
 * Creates a client for an outside service that a screen calls from the browser (route A of hub ADR 0022): a service that needs no secret, whose answer the server does not trust,
 * and that accepts calls from the application's origin. Anything else goes through an operation of the module. The client has no access to the Eolent session: it sends only
 * the credential its own `getToken` or `headers` give, never the browser's cookies (`credentials: "omit"`), and only to the origin of `baseUrl`. The origin must also be allowed
 * by the deployment's Content Security Policy (`connect-src`). A response that is not a success throws a {@link ServiceError}; a request that takes longer than `timeoutMs` is
 * cancelled and rejects with the `TimeoutError` of `fetch`.
 */
export function createServiceClient(options: ServiceClientOptions): ServiceClient {
  let base = options.baseUrl;
  while (base.endsWith("/")) {
    base = base.slice(0, -1);
  }
  const timeout = options.timeoutMs ?? 10_000;

  const call = async (
    method: string,
    path: string,
    request: ServiceRequest | undefined,
  ): Promise<unknown> => {
    const url = `${base}${path}${queryString(request?.query)}`;
    if (!sameOrigin(base, url)) {
      throw new TypeError(`The request ${path} leaves the origin of the service's baseUrl.`);
    }
    // Names are lower-cased, so a header given as `Content-Type` or `Authorization` replaces ours instead of being sent twice.
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries({
      accept: "application/json",
      ...options.headers,
      ...request?.headers,
    })) {
      headers[name.toLowerCase()] = value;
    }
    const token = await options.getToken?.();
    if (token) {
      headers.authorization = `Bearer ${token}`;
    }
    const timer = AbortSignal.timeout(timeout);
    const init: RequestInit = {
      method,
      headers,
      credentials: "omit",
      signal: request?.signal ? AbortSignal.any([request.signal, timer]) : timer,
    };
    if (request?.body !== undefined) {
      init.body = JSON.stringify(request.body);
      headers["content-type"] ??= "application/json";
    }
    const response = await (options.fetch ?? fetch)(url, init);
    const text = response.status === 204 ? "" : await response.text();
    if (!response.ok) {
      throw new ServiceError(response.status, text);
    }
    if (text.length === 0) {
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ServiceError(response.status, text);
    }
  };

  const on =
    (method: string) =>
    <T>(path: string, request?: ServiceRequest): Promise<T> =>
      call(method, path, request) as Promise<T>;
  return { get: on("GET"), post: on("POST"), put: on("PUT"), patch: on("PATCH"), delete: on("DELETE") };
}
