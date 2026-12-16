---
"@eolent/web": minor
---

The web template tells an open page that a new version was deployed: `vite.config.ts` bakes a build id (`EOLENT_BUILD_ID`, else `GITHUB_SHA`, else the commit, else the time) into the bundle as `__EOLENT_BUILD_ID__` and writes it to `version.json`; `App.tsx` passes it to the shell's `versionCheck`; the Caddyfile revalidates everything but `/assets/` (`Cache-Control: no-cache`) and keeps the hashed files for a year (`immutable`). A proxy or CDN in front of the site must pass these headers or revalidate `index.html` and `version.json`. `eolent-web upgrade` moves the four files an application has not edited and lists the others.
