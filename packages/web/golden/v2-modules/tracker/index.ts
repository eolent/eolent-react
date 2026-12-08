// The frontend module of Tracker: its routes, menu entries and "+ Create" entries, and its texts. `eolent entity add --ui` adds an entity at the marked lines; the rest is yours.
import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { TicketPage } from "./ticket.tsx";
import { ticketMessages } from "./ticket.messages.ts";
import { CommentPage } from "./comment.tsx";
import { commentMessages } from "./comment.messages.ts";
// eolent:imports

/** Register it with `registry.register(trackerModule())` and `catalog.register("tracker", trackerMessages)` (src/modules/index.ts does). */
export function trackerModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Tracker",
    routes: [
      { id: "tracker.tickets", path: "/tickets", component: TicketPage, permission: "Tracker.Tickets.Read" },
      { id: "tracker.tickets.record", path: "/tickets/:id", component: TicketPage, permission: "Tracker.Tickets.Read" },
      { id: "tracker.comments", path: "/comments", component: CommentPage, permission: "Tracker.Comments.Read" },
      { id: "tracker.comments.record", path: "/comments/:id", component: CommentPage, permission: "Tracker.Comments.Read" },
      // eolent:routes
    ],
    menu: [
      { id: "tracker.menu.tickets", label: "tracker.ticket.menu", route: "tracker.tickets", permission: "Tracker.Tickets.Read" },
      { id: "tracker.menu.comments", label: "tracker.comment.menu", route: "tracker.comments", permission: "Tracker.Comments.Read" },
      // eolent:menu
    ],
    create: [
      { id: "tracker.create.tickets", label: "tracker.ticket.new", route: "tracker.tickets", permission: "Tracker.Tickets.Create" },
      { id: "tracker.create.comments", label: "tracker.comment.new", route: "tracker.comments", permission: "Tracker.Comments.Create" },
      // eolent:create
    ],
  };
}

export const trackerMessages = {
  en: {
    ...ticketMessages.en,
    ...commentMessages.en,
    // eolent:messages-en
  },
  cs: {
    ...ticketMessages.cs,
    ...commentMessages.cs,
    // eolent:messages-cs
  },
};
