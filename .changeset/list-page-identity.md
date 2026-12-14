---
"@eolent/shell": minor
"@eolent/identity": patch
---

The users and roles screens are `ListPage`s (list page plan L1d). `ListPage` gains `dialogs` (a create form, always mounted), `gridLabels` (a screen's own wording of a grid label, such as "Any state") and `ListPageControls` (`reload`, `setSelected`), which `detail` and `dialogs` receive to change the list after an action. The search box is a plain text box, as the screens had it. The identity screens look the same; their own grid and clear-filters texts are gone, the shell's read the same.
