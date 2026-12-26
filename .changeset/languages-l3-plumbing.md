---
"@eolent/shell": minor
"@eolent/web": minor
---

Languages plan, step L3: the plumbing for twelve languages. `@eolent/shell` exports `supportedCultures` (the hub's list, with each language's own name), `negotiateCulture` and `chooseCulture` (a browser's `pt-PT` finds `pt-BR`, `zh-CN` finds `zh-Hans`, `zh-TW` and `ru` find English, not Simplified Chinese), the `CulturePicker` and `loadShellMessages`. The message catalog takes a language as a function that loads it (`catalog.register("parties", { en, de: () => import("./messages.de.ts") })`) and `catalog.load(culture)` fetches it, so a first download carries one language; a language with no file shows English. The web template and the sample app pick the language with the picker, keep the choice in the browser and wire the texts through `loadShellMessages` and `catalog.load`.
