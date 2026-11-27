---
"@eolent/api-client": minor
---

`parseError` in the client options: a backend whose error bodies are not Eolent problem details (a surface with its own error shape next to the Eolent one) tells the client how to read them. The function gets the status, the body text and the content type and returns the `Problem` to throw, or `undefined` to keep the default reading; a failing function, or a value without a string `code` and a numeric `status`, falls back to the default reading (the `status` of the error is always the HTTP status; the failure is not reported: a parser that matters logs inside itself).
