// The texts of the Category screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "tracker.category.title": "Categories",
  "tracker.category.menu": "Categories",
  "tracker.category.field.code": "Code",
  "tracker.category.field.name": "Name",
  "tracker.category.field.sortOrder": "Sort order",
} as const;

export const categoryMessages = {
  en: {
    "tracker.category.title": "Categories",
    "tracker.category.menu": "Categories",
    "tracker.category.new": "New category",
    "tracker.category.none": "There are no categories yet.",
    "tracker.category.field.code": "Code",
    "tracker.category.field.name": "Name",
    "tracker.category.field.sortOrder": "Sort order",
    "tracker.category.create": "Create",
    "tracker.category.cancel": "Cancel",
    "tracker.category.more": "Load more",
    "tracker.category.yes": "Yes",
    "tracker.category.no": "No",
    "tracker.category.remove": "Remove",
    "tracker.category.remove.title": "Remove this category?",
    "tracker.category.remove.detail": "It is deleted for good and cannot be brought back.",
    "tracker.category.remove.confirm": "Remove category",
    "tracker.category.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "tracker.category.none": "Zatím tu nic není.",
    "tracker.category.new": "Nový záznam",
    "tracker.category.create": "Vytvořit",
    "tracker.category.cancel": "Zrušit",
    "tracker.category.more": "Načíst další",
    "tracker.category.yes": "Ano",
    "tracker.category.no": "Ne",
    "tracker.category.remove": "Odstranit",
    "tracker.category.remove.title": "Odstranit tento záznam?",
    "tracker.category.remove.detail": "Odstraní se natrvalo a nelze to vrátit.",
    "tracker.category.remove.confirm": "Odstranit záznam",
    "tracker.category.removed": "Odstraněno",
  },
} as const;
