// The texts of the Product screens, by culture. Every key starts with the module's name (`sales.`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
  "sales.product.title": "Products",
  "sales.product.menu": "Products",
  "sales.product.field.name": "Name",
} as const;

export const productMessages = {
  en: {
    "sales.product.title": "Products",
    "sales.product.menu": "Products",
    "sales.product.new": "New product",
    "sales.product.none": "There are no products yet.",
    "sales.product.field.name": "Name",
    "sales.product.create": "Create",
    "sales.product.cancel": "Cancel",
    "sales.product.more": "Load more",
    "sales.product.yes": "Yes",
    "sales.product.no": "No",
    "sales.product.remove": "Remove",
    "sales.product.remove.title": "Remove this product?",
    "sales.product.remove.detail": "It is deleted for good and cannot be brought back.",
    "sales.product.remove.confirm": "Remove product",
    "sales.product.removed": "Removed",
  },
  cs: {
    ...toTranslate,
    "sales.product.none": "Zatím tu nic není.",
    "sales.product.new": "Nový záznam",
    "sales.product.create": "Vytvořit",
    "sales.product.cancel": "Zrušit",
    "sales.product.more": "Načíst další",
    "sales.product.yes": "Ano",
    "sales.product.no": "Ne",
    "sales.product.remove": "Odstranit",
    "sales.product.remove.title": "Odstranit tento záznam?",
    "sales.product.remove.detail": "Odstraní se natrvalo a nelze to vrátit.",
    "sales.product.remove.confirm": "Odstranit záznam",
    "sales.product.removed": "Odstraněno",
  },
} as const;
