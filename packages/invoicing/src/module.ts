import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { CustomerSettingsPage } from "./settings.tsx";
import { CustomerGroupsPage, PriceListsPage, ProductsPage, TaxRatesPage, UnitsPage } from "./masterdata.tsx";
import { InvoicesPage } from "./invoices.tsx";
import { SellersPage } from "./sellers.tsx";
import { invoicingSearches } from "./search.ts";

/**
 * The frontend module of Invoicing: a route and a menu entry per screen, with the permissions of the backend manifest (`Invoicing.*`). Register it with `registry.register(invoicingModule())`, give the
 * shell an `InvoicingClientProvider`, and register `invoicingMessages` in the message catalog.
 */
export function invoicingModule(): ModuleRegistration<ComponentType> {
  const read = "Invoicing.Catalog.Read";
  return {
    name: "Invoicing",
    routes: [
      {
        id: "invoicing.invoices",
        path: "/invoices",
        component: InvoicesPage,
        permission: "Invoicing.Invoices.Read",
      },
      {
        id: "invoicing.invoice",
        path: "/invoices/:id",
        component: InvoicesPage,
        permission: "Invoicing.Invoices.Read",
      },
      { id: "invoicing.sellers", path: "/sellers", component: SellersPage, permission: read },
      { id: "invoicing.seller", path: "/sellers/:id", component: SellersPage, permission: read },
      { id: "invoicing.rates", path: "/tax-rates", component: TaxRatesPage, permission: read },
      { id: "invoicing.units", path: "/units", component: UnitsPage, permission: read },
      { id: "invoicing.products", path: "/products", component: ProductsPage, permission: read },
      { id: "invoicing.groups", path: "/customer-groups", component: CustomerGroupsPage, permission: read },
      { id: "invoicing.lists", path: "/price-lists", component: PriceListsPage, permission: read },
      {
        id: "invoicing.settings",
        path: "/customer-settings",
        component: CustomerSettingsPage,
        permission: read,
      },
    ],
    menu: [
      {
        id: "invoicing.menu.invoices",
        label: "invoicing.menu.invoices",
        route: "invoicing.invoices",
        order: 10,
        group: "sales",
        permission: "Invoicing.Invoices.Read",
      },
      {
        id: "invoicing.menu.sellers",
        label: "invoicing.menu.sellers",
        route: "invoicing.sellers",
        order: 50,
        group: "settings",
        permission: read,
      },
      {
        id: "invoicing.menu.rates",
        label: "invoicing.menu.rates",
        route: "invoicing.rates",
        order: 44,
        group: "catalog",
        permission: read,
      },
      {
        id: "invoicing.menu.units",
        label: "invoicing.menu.units",
        route: "invoicing.units",
        order: 43,
        group: "catalog",
        permission: read,
      },
      {
        id: "invoicing.menu.products",
        label: "invoicing.menu.products",
        route: "invoicing.products",
        order: 40,
        group: "catalog",
        permission: read,
      },
      {
        id: "invoicing.menu.groups",
        label: "invoicing.menu.groups",
        route: "invoicing.groups",
        order: 42,
        group: "catalog",
        permission: read,
      },
      {
        id: "invoicing.menu.lists",
        label: "invoicing.menu.lists",
        route: "invoicing.lists",
        order: 41,
        group: "catalog",
        permission: read,
      },
      {
        id: "invoicing.menu.settings",
        label: "invoicing.menu.settings",
        route: "invoicing.settings",
        order: 51,
        group: "settings",
        permission: read,
      },
    ],
    create: [
      {
        id: "invoicing.create.invoice",
        label: "invoicing.invoices.new",
        route: "invoicing.invoices",
        permission: "Invoicing.Invoices.Create",
      },
      {
        id: "invoicing.create.product",
        label: "invoicing.products.new",
        route: "invoicing.products",
        permission: "Invoicing.Catalog.Manage",
      },
    ],
    search: invoicingSearches,
  };
}
