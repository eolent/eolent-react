---
"@eolent/api-client": patch
---

The description is refreshed from the backend: the create operations accept an optional `Idempotency-Key` header (pass it in `headers`) and list the `422` and `503` responses. Required header parameters stay required and optional ones optional.
