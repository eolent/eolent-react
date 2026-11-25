# @eolent/invoicing

The screens of the Invoicing module: sellers with their number series and bank accounts, tax rates, units, products, customer groups, price lists, the invoicing settings of a customer and the sales invoices. It is a frontend module for the Eolent shell: routes, menu entries, the permissions of the backend manifest, and texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/invoicing
```

```tsx
import { InvoicingClientProvider, invoicingMessages, invoicingModule } from "@eolent/invoicing";

registry.register(invoicingModule());
catalog.register("invoicing", invoicingMessages);
// <InvoicingClientProvider client={erpClient}> around the shell
```

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
