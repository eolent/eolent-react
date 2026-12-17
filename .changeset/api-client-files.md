---
"@eolent/api-client": minor
---

The client sends and reads files: `client.upload(path, { path, file, name?, onProgress?, signal? })` sends one file as `multipart/form-data` (the part is named `file`, as the operation of a file on a record wants it) and reports progress through `XMLHttpRequest` when asked, and `client.download(path, { path })` reads a file with the bearer token that a plain link cannot carry and returns its bytes, media type and name. Both throw an `ApiError` for a refusal, and `dispositionName` reads the name of a `Content-Disposition` header.
