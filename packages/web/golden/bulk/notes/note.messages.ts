// The texts of the Note screens, by culture. Every key starts with the module's name (`notes.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "notes.note.title": "Notes",
  "notes.note.menu": "Notes",
  "notes.note.field.title": "Title",
  "notes.note.field.amount": "Amount",
} as const;

export const noteMessages = {
  en: {
    "notes.note.title": "Notes",
    "notes.note.menu": "Notes",
    "notes.note.new": "New note",
    "notes.note.none": "There are no notes yet.",
    "notes.note.field.title": "Title",
    "notes.note.field.amount": "Amount",
    "notes.note.create": "Create",
    "notes.note.cancel": "Cancel",
    "notes.note.more": "Load more",
    "notes.note.yes": "Yes",
    "notes.note.no": "No",
    "notes.note.remove": "Remove",
    "notes.note.remove.title": "Remove this note?",
    "notes.note.remove.detail": "The note is hidden from the lists and can be restored for a limited time. Undo is offered to a person who may restore it.",
    "notes.note.remove.confirm": "Remove note",
    "notes.note.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "notes.note.none": "Zatím tu nic není.",
    "notes.note.new": "Nový záznam",
    "notes.note.create": "Vytvořit",
    "notes.note.cancel": "Zrušit",
    "notes.note.more": "Načíst další",
    "notes.note.yes": "Ano",
    "notes.note.no": "Ne",
    "notes.note.remove": "Odstranit",
    "notes.note.remove.title": "Odstranit tento záznam?",
    "notes.note.remove.detail": "Záznam zmizí ze seznamů a po omezenou dobu ho lze obnovit. Kdo ho smí obnovit, dostane volbu Zpět.",
    "notes.note.remove.confirm": "Odstranit záznam",
    "notes.note.removed": "Odstraněno",
  },
} as const;
