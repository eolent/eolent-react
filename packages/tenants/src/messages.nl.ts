// Dutch texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Tenants",
  "tenants.search.tenants": "Tenants",
  "tenants.title": "Tenants",
  "tenants.new": "Nieuwe tenant",
  "tenants.none": "Nog geen tenants.",
  "tenants.empty": "Niets komt overeen met deze zoekopdracht.",
  "tenants.search": "Zoeken op naam of slug",
  "tenants.status.any": "Elke status",
  "tenants.status.active": "Actief",
  "tenants.status.suspended": "Geblokkeerd",
  "tenants.field.name": "Naam",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Status",
  "tenants.field.id": "Tenant-id",
  "tenants.field.createdAt": "Aangemaakt",
  "tenants.field.suspendedAt": "Geblokkeerd",
  "tenants.field.administrator": "E-mailadres van de eerste beheerder",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug":
    "Een korte naam voor de tenant, in kleine letters: hij kan de tenant in een hostnaam aanduiden.",
  "tenants.help.name": "Hoe de tenant wordt getoond aan zijn gebruikers en in lijsten.",
  "tenants.help.administrator":
    "Het geverifieerde e-mailadres van de persoon die de tenant beheert en de anderen kan uitnodigen. Laat leeg om later iemand uit te nodigen; tot dan kan niemand zich bij de tenant aanmelden.",
  "tenants.id.help":
    "Uw identiteitsprovider moet dit id opnemen in de tokens van de gebruikers van de tenant (de claim tenant_id). Door de tenant hier aan te maken gebeurt dat niet.",
  "tenants.create": "Maken",
  "tenants.cancel": "Annuleren",
  "tenants.tab.administrators": "Beheerders",
  "tenants.admins.help":
    "Nodig een persoon uit als beheerder van deze tenant: die krijgt de beheerdersrol bij de eerste aanmelding met dit e-mailadres. Er wordt geen bericht verstuurd: laat het hem of haar weten.",
  "tenants.admins.invite": "Beheerder uitnodigen",
  "tenants.admins.invited": "De uitnodiging is opgeslagen.",
  "tenants.action.suspend": "Tenant blokkeren",
  "tenants.action.reactivate": "Tenant opnieuw activeren",
  "tenants.suspended": "De tenant is geblokkeerd.",
  "tenants.reactivated": "De tenant is weer actief.",
  "tenants.suspend.title": "{name} blokkeren?",
  "tenants.suspend.detail":
    "De gebruikers worden bij elke bewerking van de tenant geweigerd (403 Eolent.TenantSuspended) totdat u de tenant opnieuw activeert. Er wordt niets verwijderd.",
};
export default messages;
