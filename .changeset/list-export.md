---
"@eolent/shell": minor
"@eolent/ui": minor
"@eolent/audit": minor
"@eolent/identity": minor
"@eolent/tenants": minor
"@eolent/web": minor
---

Every `ListPage` has _Export to Excel_: an `.xlsx` file with every row of the list as it is filtered, searched and sorted, and the columns shown. Dates, numbers and yes/no are typed cells. The file is made in the browser from the list's own `load`, so it holds only what the person may read. A list of more than 10,000 rows (`exportLimit`) asks before it exports the first ones; a long export shows its progress and can be cancelled; `exportable: false` takes the button away.

**For the screens of an application** (the button is there without any change): use `...pageParameters(query, 25)` for `limit` and `cursor` in `load`, so an export reads 200 rows a call and knows how many there are; give a column drawn as a badge or a linked record a `value`, otherwise the file has its raw property (an id). Newly generated screens use `pageParameters` already.

**For a design system of your own:** `DataGrid` has the optional `onVisibleColumnsChange`; without it an export holds every column.
