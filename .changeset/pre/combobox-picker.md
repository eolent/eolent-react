---
"@eolent/shell": minor
"@eolent/parties": minor
"@eolent/invoicing": minor
---

A company or a person is chosen with one combobox. The pickers (`EntityPicker`, `CompanyPicker`, `PersonPicker`) were a search box above a select of the first matches; they are now one box that shows the chosen name, searches the backend while the user types, and lists the matches to choose from with the mouse or the arrow keys, Enter and Escape (Enter does not submit the form; what was typed and not chosen is dropped when the box loses focus). The props and the backend calls are the same.
