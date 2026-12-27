// The frontend module of Notes: its routes, menu entries and "+ Create" entries, and its texts. `eolent entity add --ui` adds an entity at the marked lines; the rest is yours.
import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { NotePage } from "./note.tsx";
import { noteMessages } from "./note.messages.ts";
// eolent:imports

/** Register it with `registry.register(notesModule())` and `catalog.register("notes", notesMessages)` (src/modules/index.ts does). */
export function notesModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Notes",
    routes: [
      { id: "notes.notes", path: "/notes", component: NotePage, permission: "Notes.Notes.Read" },
      { id: "notes.notes.record", path: "/notes/:id", component: NotePage, permission: "Notes.Notes.Read" },
      // eolent:routes
    ],
    menu: [
      { id: "notes.menu.notes", label: "notes.note.menu", route: "notes.notes", permission: "Notes.Notes.Read" },
      // eolent:menu
    ],
    create: [
      { id: "notes.create.notes", label: "notes.note.new", route: "notes.notes", permission: "Notes.Notes.Create" },
      // eolent:create
    ],
  };
}

export const notesMessages = {
  en: {
    ...noteMessages.en,
    // eolent:messages-en
  },
  cs: {
    ...noteMessages.cs,
    // eolent:messages-cs
  },
};
