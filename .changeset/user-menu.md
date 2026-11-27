---
"@eolent/core": minor
"@eolent/shell": minor
---

The header has a person's menu and shows the tenant. `GET /api/v1/me/access` may carry the tenant's display name (`tenantName`, optional in the specification): `parseAccessResponse` reads it (anything but a non-empty string is taken as no name, so a cosmetic field never stops the application) and `Access.tenantName` has it. `Shell` shows the name beside the title, and the user, the application's own controls (`actions`: language, theme) and Sign out are in a menu behind an avatar button named "Account menu: <name>" (a disclosure panel: Escape closes it and returns the focus to the button, so does a click outside). With nobody signed in the controls stay in the header as before. New texts `shell.user.menu` and `shell.user.tenant`. **Tests and applications that clicked "Sign out" or the language and theme buttons in the header open the menu first.**
