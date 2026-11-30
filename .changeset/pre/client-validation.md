---
"@eolent/shell": minor
---

Client-side validation of forms. `FieldSpec` gains `maxLength` and `format: "guid"`; `validateValues(specs, values, t)` returns the message of the first broken rule of each field (required, longest text in UTF-16 code units like the backend, whole number, number, e-mail address, identifier; an empty optional field is fine, a checkbox has no rule, a select and the date fields only "required") and `useValidation(specs)` keeps the messages of a form: `check(values, only?)` on submit (`only` limits it to the fields a patch sends) (false while a rule is broken, so nothing is sent), `edit(name, values)` while typing in a marked field, `clear()`. Pass `errors` to `Fields`: the first refused field takes the focus, as for a refusal by the backend, which still wins. New texts `shell.validation.*`, and `shellMessagesCs` carries the Czech texts of the session, the person's menu and the validation (an application adds it to the fallback of its translator for `cs`).
