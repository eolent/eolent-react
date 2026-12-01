---
"@eolent/shell": minor
"@eolent/parties": minor
"@eolent/invoicing": minor
---

Countries, currencies and languages are chosen from a list. `FieldSpec.suggestions` shows a list that narrows while typing (a browser `datalist`) and `useIsoSuggestions()` gives the ISO 3166 countries, ISO 4217 currencies and ISO 639-1 languages named in the language of the user. The fields stay free text, so a value outside the list is still sent and the backend judges it. Used for the country and language of a company, address and person, the currency and print language of an invoice, the currencies of a seller and of a price list.
