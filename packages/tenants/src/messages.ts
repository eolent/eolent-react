import type { ModuleMessages } from "@eolent/shell/data";

/** The texts of the Tenants screens, by culture; every key starts with `tenants.` (register them with `createMessageCatalog().register("tenants", tenantsMessages)`). */
export const tenantsMessages: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    "tenants.menu.tenants": "Tenants",
    "tenants.search.tenants": "Tenants",
    "tenants.title": "Tenants",
    "tenants.new": "New tenant",
    "tenants.none": "No tenants yet.",
    "tenants.empty": "Nothing matches this search.",
    "tenants.search": "Search by name or slug",
    "tenants.status.any": "Any state",
    "tenants.status.active": "Active",
    "tenants.status.suspended": "Suspended",
    "tenants.field.name": "Name",
    "tenants.field.slug": "Slug",
    "tenants.field.status": "State",
    "tenants.field.id": "Tenant id",
    "tenants.field.createdAt": "Created",
    "tenants.field.suspendedAt": "Suspended",
    "tenants.field.administrator": "First administrator's e-mail",
    "tenants.field.adminEmail": "E-mail",
    "tenants.help.slug": "A short name for the tenant, in lower case: it can name the tenant in a host name.",
    "tenants.help.name": "How the tenant is shown to its people and in lists.",
    "tenants.help.administrator":
      "The verified e-mail address of the person who administers the tenant and can invite the rest. Leave empty to invite one later; until then nobody can sign in to the tenant.",
    "tenants.id.help":
      "Your identity provider must put this id into the tokens of the tenant's people (the claim tenant_id). Creating the tenant here does not do that.",
    "tenants.create": "Create",
    "tenants.cancel": "Cancel",
    "tenants.tab.administrators": "Administrators",
    "tenants.admins.help":
      "Invite a person as an administrator of this tenant: they hold the administrator role when they first sign in with this e-mail address. No message is sent: tell them.",
    "tenants.admins.invite": "Invite administrator",
    "tenants.admins.invited": "The invitation is saved.",
    "tenants.action.suspend": "Suspend tenant",
    "tenants.action.reactivate": "Reactivate tenant",
    "tenants.suspended": "The tenant is suspended.",
    "tenants.reactivated": "The tenant is active again.",
    "tenants.suspend.title": "Suspend {name}?",
    "tenants.suspend.detail":
      "Its people are refused on every operation of the tenant (403 Eolent.TenantSuspended) until you reactivate it. Nothing is deleted.",
  },
  cs: {
    "tenants.menu.tenants": "Tenanti",
    "tenants.search.tenants": "Tenanti",
    "tenants.title": "Tenanti",
    "tenants.new": "Nový tenant",
    "tenants.none": "Zatím žádní tenanti.",
    "tenants.empty": "Hledání nic nenašlo.",
    "tenants.search": "Hledat podle názvu nebo zkratky",
    "tenants.status.any": "Jakýkoli stav",
    "tenants.status.active": "Aktivní",
    "tenants.status.suspended": "Pozastavený",
    "tenants.field.name": "Název",
    "tenants.field.slug": "Zkratka",
    "tenants.field.status": "Stav",
    "tenants.field.id": "Identifikátor tenanta",
    "tenants.field.createdAt": "Vytvořen",
    "tenants.field.suspendedAt": "Pozastaven",
    "tenants.field.administrator": "E-mail prvního správce",
    "tenants.field.adminEmail": "E-mail",
    "tenants.help.slug": "Krátký název tenanta malými písmeny: může tenanta pojmenovat v názvu hostitele.",
    "tenants.help.name": "Jak se tenant zobrazuje jeho lidem a v seznamech.",
    "tenants.help.administrator":
      "Ověřená e-mailová adresa člověka, který tenant spravuje a může pozvat ostatní. Nechte prázdné a pozvěte ho později; do té doby se do tenanta nikdo nepřihlásí.",
    "tenants.id.help":
      "Váš poskytovatel identity musí tento identifikátor vkládat do tokenů lidí tenanta (claim tenant_id). Vytvoření tenanta zde to neudělá.",
    "tenants.create": "Vytvořit",
    "tenants.cancel": "Zrušit",
    "tenants.tab.administrators": "Správci",
    "tenants.admins.help":
      "Pozvěte člověka jako správce tohoto tenanta: roli správce dostane při prvním přihlášení touto e-mailovou adresou. Žádná zpráva se neodesílá: dejte mu vědět.",
    "tenants.admins.invite": "Pozvat správce",
    "tenants.admins.invited": "Pozvánka je uložena.",
    "tenants.action.suspend": "Pozastavit tenanta",
    "tenants.action.reactivate": "Znovu aktivovat tenanta",
    "tenants.suspended": "Tenant je pozastaven.",
    "tenants.reactivated": "Tenant je znovu aktivní.",
    "tenants.suspend.title": "Pozastavit tenanta {name}?",
    "tenants.suspend.detail":
      "Jeho lidé budou odmítáni u každé operace tenanta (403 Eolent.TenantSuspended), dokud ho znovu neaktivujete. Nic se nemaže.",
  },
};

/**
 * The other languages of the Tenants screens, one lazy file each (`messages.de.ts`, ...): the catalog loads a language when it is chosen, and a language without a file shows English. Register the screens' texts with
 * `catalog.register("tenants", { ...tenantsMessages, ...tenantsLanguages })`. Every file has the keys of English (the languages check).
 */
export const tenantsLanguages: Readonly<Record<string, ModuleMessages>> = {
  de: () => import("./messages.de.ts"),
  es: () => import("./messages.es.ts"),
  fr: () => import("./messages.fr.ts"),
  it: () => import("./messages.it.ts"),
  "pt-BR": () => import("./messages.pt-BR.ts"),
  pl: () => import("./messages.pl.ts"),
  nl: () => import("./messages.nl.ts"),
  sk: () => import("./messages.sk.ts"),
  ja: () => import("./messages.ja.ts"),
  "zh-Hans": () => import("./messages.zh-Hans.ts"),
};
