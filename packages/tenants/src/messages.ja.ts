// Japanese texts: machine draft, unreviewed (see docs/languages.md in eolent/eolent).
const messages: Readonly<Record<string, string>> = {
  "tenants.menu.tenants": "テナント",
  "tenants.search.tenants": "テナント",
  "tenants.title": "テナント",
  "tenants.new": "新しいテナント",
  "tenants.none": "テナントはまだありません。",
  "tenants.empty": "この検索に一致するものはありません。",
  "tenants.search": "名前またはスラッグで検索",
  "tenants.status.any": "すべてのステータス",
  "tenants.status.active": "有効",
  "tenants.status.suspended": "停止中",
  "tenants.field.name": "名前",
  "tenants.field.slug": "スラッグ",
  "tenants.field.status": "ステータス",
  "tenants.field.id": "テナント ID",
  "tenants.field.createdAt": "作成日",
  "tenants.field.suspendedAt": "停止日",
  "tenants.field.administrator": "最初の管理者のメール",
  "tenants.field.adminEmail": "メール",
  "tenants.help.slug": "テナントの短い名前です。小文字で入力します。ホスト名でテナントを示すために使えます。",
  "tenants.help.name": "テナントのユーザーや一覧での表示名です。",
  "tenants.help.administrator":
    "テナントを管理し、他のユーザーを招待できる人の確認済みメールアドレスです。空のままにして後で招待することもできますが、それまでは誰もテナントにサインインできません。",
  "tenants.id.help":
    "ID プロバイダーは、テナントのユーザーのトークンにこの ID (クレーム tenant_id) を入れる必要があります。ここでテナントを作成しても、これは行われません。",
  "tenants.create": "作成",
  "tenants.cancel": "キャンセル",
  "tenants.tab.administrators": "管理者",
  "tenants.admins.help":
    "このテナントの管理者としてユーザーを招待します。このメールアドレスで初めてサインインしたときに、管理者ロールが付与されます。メッセージは送信されないため、本人に直接お知らせください。",
  "tenants.admins.invite": "管理者を招待",
  "tenants.admins.invited": "招待を保存しました。",
  "tenants.action.suspend": "テナントを停止",
  "tenants.action.reactivate": "テナントを再開",
  "tenants.suspended": "テナントを停止しました。",
  "tenants.reactivated": "テナントが再び有効になりました。",
  "tenants.suspend.title": "{name}を停止しますか?",
  "tenants.suspend.detail":
    "再開するまで、テナントのユーザーはテナントのすべての操作を拒否されます (403 Eolent.TenantSuspended)。何も削除されません。",
};
export default messages;
