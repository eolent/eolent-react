---
"@eolent/shell": minor
"@eolent/identity": minor
"@eolent/tenants": minor
"@eolent/audit": minor
"@eolent/jobs": minor
"@eolent/settings": minor
"@eolent/webhooks": minor
"@eolent/web": minor
---

Languages plan, step L4: the shell and the Identity, Tenants, Audit, Jobs, Settings and Webhooks screens in German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese and Simplified Chinese (machine drafts, unreviewed). Each language is its own lazy file (`messages.de.ts`, `shell-messages.de.ts`, ...): the packages export `identityLanguages` and the like next to `identityMessages`, and an application registers `{ ...identityMessages, ...identityLanguages }`; `registerPlatformModule` takes both. The web template registers them and the sign-in form has its two texts in all twelve languages. The tests check every file against English (keys, named arguments, plural forms).
