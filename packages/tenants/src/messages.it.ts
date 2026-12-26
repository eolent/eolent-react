// Italian texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Tenant",
  "tenants.search.tenants": "Tenant",
  "tenants.title": "Tenant",
  "tenants.new": "Nuovo tenant",
  "tenants.none": "Ancora nessun tenant.",
  "tenants.empty": "Nessun risultato per questa ricerca.",
  "tenants.search": "Cerca per nome o slug",
  "tenants.status.any": "Qualsiasi stato",
  "tenants.status.active": "Attivo",
  "tenants.status.suspended": "Sospeso",
  "tenants.field.name": "Nome",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Stato",
  "tenants.field.id": "Id del tenant",
  "tenants.field.createdAt": "Creato",
  "tenants.field.suspendedAt": "Sospeso",
  "tenants.field.administrator": "E-mail del primo amministratore",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug":
    "Un nome breve per il tenant, in minuscolo: può identificare il tenant in un nome host.",
  "tenants.help.name": "Come viene mostrato il tenant alle sue persone e negli elenchi.",
  "tenants.help.administrator":
    "L’indirizzo e-mail verificato della persona che amministra il tenant e può invitare le altre. Lasci vuoto per invitarla più tardi; fino ad allora nessuno può accedere al tenant.",
  "tenants.id.help":
    "Il Suo identity provider deve inserire questo id nei token delle persone del tenant (il claim tenant_id). La creazione del tenant qui non lo fa.",
  "tenants.create": "Crea",
  "tenants.cancel": "Annulla",
  "tenants.tab.administrators": "Amministratori",
  "tenants.admins.help":
    "Inviti una persona come amministratore di questo tenant: avrà il ruolo di amministratore al primo accesso con questo indirizzo e-mail. Non viene inviato alcun messaggio: la avvisi Lei.",
  "tenants.admins.invite": "Invita amministratore",
  "tenants.admins.invited": "L’invito è stato salvato.",
  "tenants.action.suspend": "Sospendi tenant",
  "tenants.action.reactivate": "Riattiva tenant",
  "tenants.suspended": "Il tenant è sospeso.",
  "tenants.reactivated": "Il tenant è di nuovo attivo.",
  "tenants.suspend.title": "Sospendere {name}?",
  "tenants.suspend.detail":
    "Le sue persone vengono rifiutate a ogni operazione del tenant (403 Eolent.TenantSuspended) finché non lo riattiva. Non viene eliminato nulla.",
};
export default messages;
