---
"@eolent/shell": minor
"@eolent/invoicing": minor
---

What the user did is confirmed. The shell has toasts (`ToastProvider`, `useToast().notify`): a short message in a polite live region at the bottom of the window, closed after five seconds or with its button, at most three at a time; outside a shell they do nothing. `useChange().run` shows "Saved" after a change and "Created" after a create by itself, takes `success` for its own text or `null` for none, and a failure shows none (the page shows the problem). Confirming an invoice and deleting a draft say so ("Invoice confirmed", "Draft deleted"); asking for a print link says nothing.
