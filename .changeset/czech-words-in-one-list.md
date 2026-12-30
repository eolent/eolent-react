---
"@eolent/web": patch
---

The Czech words that a generated screen cannot know (the names of an entity, of its fields, of its fixed values and of a group given without a Czech title) are kept in one list, `toTranslate`, at the top of the entity's `messages.ts`, and `eolent-web screens` names the file. The screens show the English word until it is replaced.
