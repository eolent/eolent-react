// German texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Mandanten",
  "tenants.search.tenants": "Mandanten",
  "tenants.title": "Mandanten",
  "tenants.new": "Neuer Mandant",
  "tenants.none": "Noch keine Mandanten.",
  "tenants.empty": "Keine Treffer für diese Suche.",
  "tenants.search": "Nach Name oder Slug suchen",
  "tenants.status.any": "Beliebiger Status",
  "tenants.status.active": "Aktiv",
  "tenants.status.suspended": "Gesperrt",
  "tenants.field.name": "Name",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Status",
  "tenants.field.id": "Mandanten-ID",
  "tenants.field.createdAt": "Erstellt",
  "tenants.field.suspendedAt": "Gesperrt",
  "tenants.field.administrator": "E-Mail des ersten Administrators",
  "tenants.field.adminEmail": "E-Mail",
  "tenants.help.slug":
    "Ein Kurzname für den Mandanten in Kleinbuchstaben: Er kann den Mandanten in einem Hostnamen bezeichnen.",
  "tenants.help.name": "Wie der Mandant seinen Personen und in Listen angezeigt wird.",
  "tenants.help.administrator":
    "Die verifizierte E-Mail-Adresse der Person, die den Mandanten verwaltet und die übrigen einladen kann. Leer lassen, um später jemanden einzuladen; bis dahin kann sich niemand beim Mandanten anmelden.",
  "tenants.id.help":
    "Ihr Identitätsanbieter muss diese ID in die Token der Personen des Mandanten eintragen (der Claim tenant_id). Das Erstellen des Mandanten hier tut dies nicht.",
  "tenants.create": "Erstellen",
  "tenants.cancel": "Abbrechen",
  "tenants.tab.administrators": "Administratoren",
  "tenants.admins.help":
    "Laden Sie eine Person als Administrator dieses Mandanten ein: Sie hat die Administratorrolle, sobald sie sich erstmals mit dieser E-Mail-Adresse anmeldet. Es wird keine Nachricht gesendet: Teilen Sie es der Person mit.",
  "tenants.admins.invite": "Administrator einladen",
  "tenants.admins.invited": "Die Einladung wurde gespeichert.",
  "tenants.action.suspend": "Mandant sperren",
  "tenants.action.reactivate": "Mandant reaktivieren",
  "tenants.suspended": "Der Mandant ist gesperrt.",
  "tenants.reactivated": "Der Mandant ist wieder aktiv.",
  "tenants.suspend.title": "{name} sperren?",
  "tenants.suspend.detail":
    "Seine Personen werden bei jedem Vorgang des Mandanten abgelehnt (403 Eolent.TenantSuspended), bis Sie ihn reaktivieren. Es wird nichts gelöscht.",
};
export default messages;
