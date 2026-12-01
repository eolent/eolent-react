---
"@eolent/shell": minor
"@eolent/parties": patch
"@eolent/invoicing": patch
---

Deactivating a company, person, seller, relationship name or catalog item, and removing a company address or a price, now ask first (ADR-0010-R2). `useAsk()` in the shell opens the question and runs the action only when it is confirmed; the texts are passed in by the caller.
