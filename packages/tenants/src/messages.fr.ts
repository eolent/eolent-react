// French texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Locataires",
  "tenants.search.tenants": "Locataires",
  "tenants.title": "Locataires",
  "tenants.new": "Nouveau locataire",
  "tenants.none": "Aucun locataire pour le moment.",
  "tenants.empty": "Aucun résultat ne correspond à cette recherche.",
  "tenants.search": "Rechercher par nom ou par slug",
  "tenants.status.any": "Tous les statuts",
  "tenants.status.active": "Actif",
  "tenants.status.suspended": "Suspendu",
  "tenants.field.name": "Nom",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Statut",
  "tenants.field.id": "Identifiant du locataire",
  "tenants.field.createdAt": "Créé le",
  "tenants.field.suspendedAt": "Suspendu le",
  "tenants.field.administrator": "E-mail du premier administrateur",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug":
    "Un nom court pour le locataire, en minuscules : il peut désigner le locataire dans un nom d’hôte.",
  "tenants.help.name": "Le nom sous lequel le locataire apparaît pour ses utilisateurs et dans les listes.",
  "tenants.help.administrator":
    "L’adresse e-mail vérifiée de la personne qui administre le locataire et peut inviter les autres. Laissez vide pour inviter quelqu’un plus tard ; d’ici là, personne ne peut se connecter au locataire.",
  "tenants.id.help":
    "Votre fournisseur d’identité doit placer cet identifiant dans les jetons des utilisateurs du locataire (la revendication tenant_id). La création du locataire ici ne le fait pas.",
  "tenants.create": "Créer",
  "tenants.cancel": "Annuler",
  "tenants.tab.administrators": "Administrateurs",
  "tenants.admins.help":
    "Invitez une personne comme administrateur de ce locataire : elle détient le rôle d’administrateur dès sa première connexion avec cette adresse e-mail. Aucun message n’est envoyé : prévenez-la.",
  "tenants.admins.invite": "Inviter un administrateur",
  "tenants.admins.invited": "L’invitation est enregistrée.",
  "tenants.action.suspend": "Suspendre le locataire",
  "tenants.action.reactivate": "Réactiver le locataire",
  "tenants.suspended": "Le locataire est suspendu.",
  "tenants.reactivated": "Le locataire est de nouveau actif.",
  "tenants.suspend.title": "Suspendre {name} ?",
  "tenants.suspend.detail":
    "Ses utilisateurs sont refusés pour toute opération du locataire (403 Eolent.TenantSuspended) jusqu’à ce que vous le réactiviez. Rien n’est supprimé.",
};
export default messages;
