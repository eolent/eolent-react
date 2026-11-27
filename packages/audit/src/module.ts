import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { AuditPage } from "./audit.tsx";

/**
 * The frontend module of Audit: the log (`/audit-logs`) and one entry (`/audit-logs/:id`), and a menu entry in the group Administration, with the permission of the backend manifest (`Audit.AuditLogs.Read`). The
 * screens are read-only. Register it with `registry.register(auditModule())`, give the shell an `AuditClientProvider`, and register `auditMessages` in the message catalog.
 */
export function auditModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Audit",
    routes: [
      { id: "audit.log", path: "/audit-logs", component: AuditPage, permission: "Audit.AuditLogs.Read" },
      {
        id: "audit.entry",
        path: "/audit-logs/:id",
        component: AuditPage,
        permission: "Audit.AuditLogs.Read",
      },
    ],
    menu: [
      {
        id: "audit.menu.log",
        label: "audit.menu.log",
        route: "audit.log",
        order: 82,
        group: "administration",
        permission: "Audit.AuditLogs.Read",
      },
    ],
  };
}
