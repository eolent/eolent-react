// The frontend module of Sales: its routes, menu entries and "+ Create" entries, and its texts. `eolent entity add --ui` adds an entity at the marked lines; the rest is yours.
import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { ProductPage } from "./product.tsx";
import { productMessages } from "./product.messages.ts";
import { OrderPage } from "./order.tsx";
import { orderMessages } from "./order.messages.ts";
import { OrderLinePage } from "./order-line.tsx";
import { orderLineMessages } from "./order-line.messages.ts";
import { DeliveryPage } from "./delivery.tsx";
import { deliveryMessages } from "./delivery.messages.ts";
// eolent:imports

/** Register it with `registry.register(salesModule())` and `catalog.register("sales", salesMessages)` (src/modules/index.ts does). */
export function salesModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Sales",
    routes: [
      { id: "sales.products", path: "/products", component: ProductPage, permission: "Sales.Products.Read" },
      { id: "sales.products.record", path: "/products/:id", component: ProductPage, permission: "Sales.Products.Read" },
      { id: "sales.orders", path: "/orders", component: OrderPage, permission: "Sales.Orders.Read" },
      { id: "sales.orders.record", path: "/orders/:id", component: OrderPage, permission: "Sales.Orders.Read" },
      { id: "sales.order-lines", path: "/order-lines", component: OrderLinePage, permission: "Sales.OrderLines.Read" },
      { id: "sales.order-lines.record", path: "/order-lines/:id", component: OrderLinePage, permission: "Sales.OrderLines.Read" },
      { id: "sales.deliveries", path: "/deliveries", component: DeliveryPage, permission: "Sales.Deliveries.Read" },
      { id: "sales.deliveries.record", path: "/deliveries/:id", component: DeliveryPage, permission: "Sales.Deliveries.Read" },
      // eolent:routes
    ],
    menu: [
      { id: "sales.menu.products", label: "sales.product.menu", route: "sales.products", permission: "Sales.Products.Read" },
      { id: "sales.menu.orders", label: "sales.order.menu", route: "sales.orders", permission: "Sales.Orders.Read" },
      { id: "sales.menu.order-lines", label: "sales.orderLine.menu", route: "sales.order-lines", permission: "Sales.OrderLines.Read" },
      { id: "sales.menu.deliveries", label: "sales.delivery.menu", route: "sales.deliveries", permission: "Sales.Deliveries.Read" },
      // eolent:menu
    ],
    create: [
      { id: "sales.create.products", label: "sales.product.new", route: "sales.products", permission: "Sales.Products.Create" },
      { id: "sales.create.orders", label: "sales.order.new", route: "sales.orders", permission: "Sales.Orders.Create" },
      { id: "sales.create.order-lines", label: "sales.orderLine.new", route: "sales.order-lines", permission: "Sales.OrderLines.Create" },
      { id: "sales.create.deliveries", label: "sales.delivery.new", route: "sales.deliveries", permission: "Sales.Deliveries.Create" },
      // eolent:create
    ],
  };
}

export const salesMessages = {
  en: {
    ...productMessages.en,
    ...orderMessages.en,
    ...orderLineMessages.en,
    ...deliveryMessages.en,
    // eolent:messages-en
  },
  cs: {
    ...productMessages.cs,
    ...orderMessages.cs,
    ...orderLineMessages.cs,
    ...deliveryMessages.cs,
    // eolent:messages-cs
  },
};
