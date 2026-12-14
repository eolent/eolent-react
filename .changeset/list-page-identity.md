---
"@eolent/shell": minor
"@eolent/identity": patch
---

The users and roles screens are `ListPage`s (list page plan L1d). `ListPage` gains `dialogs` (a create form, always mounted), `gridLabels` (a screen's own wording of a grid label, such as "Any state") and `ListPageControls` (`reload`, `setSelected`), which `detail` and `dialogs` receive to change the list after an action. The search box of every `ListPage` is now a plain text box (`type="text"`, as the screens had it), so its role is `textbox`, no longer `searchbox`: a test or a selector that finds it by role looks for `textbox`. (`ListPage` is new in this release, so no released screen had the other role.) The identity screens look the same; their own grid and clear-filters texts are gone, the shell's read the same.
