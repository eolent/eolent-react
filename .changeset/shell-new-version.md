---
"@eolent/shell": minor
---

`Shell` takes `versionCheck` (`{ current, url?, intervalSeconds?, reload? }`): when the deployed build id in `version.json` differs from the running one, or a lazy file of the build fails to load, a dismissible notice with Reload tells the person that a new version is available. It never reloads by itself, and the browser asks first when a form holds unsaved input. The texts are `shell.version.*` (English and Czech); `useNewVersion` is exported.
