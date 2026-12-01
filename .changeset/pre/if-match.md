---
"@eolent/api-client": minor
---

Required header parameters of an operation are required options of the call: a change of a versioned resource must pass `headers: { "If-Match": ifMatch(widget) }`, checked at compile time (`ifMatch` builds the quoted value from the `version`). The description is refreshed from the backend (the widgets gain `version`, the `ETag` header and the 412 and 428 responses).
