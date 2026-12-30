// The texts of the Comment screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "tracker.comment.title": "Comments",
  "tracker.comment.menu": "Comments",
  "tracker.comment.field.body": "Body",
  "tracker.comment.field.ticketId": "Ticket",
} as const;

export const commentMessages = {
  en: {
    "tracker.comment.title": "Comments",
    "tracker.comment.menu": "Comments",
    "tracker.comment.new": "New comment",
    "tracker.comment.none": "There are no comments yet.",
    "tracker.comment.field.body": "Body",
    "tracker.comment.field.ticketId": "Ticket",
    "tracker.comment.find.ticketId": "Find a ticket",
    "tracker.comment.pickMore": "Only the first matches are shown: type more to narrow the list.",
    "tracker.comment.create": "Create",
    "tracker.comment.cancel": "Cancel",
    "tracker.comment.more": "Load more",
    "tracker.comment.yes": "Yes",
    "tracker.comment.no": "No",
    "tracker.comment.remove": "Remove",
    "tracker.comment.remove.title": "Remove this comment?",
    "tracker.comment.remove.detail": "It is deleted for good and cannot be brought back.",
    "tracker.comment.remove.confirm": "Remove comment",
    "tracker.comment.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "tracker.comment.none": "Zatím tu nic není.",
    "tracker.comment.find.ticketId": "Najít záznam",
    "tracker.comment.pickMore": "Zobrazí se jen první shody: pište dál a seznam se zúží.",
    "tracker.comment.new": "Nový záznam",
    "tracker.comment.create": "Vytvořit",
    "tracker.comment.cancel": "Zrušit",
    "tracker.comment.more": "Načíst další",
    "tracker.comment.yes": "Ano",
    "tracker.comment.no": "Ne",
    "tracker.comment.remove": "Odstranit",
    "tracker.comment.remove.title": "Odstranit tento záznam?",
    "tracker.comment.remove.detail": "Odstraní se natrvalo a nelze to vrátit.",
    "tracker.comment.remove.confirm": "Odstranit záznam",
    "tracker.comment.removed": "Odstraněno",
  },
} as const;
