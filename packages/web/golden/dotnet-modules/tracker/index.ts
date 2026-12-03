// The frontend module of Tracker: its routes, menu entries and "+ Create" entries, and its texts. `eolent entity add --ui` adds an entity at the marked lines; the rest is yours.
import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { TicketPage } from "./ticket.tsx";
import { ticketMessages } from "./ticket.messages.ts";
import { WorkItemPage } from "./work-item.tsx";
import { workItemMessages } from "./work-item.messages.ts";
import { NotePage } from "./note.tsx";
import { noteMessages } from "./note.messages.ts";
import { EntryPage } from "./entry.tsx";
import { entryMessages } from "./entry.messages.ts";
// eolent:imports

/** Register it with `registry.register(trackerModule())` and `catalog.register("tracker", trackerMessages)` (src/modules/index.ts does). */
export function trackerModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Tracker",
    routes: [
      { id: "tracker.tickets", path: "/tickets", component: TicketPage, permission: "Tracker.Tickets.Read" },
      { id: "tracker.tickets.record", path: "/tickets/:id", component: TicketPage, permission: "Tracker.Tickets.Read" },
      { id: "tracker.work-items", path: "/work-items", component: WorkItemPage, permission: "Tracker.WorkItems.Read" },
      { id: "tracker.work-items.record", path: "/work-items/:id", component: WorkItemPage, permission: "Tracker.WorkItems.Read" },
      { id: "tracker.notes", path: "/notes", component: NotePage, permission: "Tracker.Notes.Read" },
      { id: "tracker.notes.record", path: "/notes/:id", component: NotePage, permission: "Tracker.Notes.Read" },
      { id: "tracker.entrys", path: "/entrys", component: EntryPage, permission: "Tracker.Entrys.Read" },
      { id: "tracker.entrys.record", path: "/entrys/:id", component: EntryPage, permission: "Tracker.Entrys.Read" },
      // eolent:routes
    ],
    menu: [
      { id: "tracker.menu.tickets", label: "tracker.ticket.menu", route: "tracker.tickets", permission: "Tracker.Tickets.Read" },
      { id: "tracker.menu.work-items", label: "tracker.workItem.menu", route: "tracker.work-items", permission: "Tracker.WorkItems.Read" },
      { id: "tracker.menu.notes", label: "tracker.note.menu", route: "tracker.notes", permission: "Tracker.Notes.Read" },
      { id: "tracker.menu.entrys", label: "tracker.entry.menu", route: "tracker.entrys", permission: "Tracker.Entrys.Read" },
      // eolent:menu
    ],
    create: [
      { id: "tracker.create.tickets", label: "tracker.ticket.new", route: "tracker.tickets", permission: "Tracker.Tickets.Create" },
      { id: "tracker.create.work-items", label: "tracker.workItem.new", route: "tracker.work-items", permission: "Tracker.WorkItems.Create" },
      { id: "tracker.create.notes", label: "tracker.note.new", route: "tracker.notes", permission: "Tracker.Notes.Create" },
      // eolent:create
    ],
  };
}

export const trackerMessages = {
  en: {
    ...ticketMessages.en,
    ...workItemMessages.en,
    ...noteMessages.en,
    ...entryMessages.en,
    // eolent:messages-en
  },
  cs: {
    ...ticketMessages.cs,
    ...workItemMessages.cs,
    ...noteMessages.cs,
    ...entryMessages.cs,
    // eolent:messages-cs
  },
};
