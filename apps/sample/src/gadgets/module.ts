import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { GadgetsPage, NewLinkPage } from "./pages.tsx";

/** The screens of the test bench (docs/plans/kernel-bench.md). A backend without the bench grants no `Gadgets.*` permission, so nothing of it shows. */
export function gadgetsModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Gadgets",
    routes: [
      { id: "gadgets.list", path: "/gadgets", component: GadgetsPage, permission: "Gadgets.Gadgets.Read" },
      { id: "gadgets.one", path: "/gadgets/:id", component: GadgetsPage, permission: "Gadgets.Gadgets.Read" },
      {
        id: "gadgets.link",
        path: "/gadget-links",
        component: NewLinkPage,
        permission: "Gadgets.Links.Create",
      },
    ],
    menu: [
      {
        id: "gadgets.menu",
        label: "sample.gadgets.menu",
        route: "gadgets.list",
        order: 11,
        permission: "Gadgets.Gadgets.Read",
      },
    ],
    create: [
      {
        id: "gadgets.create.gadget",
        label: "sample.gadgets.new",
        route: "gadgets.list",
        permission: "Gadgets.Gadgets.Create",
      },
      {
        id: "gadgets.create.link",
        label: "sample.gadgets.link.new",
        route: "gadgets.link",
        permission: "Gadgets.Links.Create",
      },
    ],
  };
}
