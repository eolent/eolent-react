---
"@eolent/core": minor
"@eolent/shell": minor
"@eolent/parties": minor
"@eolent/invoicing": minor
---

An open record is in the address. Route paths may have parameters (`/invoices/:id`; `matchRoute` returns the route and the decoded values, `RouteMatch`), the shell gives a page its parameters (`useRouteParams`), and `useSelectedRecord` / `RecordLink` keep the record of a list page in the URL. The companies and invoices pages are also served at `/companies/:id` and `/invoices/:id`: the row is a real link, and a record can be linked, reloaded, opened in a new tab and left with Back. The menu entry of a list stays current while one of its records is open, and the document title follows it.
