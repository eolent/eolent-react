---
"@eolent/api-client": minor
"@eolent/core": minor
"@eolent/shell": minor
---

A session that was lost without a sign-out can be told apart. `createClient` takes `onUnauthorized({ sentToken })`, called when the backend answers `401` (an error in the callback does not change the error that is thrown). `AuthSession` gains the optional `hasEnded()` (true from the moment a signed-in user is gone because the token expired, the renewal failed or the backend refused the token, until the next sign-in; a sign-out by the person does not set it) and `invalidate()` (drops the stored user at once). The OIDC session implements both. `shellMessages` has the texts `shell.session.ended.title`, `shell.session.ended.detail` and `shell.session.signIn` for the page that says "Your session has ended".
