// The texts of the Entry screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
export const entryMessages = {
  en: {
    "tracker.entry.title": "Entrys",
    "tracker.entry.menu": "Entrys",
    "tracker.entry.none": "There are no entrys yet.",
    "tracker.entry.field.label": "Label",
    "tracker.entry.save": "Save",
    "tracker.entry.cancel": "Cancel",
    "tracker.entry.close": "Close",
    "tracker.entry.more": "Load more",
    "tracker.entry.yes": "Yes",
    "tracker.entry.no": "No",
    "tracker.entry.stale.title": "This entry changed meanwhile",
    "tracker.entry.stale.detail": "Someone saved a newer version. Load it to see what changed; what you typed stays in the form.",
    "tracker.entry.stale.reload": "Load the current version",
  },
  cs: {
    // The names of this entity and its fields (the first 3 entries) are still the English words: translate them. The rest is Czech already.
    "tracker.entry.title": "Entrys",
    "tracker.entry.menu": "Entrys",
    "tracker.entry.field.label": "Label",
    "tracker.entry.none": "Zatím tu nic není.",
    "tracker.entry.save": "Uložit",
    "tracker.entry.cancel": "Zrušit",
    "tracker.entry.close": "Zavřít",
    "tracker.entry.more": "Načíst další",
    "tracker.entry.yes": "Ano",
    "tracker.entry.no": "Ne",
    "tracker.entry.stale.title": "Záznam se mezitím změnil",
    "tracker.entry.stale.detail": "Někdo uložil novější verzi. Načtěte ji, abyste viděli, co se změnilo; to, co jste napsali, ve formuláři zůstane.",
    "tracker.entry.stale.reload": "Načíst aktuální verzi",
  },
} as const;
