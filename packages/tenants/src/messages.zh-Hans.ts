// Simplified Chinese texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "租户",
  "tenants.search.tenants": "租户",
  "tenants.title": "租户",
  "tenants.new": "新建租户",
  "tenants.none": "尚无租户。",
  "tenants.empty": "没有符合此搜索的内容。",
  "tenants.search": "按名称或标识名搜索",
  "tenants.status.any": "任意状态",
  "tenants.status.active": "已启用",
  "tenants.status.suspended": "已暂停",
  "tenants.field.name": "名称",
  "tenants.field.slug": "标识名",
  "tenants.field.status": "状态",
  "tenants.field.id": "租户标识符",
  "tenants.field.createdAt": "创建时间",
  "tenants.field.suspendedAt": "暂停时间",
  "tenants.field.administrator": "首位管理员的电子邮件",
  "tenants.field.adminEmail": "电子邮件",
  "tenants.help.slug": "租户的简短名称，使用小写：它可以在主机名中指代该租户。",
  "tenants.help.name": "租户在其成员面前和列表中的显示方式。",
  "tenants.help.administrator":
    "负责管理该租户并可邀请其他人的人员的已验证电子邮件地址。留空则稍后再邀请；在此之前，没有人可以登录该租户。",
  "tenants.id.help":
    "您的身份提供方必须把此标识符放入该租户成员的令牌中（声明 tenant_id）。在此创建租户并不会做到这一点。",
  "tenants.create": "创建",
  "tenants.cancel": "取消",
  "tenants.tab.administrators": "管理员",
  "tenants.admins.help":
    "邀请某人成为此租户的管理员：对方首次使用该电子邮件地址登录时即拥有管理员角色。系统不会发送任何消息：请自行通知对方。",
  "tenants.admins.invite": "邀请管理员",
  "tenants.admins.invited": "邀请已保存。",
  "tenants.action.suspend": "暂停租户",
  "tenants.action.reactivate": "重新启用租户",
  "tenants.suspended": "该租户已被暂停。",
  "tenants.reactivated": "该租户已重新启用。",
  "tenants.suspend.title": "暂停{name}？",
  "tenants.suspend.detail":
    "在您重新启用之前，其成员的所有租户操作都会被拒绝（403 Eolent.TenantSuspended）。不会删除任何内容。",
};
export default messages;
