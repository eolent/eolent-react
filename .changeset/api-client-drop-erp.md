---
"@eolent/api-client": minor
---

The subpath `@eolent/api-client/erp` is removed (`createErpClient`, `ErpClient` and the generated `Erp*` types). It typed the sales-invoicing host of the Parties and Invoicing add-ons, which now live in `eolent-parties-react` and `eolent-invoicing-react`; an application that needs a client for its own description makes it with `createClientFor` and the types `openapi-typescript` generates for that description.
