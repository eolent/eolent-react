// The frontend module of Sales: its routes, menu entries and "+ Create" entries, and its texts. `eolent entity add --ui` adds an entity at the marked lines; the rest is yours.
import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { QuotePage } from "./quote.tsx";
import { quoteMessages } from "./quote.messages.ts";
// eolent:imports

/** Register it with `registry.register(salesModule())` and `catalog.register("sales", salesMessages)` (src/modules/index.ts does). */
export function salesModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Sales",
    routes: [
      { id: "sales.quotes", path: "/quotes", component: QuotePage, permission: "Sales.Quotes.Read" },
      { id: "sales.quotes.record", path: "/quotes/:id", component: QuotePage, permission: "Sales.Quotes.Read" },
      // eolent:routes
    ],
    menu: [
      { id: "sales.menu.quotes", label: "sales.quote.menu", route: "sales.quotes", permission: "Sales.Quotes.Read" },
      // eolent:menu
    ],
    create: [
      { id: "sales.create.quotes", label: "sales.quote.new", route: "sales.quotes", permission: "Sales.Quotes.Create" },
      // eolent:create
    ],
  };
}

export const salesMessages = {
  en: {
    ...quoteMessages.en,
    // eolent:messages-en
  },
  cs: {
    ...quoteMessages.cs,
    // eolent:messages-cs
  },
};
