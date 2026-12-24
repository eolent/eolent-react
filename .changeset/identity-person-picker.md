---
"@eolent/api-client": patch
"@eolent/identity": patch
---

The description of the platform (`openapi/platform.v1.json`, and the copy of the whole sample description `openapi/v1.json` it is taken from) holds the names-only lookup of people, `GET /api/v1/people` (`identityPeopleList`, permission `Identity.People.Read`, which every active user holds through the Everyone role): an id and a display name (null for a person with no name) for each active user of the tenant, searchable by `q`. The generated types follow. `@eolent/identity` gets `PersonPicker`, a combobox over that lookup for an owner or an assignee field: it searches the name as the user types (20 people at most, after a short pause), returns the id of the chosen person and shows their name ("(no name)" and the start of the id for a person with none), and draws the `fallback` it is given, nothing by default, for a caller who does not hold the permission. The sample application's copy and types change the same way and are never published.
