---
"@eolent/tenants": minor
"@eolent/shell": patch
---

The tenant detail is a `RecordSection` (record page plan, L2d): it opens as a read view with the state beside the name, _Suspend tenant_ (asks first) or _Reactivate tenant_ in the header with a toast, _Edit_ for the slug and the name in place, and _Invite administrator_ as a related part instead of the three tabs. The tenant id keeps its copy button and the reason it matters: in `@eolent/shell`, the read view now shows a `readOnly` field's `help` under its value.
