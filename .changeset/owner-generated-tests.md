---
"@eolent/web": patch
---

The generated tests of an owned entity no longer match the list's columns menu (its checkbox is labelled _Owner_) when they check that the form has no owner field, and the create test of a department-owned entity waits for the caller's one department to be chosen before it presses _Create_ (a click before that sends nothing, so the backend's field error never appears).
