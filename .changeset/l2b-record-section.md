---
"@eolent/shell": minor
"@eolent/webhooks": minor
---

`RecordSection` in `@eolent/shell` (L2b of the record page plan): the open record of a list page in one fixed layout. The record's name with its state as a badge; its own actions, _Edit_, the destructive action and _Close_ in that order; the fields as a read view that _Edit_ turns into a form in place (only the changed fields sent, one save at a time, field errors at their fields, a move away with unsaved changes asks first); the related parts under the fields, each with its own permission. On a `412` the form keeps what was typed until the person agrees to load the current version. A record in a moving state is read again on a timer, paused while editing, and a change it sees calls `onChanged`, so the list and the record never disagree. `RecordValue` of `@eolent/shell/forms` shows one formatted value. The webhook subscriptions detail is the first screen built with it: it opens as a read view, and the subscription is changed with _Edit_.
