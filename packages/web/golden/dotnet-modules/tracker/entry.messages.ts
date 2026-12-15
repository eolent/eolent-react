// The texts of the Entry screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
export const entryMessages = {
  en: {
    "tracker.entry.title": "Entrys",
    "tracker.entry.menu": "Entrys",
    "tracker.entry.none": "There are no entrys yet.",
    "tracker.entry.field.label": "Label",
    "tracker.entry.cancel": "Cancel",
    "tracker.entry.more": "Load more",
    "tracker.entry.yes": "Yes",
    "tracker.entry.no": "No",
  },
  cs: {
    // The names of this entity and its fields (the first 3 entries) are still the English words: translate them. The rest is Czech already.
    "tracker.entry.title": "Entrys",
    "tracker.entry.menu": "Entrys",
    "tracker.entry.field.label": "Label",
    "tracker.entry.none": "Zatím tu nic není.",
    "tracker.entry.cancel": "Zrušit",
    "tracker.entry.more": "Načíst další",
    "tracker.entry.yes": "Ano",
    "tracker.entry.no": "Ne",
  },
} as const;
