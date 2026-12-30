// The texts of the Contract screens, by culture. Every key starts with the module's name (`contracts.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "contracts.contract.title": "Contracts",
  "contracts.contract.menu": "Contracts",
  "contracts.contract.field.title": "Title",
} as const;

export const contractMessages = {
  en: {
    "contracts.contract.title": "Contracts",
    "contracts.contract.menu": "Contracts",
    "contracts.contract.new": "New contract",
    "contracts.contract.none": "There are no contracts yet.",
    "contracts.contract.field.title": "Title",
    "contracts.contract.create": "Create",
    "contracts.contract.cancel": "Cancel",
    "contracts.contract.more": "Load more",
    "contracts.contract.yes": "Yes",
    "contracts.contract.no": "No",
    "contracts.contract.remove": "Remove",
    "contracts.contract.remove.title": "Remove this contract?",
    "contracts.contract.remove.detail": "The contract is hidden from the lists and can be restored for a limited time. Undo is offered to a person who may restore it.",
    "contracts.contract.remove.confirm": "Remove contract",
    "contracts.contract.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "contracts.contract.none": "Zatím tu nic není.",
    "contracts.contract.new": "Nový záznam",
    "contracts.contract.create": "Vytvořit",
    "contracts.contract.cancel": "Zrušit",
    "contracts.contract.more": "Načíst další",
    "contracts.contract.yes": "Ano",
    "contracts.contract.no": "Ne",
    "contracts.contract.remove": "Odstranit",
    "contracts.contract.remove.title": "Odstranit tento záznam?",
    "contracts.contract.remove.detail": "Záznam zmizí ze seznamů a po omezenou dobu ho lze obnovit. Kdo ho smí obnovit, dostane volbu Zpět.",
    "contracts.contract.remove.confirm": "Odstranit záznam",
    "contracts.contract.removed": "Odstraněno",
  },
} as const;
