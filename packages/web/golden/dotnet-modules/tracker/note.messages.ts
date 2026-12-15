// The texts of the Note screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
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
    // The names of this entity and its fields (the first 3 entries) are still the English words: translate them. The rest is Czech already.
    "tracker.note.title": "Notes",
    "tracker.note.menu": "Notes",
    "tracker.note.field.body": "Body",
    "tracker.note.none": "Zatím tu nic není.",
    "tracker.note.new": "Nový záznam",
    "tracker.note.create": "Vytvořit",
    "tracker.note.cancel": "Zrušit",
    "tracker.note.more": "Načíst další",
    "tracker.note.yes": "Ano",
    "tracker.note.no": "Ne",
  },
} as const;
