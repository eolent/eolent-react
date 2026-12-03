---
"@eolent/web": minor
---

New package: `@eolent/web`, the backend-neutral web project tooling. `eolent-web add` writes an application's web project (the files `dotnet new eolent-web` writes), `eolent-web sync` regenerates its typed client from the host's OpenAPI description, and `eolent-web screens` writes the screens of an entity from an entity definition (`definition.schema.json`). The .NET and Kotlin command lines call it, so the screens do not depend on the backend's language; golden tests hold its output to what the .NET command line writes.
