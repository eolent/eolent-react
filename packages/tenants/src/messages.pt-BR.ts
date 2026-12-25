// Brazilian Portuguese texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Locatários",
  "tenants.search.tenants": "Locatários",
  "tenants.title": "Locatários",
  "tenants.new": "Novo locatário",
  "tenants.none": "Nenhum locatário ainda.",
  "tenants.empty": "Nada corresponde a esta pesquisa.",
  "tenants.search": "Pesquisar por nome ou slug",
  "tenants.status.any": "Qualquer estado",
  "tenants.status.active": "Ativo",
  "tenants.status.suspended": "Suspenso",
  "tenants.field.name": "Nome",
  "tenants.field.slug": "Slug",
  "tenants.field.status": "Estado",
  "tenants.field.id": "Id do locatário",
  "tenants.field.createdAt": "Criado em",
  "tenants.field.suspendedAt": "Suspenso em",
  "tenants.field.administrator": "E-mail do primeiro administrador",
  "tenants.field.adminEmail": "E-mail",
  "tenants.help.slug":
    "Um nome curto para o locatário, em minúsculas: ele pode identificar o locatário em um nome de host.",
  "tenants.help.name": "Como o locatário aparece para as suas pessoas e nas listas.",
  "tenants.help.administrator":
    "O endereço de e-mail verificado da pessoa que administra o locatário e pode convidar as demais. Deixe em branco para convidar alguém depois; até lá, ninguém consegue entrar no locatário.",
  "tenants.id.help":
    "O seu provedor de identidade precisa colocar este id nos tokens das pessoas do locatário (a claim tenant_id). Criar o locatário aqui não faz isso.",
  "tenants.create": "Criar",
  "tenants.cancel": "Cancelar",
  "tenants.tab.administrators": "Administradores",
  "tenants.admins.help":
    "Convide uma pessoa como administradora deste locatário: ela terá a função de administrador ao entrar pela primeira vez com este endereço de e-mail. Nenhuma mensagem é enviada: avise a pessoa.",
  "tenants.admins.invite": "Convidar administrador",
  "tenants.admins.invited": "O convite foi salvo.",
  "tenants.action.suspend": "Suspender locatário",
  "tenants.action.reactivate": "Reativar locatário",
  "tenants.suspended": "O locatário foi suspenso.",
  "tenants.reactivated": "O locatário está ativo novamente.",
  "tenants.suspend.title": "Suspender {name}?",
  "tenants.suspend.detail":
    "As pessoas do locatário são recusadas em todas as operações (403 Eolent.TenantSuspended) até que você o reative. Nada é excluído.",
};
export default messages;
