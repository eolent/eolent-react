// The texts of the Agreement screens, by culture. Every key starts with the module's name (`contracts.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "contracts.agreement.title": "Agreements",
  "contracts.agreement.menu": "Agreements",
  "contracts.agreement.field.title": "Title",
} as const;

export const agreementMessages = {
  en: {
    "contracts.agreement.title": "Agreements",
    "contracts.agreement.menu": "Agreements",
    "contracts.agreement.new": "New agreement",
    "contracts.agreement.none": "There are no agreements yet.",
    "contracts.agreement.field.title": "Title",
    "contracts.agreement.field.ownerUserId": "Owner",
    "contracts.agreement.create": "Create",
    "contracts.agreement.cancel": "Cancel",
    "contracts.agreement.more": "Load more",
    "contracts.agreement.yes": "Yes",
    "contracts.agreement.no": "No",
    "contracts.agreement.remove": "Remove",
    "contracts.agreement.remove.title": "Remove this agreement?",
    "contracts.agreement.remove.detail": "The agreement is hidden from the lists and can be restored for a limited time. Undo is offered to a person who may restore it.",
    "contracts.agreement.remove.confirm": "Remove agreement",
    "contracts.agreement.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "contracts.agreement.field.ownerUserId": "Vlastník",
    "contracts.agreement.none": "Zatím tu nic není.",
    "contracts.agreement.new": "Nový záznam",
    "contracts.agreement.create": "Vytvořit",
    "contracts.agreement.cancel": "Zrušit",
    "contracts.agreement.more": "Načíst další",
    "contracts.agreement.yes": "Ano",
    "contracts.agreement.no": "Ne",
    "contracts.agreement.remove": "Odstranit",
    "contracts.agreement.remove.title": "Odstranit tento záznam?",
    "contracts.agreement.remove.detail": "Záznam zmizí ze seznamů a po omezenou dobu ho lze obnovit. Kdo ho smí obnovit, dostane volbu Zpět.",
    "contracts.agreement.remove.confirm": "Odstranit záznam",
    "contracts.agreement.removed": "Odstraněno",
  },
} as const;
