---
"@eolent/web": patch
---

The list screen of an entity whose definition says `search` (`eolent entity add` writes it) has a search box: what is typed goes to the list as `q`, together with the filters, the order and the Deleted view. A new picker of a record says that more match by the list's `nextCursor`, and asks for the matches in the order of the names where the list can be sorted by them.
