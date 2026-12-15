---
"@eolent/identity": minor
"@eolent/shell": minor
---

The details of a user and a role are `RecordSection`s (record page plan, L2d): they open as a read view with _Edit_ in place, _Disable user_, _Enable user_ and _Delete role_ are in the header and report in a toast, and the roles of a user and the permissions of a role are related parts instead of tabs. In `@eolent/shell`, `RelatedPart.render` gets a second argument, `changed`, for a part that changes the record itself; `RecordUpdate.shown` leaves out _Edit_ for a record that cannot be edited; and while the form is open the related parts are not rendered and the actions are disabled, so a read they cause cannot replace what was typed.
