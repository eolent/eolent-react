// The texts of the Ticket screens, by culture. Every key starts with the module's name (`tracker.`). The backend's own localization resources are applied over these; add a culture by adding a block.
export const ticketMessages = {
  en: {
    "tracker.ticket.title": "Tickets",
    "tracker.ticket.menu": "Tickets",
    "tracker.ticket.new": "New ticket",
    "tracker.ticket.none": "There are no tickets yet.",
    "tracker.ticket.field.name": "Name",
    "tracker.ticket.create": "Create",
    "tracker.ticket.cancel": "Cancel",
    "tracker.ticket.more": "Load more",
    "tracker.ticket.yes": "Yes",
    "tracker.ticket.no": "No",
  },
  cs: {
    // The names of this entity and its fields (the first 3 entries) are still the English words: translate them. The rest is Czech already.
    "tracker.ticket.title": "Tickets",
    "tracker.ticket.menu": "Tickets",
    "tracker.ticket.field.name": "Name",
    "tracker.ticket.none": "Zatím tu nic není.",
    "tracker.ticket.new": "Nový záznam",
    "tracker.ticket.create": "Vytvořit",
    "tracker.ticket.cancel": "Zrušit",
    "tracker.ticket.more": "Načíst další",
    "tracker.ticket.yes": "Ano",
    "tracker.ticket.no": "Ne",
  },
} as const;
