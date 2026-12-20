---
"@eolent/shell": minor
---

An action on a whole collection has its button: `CollectionAction` in the `actions` of a list page runs `POST /api/v1/<plural>/actions/<verb>`, shows a refusal as a toast, and loads the list again after a success. A list page's `actions` may now be a function of the page controls (`reload`, `setSelected`), as `detail` and `dialogs` are; a node keeps working as before.
