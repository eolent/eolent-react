// Spanish texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "Inquilinos",
  "tenants.search.tenants": "Inquilinos",
  "tenants.title": "Inquilinos",
  "tenants.new": "Nuevo inquilino",
  "tenants.none": "Aún no hay inquilinos.",
  "tenants.empty": "Nada coincide con esta búsqueda.",
  "tenants.search": "Buscar por nombre o identificador corto",
  "tenants.status.any": "Cualquier estado",
  "tenants.status.active": "Activo",
  "tenants.status.suspended": "Suspendido",
  "tenants.field.name": "Nombre",
  "tenants.field.slug": "Identificador corto",
  "tenants.field.status": "Estado",
  "tenants.field.id": "Id del inquilino",
  "tenants.field.createdAt": "Creado",
  "tenants.field.suspendedAt": "Suspendido",
  "tenants.field.administrator": "Correo electrónico del primer administrador",
  "tenants.field.adminEmail": "Correo electrónico",
  "tenants.help.slug":
    "Un nombre corto para el inquilino, en minúsculas: puede identificar al inquilino en un nombre de host.",
  "tenants.help.name": "Cómo se muestra el inquilino a sus personas y en las listas.",
  "tenants.help.administrator":
    "La dirección de correo electrónico verificada de la persona que administra el inquilino y puede invitar al resto. Déjela vacía para invitar a alguien más tarde; hasta entonces nadie podrá iniciar sesión en el inquilino.",
  "tenants.id.help":
    "Su proveedor de identidad debe incluir este id en los tokens de las personas del inquilino (la declaración tenant_id). Crear el inquilino aquí no lo hace.",
  "tenants.create": "Crear",
  "tenants.cancel": "Cancelar",
  "tenants.tab.administrators": "Administradores",
  "tenants.admins.help":
    "Invite a una persona como administradora de este inquilino: tendrá el rol de administrador cuando inicie sesión por primera vez con esta dirección de correo electrónico. No se envía ningún mensaje: avísele usted.",
  "tenants.admins.invite": "Invitar administrador",
  "tenants.admins.invited": "La invitación se ha guardado.",
  "tenants.action.suspend": "Suspender inquilino",
  "tenants.action.reactivate": "Reactivar inquilino",
  "tenants.suspended": "El inquilino está suspendido.",
  "tenants.reactivated": "El inquilino vuelve a estar activo.",
  "tenants.suspend.title": "¿Suspender a {name}?",
  "tenants.suspend.detail":
    "Sus personas verán denegada cualquier operación del inquilino (403 Eolent.TenantSuspended) hasta que lo reactive. No se elimina nada.",
};
export default messages;
