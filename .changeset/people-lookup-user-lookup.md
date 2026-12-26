---
"@eolent/api-client": patch
"@eolent/identity": patch
---

The names-only lookup of people moved from `GET /api/v1/people` to `GET /api/v1/user-lookup` (operation `identityPeopleList`, permission `Identity.People.Read` and the `{ id, displayName }` items are as before). The old path collided with the Parties module's `people` resource, so a host with Identity and Parties could not start. The platform description (`openapi/platform.v1.json`), the generated types and `PersonPicker` follow; `PersonPicker` needs a backend at 0.2.0-alpha.17 or later. The copy of the sample description also has the sample's `notes` module (soft delete with restore and purge), which the sample application does not use.
