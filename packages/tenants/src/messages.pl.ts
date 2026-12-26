// Polish texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Dzierżawcy",
  "tenants.search.tenants": "Dzierżawcy",
  "tenants.title": "Dzierżawcy",
  "tenants.new": "Nowy dzierżawca",
  "tenants.none": "Brak dzierżawców.",
  "tenants.empty": "Nic nie pasuje do tego wyszukiwania.",
  "tenants.search": "Szukaj według nazwy lub sluga",
  "tenants.status.any": "Dowolny stan",
  "tenants.status.active": "Aktywny",
  "tenants.status.suspended": "Zawieszony",
  "tenants.field.name": "Nazwa",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Stan",
  "tenants.field.id": "Identyfikator dzierżawcy",
  "tenants.field.createdAt": "Utworzono",
  "tenants.field.suspendedAt": "Zawieszono",
  "tenants.field.administrator": "Adres e-mail pierwszego administratora",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug": "Krótka nazwa dzierżawcy, małymi literami: może wskazywać dzierżawcę w nazwie hosta.",
  "tenants.help.name": "Jak dzierżawca jest wyświetlany jego osobom i na listach.",
  "tenants.help.administrator":
    "Zweryfikowany adres e-mail osoby, która administruje dzierżawcą i może zapraszać pozostałych. Pozostaw puste, aby zaprosić ją później; do tego czasu nikt nie może zalogować się do dzierżawcy.",
  "tenants.id.help":
    "Państwa dostawca tożsamości musi umieścić ten identyfikator w tokenach osób dzierżawcy (claim tenant_id). Utworzenie dzierżawcy tutaj tego nie robi.",
  "tenants.create": "Utwórz",
  "tenants.cancel": "Anuluj",
  "tenants.tab.administrators": "Administratorzy",
  "tenants.admins.help":
    "Zaproś osobę jako administratora tego dzierżawcy: otrzyma rolę administratora przy pierwszym logowaniu tym adresem e-mail. Żadna wiadomość nie jest wysyłana: proszę poinformować tę osobę.",
  "tenants.admins.invite": "Zaproś administratora",
  "tenants.admins.invited": "Zaproszenie zostało zapisane.",
  "tenants.action.suspend": "Zawieś dzierżawcę",
  "tenants.action.reactivate": "Aktywuj dzierżawcę ponownie",
  "tenants.suspended": "Dzierżawca został zawieszony.",
  "tenants.reactivated": "Dzierżawca jest znowu aktywny.",
  "tenants.suspend.title": "Zawiesić {name}?",
  "tenants.suspend.detail":
    "Jego osoby są odrzucane przy każdej operacji dzierżawcy (403 Eolent.TenantSuspended), dopóki go Państwo nie aktywują ponownie. Nic nie jest usuwane.",
};
export default messages;
