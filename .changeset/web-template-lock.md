---
"@eolent/web": patch
---

The web project starts with a lock file (`package-lock.json`): the third-party packages pinned by registry address and sha512 hash, the @eolent packages at the project's version. Without it the first `npm install` resolved the tree itself, which npm 10.9.3 (the npm of Node.js 22.18) could not do (`Cannot read properties of null (reading 'edgesOut')`). The README names the host address the development server proxies to, instead of the .NET host's port for every backend.
