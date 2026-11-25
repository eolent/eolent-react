---
"@eolent/invoicing": minor
---

A line of a draft invoice can be changed in place (description, quantity, price, VAT rate): a merge patch of only what changed with the invoice's version, a stale notice that keeps the typed values, and the totals read again from the backend.
