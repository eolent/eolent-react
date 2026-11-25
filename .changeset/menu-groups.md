---
"@eolent/core": minor
"@eolent/shell": minor
"@eolent/parties": minor
"@eolent/invoicing": minor
---

The menu has sections. A menu entry may name a `group` (`sales`, `directory`, `catalog`, `settings`; any lowercase id): the shell lists the entries without a group first, then each group under its heading (`shell.group.<id>`, English in the shell's messages) in the order of its first entry. Parties and Invoicing put their entries in Sales (Invoices), Directory (Companies, People, Memberships), Catalogue (Products, Price lists, Customer groups, Units, Tax rates) and Settings (Sellers, Customer settings, Relationship names), with the daily work first.
