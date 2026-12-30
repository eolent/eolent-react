// The texts of the Note screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "tracker.note.title": "Notes",
  "tracker.note.menu": "Notes",
  "tracker.note.field.body": "Body",
} as const;

export const noteMessages = {
  en: {
    "tracker.note.title": "Notes",
    "tracker.note.menu": "Notes",
    "tracker.note.new": "New note",
    "tracker.note.none": "There are no notes yet.",
    "tracker.note.field.body": "Body",
    "tracker.note.create": "Create",
    "tracker.note.cancel": "Cancel",
    "tracker.note.more": "Load more",
    "tracker.note.yes": "Yes",
    "tracker.note.no": "No",
  },
  cs: {
    ...toTranslate,
    "tracker.note.none": "Zatím tu nic není.",
    "tracker.note.new": "Nový záznam",
    "tracker.note.create": "Vytvořit",
    "tracker.note.cancel": "Zrušit",
    "tracker.note.more": "Načíst další",
    "tracker.note.yes": "Ano",
    "tracker.note.no": "Ne",
  },
} as const;
