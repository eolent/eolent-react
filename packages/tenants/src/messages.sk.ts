// Slovak texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Tenanty",
  "tenants.search.tenants": "Tenanty",
  "tenants.title": "Tenanty",
  "tenants.new": "Nový tenant",
  "tenants.none": "Zatiaľ žiadne tenanty.",
  "tenants.empty": "Vyhľadávanie nič nenašlo.",
  "tenants.search": "Hľadať podľa názvu alebo slugu",
  "tenants.status.any": "Akýkoľvek stav",
  "tenants.status.active": "Aktívny",
  "tenants.status.suspended": "Pozastavený",
  "tenants.field.name": "Názov",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Stav",
  "tenants.field.id": "Id tenanta",
  "tenants.field.createdAt": "Vytvorené",
  "tenants.field.suspendedAt": "Pozastavené",
  "tenants.field.administrator": "E-mail prvého administrátora",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug": "Krátky názov tenanta malými písmenami: môže tenanta pomenovať v názve hostiteľa.",
  "tenants.help.name": "Ako sa tenant zobrazuje jeho ľuďom a v zoznamoch.",
  "tenants.help.administrator":
    "Overená e-mailová adresa osoby, ktorá tenanta spravuje a môže pozvať ostatných. Nechajte prázdne, ak chcete niekoho pozvať neskôr; dovtedy sa do tenanta nikto nemôže prihlásiť.",
  "tenants.id.help":
    "Váš poskytovateľ identity musí toto id vložiť do tokenov ľudí tenanta (claim tenant_id). Vytvorenie tenanta tu to nerobí.",
  "tenants.create": "Vytvoriť",
  "tenants.cancel": "Zrušiť",
  "tenants.tab.administrators": "Administrátori",
  "tenants.admins.help":
    "Pozvite osobu ako administrátora tohto tenanta: pri prvom prihlásení touto e-mailovou adresou bude mať rolu administrátora. Žiadna správa sa neodosiela: dajte jej vedieť.",
  "tenants.admins.invite": "Pozvať administrátora",
  "tenants.admins.invited": "Pozvánka je uložená.",
  "tenants.action.suspend": "Pozastaviť tenanta",
  "tenants.action.reactivate": "Znova aktivovať tenanta",
  "tenants.suspended": "Tenant je pozastavený.",
  "tenants.reactivated": "Tenant je znova aktívny.",
  "tenants.suspend.title": "Pozastaviť tenanta {name}?",
  "tenants.suspend.detail":
    "Jeho ľudia budú odmietnutí pri každej operácii tenanta (403 Eolent.TenantSuspended), kým ho znova neaktivujete. Nič sa neodstráni.",
};
export default messages;
