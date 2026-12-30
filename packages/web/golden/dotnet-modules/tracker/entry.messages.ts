// The texts of the Entry screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "tracker.entry.title": "Entrys",
  "tracker.entry.menu": "Entrys",
  "tracker.entry.field.label": "Label",
} as const;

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
    ...toTranslate,
    "tracker.entry.none": "Zatím tu nic není.",
    "tracker.entry.cancel": "Zrušit",
    "tracker.entry.more": "Načíst další",
    "tracker.entry.yes": "Ano",
    "tracker.entry.no": "Ne",
  },
} as const;
