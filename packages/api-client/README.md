# @eolent/api-client

A small typed fetch client over the types generated from a backend's OpenAPI description. No runtime dependency.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/api-client
```

```ts
import { createClient } from "@eolent/api-client";
```

## Using it

`createClientFor<Paths, Filterable>(options)` makes a client typed by an OpenAPI description: `Paths` is the `paths` interface that `openapi-typescript` generated, `Filterable` the filterable properties by path. A path that does not exist, a missing path parameter or a wrong body is a compile error. `createClient(options)` is the same for the sample's description.

```ts
import { createClientFor } from "@eolent/api-client";
import type { FilterableProperties } from "./generated/filterable.ts";
import type { paths } from "./generated/schema.ts";

const client = createClientFor<paths, FilterableProperties>({
  baseUrl: "https://api.example.com",
  getToken: () => session.getToken(), // read for every request, so a renewed token is used at once
});
const page = await client.get("/api/v1/widgets", { query: { limit: 10 } });
await client.patch("/api/v1/widgets/{widgetId}", {
  path: { widgetId: id },
  body,
  headers: { "If-Match": ifMatch(widget) },
});
```

A response that is not a success throws `ApiError` (`error.problem` has `code`, `status`, `title`, `detail`, `traceId`; branch on `code`, never on the text). A change of a versioned resource sends `If-Match` (`ifMatch(resource)` builds it from `version`); a create that may be repeated sends an `Idempotency-Key`.

### Files: `upload` and `download`

A file on a record (hub `spec/files.md`) is not JSON, so it has two calls of its own. Both send the token, the tenant and the language as every call does, stay on the origin of `baseUrl`, and throw an `ApiError` for a refusal (a file over the limit is `413`).

```ts
const stored = await client.upload("/api/v1/contracts/{contractId}/files", {
  path: { contractId },
  file, // a File from an <input type="file">; a plain Blob also needs `name`
  onProgress: ({ loaded, total }) => setPercent((loaded / total) * 100), // optional; goes through XMLHttpRequest
  signal: controller.signal, // aborts the upload
});

const { blob, name } = await client.download("/api/v1/contracts/{contractId}/files/{fileId}/content", {
  path: { contractId, fileId },
});
```

A download is a `fetch` with the bearer token and not a link, because a browser sends no `Authorization` header with a link. Save it with an object URL (the shell's `RecordFiles` does).

### Outside services: `createServiceClient`

The Eolent client sends requests only to the origin of its `baseUrl`: a path that would leave it (`//other.example/...` after a relative base, `@other.example/...` after an absolute one) throws a `TypeError` before the token is read, so the Eolent token never reaches another service (hub ADR 0022). An outside service is called through an operation of your module by default. A screen calls one from the browser only when it needs no secret, the server does not trust the answer and the service accepts the application's origin; then with its own client:

```ts
import { createServiceClient } from "@eolent/api-client";

const maps = createServiceClient({
  baseUrl: "https://maps.example.com/v1",
  headers: { "x-api-key": browserKey },
});
const { suggestions } = await maps.get<{ suggestions: string[] }>("/suggest", { query: { q: typed } });
```

It sends only what its own `getToken` and `headers` give, never the browser's cookies, stays on the origin of its `baseUrl`, and cancels a request after `timeoutMs` (10 seconds). A failure throws `ServiceError`, whose `body` is for a log, not for the screen. The service's origin must be in the deployment's `connect-src` (`WEB_CONNECT_ORIGINS` of a generated web project).

### `parseError`: a backend whose errors are not Eolent problem details

`ClientOptions.parseError` reads the body of a response that was not a success, for a backend whose error bodies have another shape (a surface with its own format next to the Eolent one, `{"errors": {...}}`, say). It gets `{ status, text, contentType }` and returns the `Problem` to throw, or `undefined` to leave the body to the default reading. It runs for every failed response, so it must decline what it does not recognise (an empty body, a proxy's HTML page). The status of the thrown error is always the HTTP status of the response.

```ts
const client = createClientFor<paths, FilterableProperties>({
  baseUrl,
  getToken: () => session.getToken(),
  parseError: ({ status, text, contentType }) => {
    if (!contentType.includes("json")) return undefined;
    const errors = (JSON.parse(text) as { errors?: Record<string, string[]> }).errors;
    if (errors === undefined) return undefined;
    const [field, messages = []] = Object.entries(errors)[0] ?? [];
    return {
      type: "about:blank",
      title: "Request failed",
      status,
      code: `Backend.${field ?? "Error"}`,
      detail: messages.join(", "),
      traceId: "",
    };
  },
});
```

The client sends `Authorization: Bearer <token>` whenever `getToken` returns a token (a call without one sends no `Authorization` header, and a `401` for it only says that nobody is signed in: `onUnauthorized` is told so by `sentToken`).

### Warnings that a person may confirm

A rule of the backend can refuse a request with a warning (hub `spec/warnings.md`): a `400 Eolent.Validation` whose items carry a key, `confirm`. When every item has one, the client asks the handler and, on `true`, sends the same request again with `Eolent-Confirm` and a new `Idempotency-Key`; the call then resolves as if nothing had happened. With `false` it throws the refusal, with `declined` set. An item without a key is an error (or a warning that this person may not confirm), and nobody is asked. The handler is `confirmWarnings` of `createClient`, else the one of `setWarningHandler`, which `@eolent/shell` sets. It must ask a person: a program that integrates with a backend does not confirm on its own. A file upload is not asked about.

## API

### `@eolent/api-client`

- `setWarningHandler` (function): Sets who asks the person about warnings, for every client without `confirmWarnings`; returns the function that takes it back.
- `confirmableWarnings` (function): The warnings of a problem that can be confirmed, or undefined: a validation refusal in which every item has a key.
- `Warning` (interface): One warning: `code`, `detail`, `pointer`, `confirm`.
- `WarningHandler` (type): `(warnings) => Promise<boolean>`: `true` sends the request again.
- `ApiError` (class): A response that was not a success: the problem details the backend sent, or a synthetic one when the body was not problem details.
- `createClient` (function): Creates the client of the default description (the sample's description); a backend with other modules makes its own with `createClientFor`.
- `createClientFor` (function): Creates a client typed by a description: `client.get("/api/v1/widgets", { query: { limit: 10 } })`. The path, the options and the result are typed from the description the types were generated from, so a path that does not exist, a missing path parameter or a wrong body is a compile error. A response that is not a success throws an `ApiError`; a `204` returns `undefined`.
- `dispositionName` (function): The file name in a `Content-Disposition` header (`filename*` in UTF-8 first, then `filename`), or `undefined`; `download` uses it.
- `ifMatch` (function): The `If-Match` value for a change of a versioned resource: its `version` in double quotes, the same as the `ETag` the backend sent (spec/api-conventions.md section 7). The client returns response bodies and not headers, so this is how a caller gets the value: `headers: { "If-Match": ifMatch(widget) }`.
- `createServiceClient` (function): Creates a client for an outside service that a screen calls from the browser (hub ADR 0022, route A): `get`, `post`, `put`, `patch`, `delete` of a path under `baseUrl`, returning the parsed JSON. No Eolent session, no cookies (`credentials: "omit"`), only the origin of `baseUrl`, a timeout (`timeoutMs`, 10 seconds).
- `ServiceError` (class): A response of an outside service that was not a success, or a success that was not JSON: `status` and `body` (at most 200 characters, for a log; never shown to the user as it is).
- `ServiceClient` (interface): The client `createServiceClient` returns; each method takes a path and a `ServiceRequest` and returns the body typed as the caller says (`get<T>`).
- `ServiceClientOptions` (interface): The options of `createServiceClient`: `baseUrl`, `getToken` (the person's token for that service, never the Eolent session's), `headers` (a browser key's header, say), `fetch`, `timeoutMs`.
- `ServiceRequest` (interface): The options of one request to an outside service: `query`, `body` (sent as JSON), `headers`, `signal`.
- `Client` (type): The client of the default description (the sample's description, `openapi/v1.json` in the kit's source repository; the file is not in the package).
- `ClientOf` (interface): The client of a description: `Ps` is the `paths` interface that openapi-typescript generated, `F` the filterable properties by path (`generated/filterable.ts`). `Client` is the one of the default description; a backend with other modules builds its own with `createClientFor`.
- `ClientOptions` (interface): The options of `createClient` and `createClientFor`: `baseUrl` (requests never leave its origin), `getToken`, `getTenant`, `getLanguage`, `fetch`, `credentials` (`fetch`'s own, `include` behind a proxy that signs people in with a cookie), `onUnauthorized` (called on a `401` with `{ sentToken }`, whether the call carried a token; the application ends its session there) and `parseError` (see the section above).
- `Downloaded` (interface): A file that `download` read: `blob`, `type` (the media type the backend gave it) and `name` (from its `Content-Disposition`, when it had one).
- `DownloadOptions` (type): The options of `download`: `path` when the operation has path parameters, `headers` and `signal`.
- `UploadOptions` (type): The options of `upload`: `path` when the operation has path parameters, `file`, `name` (needed for a plain `Blob`), `headers`, `signal` and `onProgress`.
- `Method` (type): `"get" | "post" | "put" | "patch" | "delete"`, the methods of the client.
- `PathsFor` (type): The paths of the default description (the sample's) that have an operation for the method.
- `PathsOf` (type): The paths of a description (the `paths` interface that openapi-typescript generates) that have an operation for the method.
- `Problem` (type): The error format of the API (spec/error-format.md): what every non-success response says.
- `RequestOptions` (type): The options of a call, as far as the operation needs them: `path` when it has path parameters, `body` when it takes one, `query` for its query parameters, and `filter` for the `filter[property]` parameters of a list (spec/api-conventions.md section 5; a list means "any of"; a key such as `"occurredAt[gte]"` is a range bound).
- `FilterableProperties` (interface): Generated from the description: the properties each list accepts in `filter`, by path.
- `SortableProperties` (interface): Generated from the description (`x-eolent-sortable`): the properties each list accepts in `sort`, by path; they type the `sort` option of a call, an ordered list such as `["-createdAt", "name"]` (a leading `-` is descending) that is sent as the comma-separated `sort` parameter and replaces `query.sort`.
- `SortKey` (type): A sortable property name, or the name with a leading `-` for the descending order.
- `components` (interface): Generated by openapi-typescript from the sample's description; never edited.
- `operations` (interface): Generated by openapi-typescript from the sample's description (`openapi/v1.json` in the kit's source repository); never edited. A screen types a response as `operations["<operationId>"]["responses"][200]["content"]["application/json"]`.
- `paths` (interface): Generated by openapi-typescript from the sample's description; never edited. It is the `Ps` of `createClientFor<Ps, F>()`.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
