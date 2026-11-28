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

## API

### `@eolent/invoicing`

- `InvoicingClientProvider` (function): Gives the screens of the module the client of the backend (`createErpClient`).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `CustomerGroupsPage` (function): The customer groups, which price lists are made for.
- `PriceListsPage` (function): The price lists of the customer groups, with the prices of the products in each.
- `ProductsPage` (function): The products and services that go on invoice lines.
- `TaxRatesPage` (function): The tax rates of VAT.
- `UnitsPage` (function): The units of measure (piece, hour, ...).
- `InvoicesPage` (function): The sales invoices: a filtered list, a new draft, and the editor of the selected invoice (a draft with lines and totals from the backend, confirm, duplicate, print link).
- `useMoney` (function): An amount in the currency of the invoice, written for the reader's culture; the amount itself comes from the backend and is never computed here.
- `invoicingMessages` (value): The texts of the Invoicing screens, by culture; every key starts with `invoicing.` (register them with `createMessageCatalog().register("invoicing", invoicingMessages)`).
- `invoicingModule` (function): The frontend module of Invoicing: a route and a menu entry per screen, with the permissions of the backend manifest (`Invoicing.*`). Register it with `registry.register(invoicingModule())`, give the shell an `InvoicingClientProvider`, and register `invoicingMessages` in the message catalog.
- `CustomerSettingsPage` (function): The invoicing settings of a customer: the customer group that picks its price list, and the e-mail the invoices go to. A customer is a Parties company chosen from the list.
- `SellersPage` (function): The selling organisations of the tenant: the list, a new seller (a Parties company with the defaults of its invoices), and for the selected one its defaults, bank accounts and number series.
- `numberExample` (function): An example of a document number, to show what a format makes: `{yyyy}` is the year of the example date and `{counter:0000}` is the counter written with at least that many digits. It is only an illustration for the person who types the format; the backend takes the real number when an invoice is confirmed.
- `CustomerGroupResponse` (type): A customer group as the API shows it.
- `InvoicePreviewResponse` (type): The totals of an invoice as its lines are now, computed by the backend and saved nowhere.
- `InvoiceResponse` (type): An invoice as the API shows it (`GET /api/v1/invoices/{invoiceId}`): a draft or a confirmed invoice with its lines, VAT rows and totals.
- `PriceListResponse` (type): A price list as the API shows it.
- `ProductResponse` (type): A product as the API shows it.
- `SellerResponse` (type): A seller as the API shows it, with its bank accounts and series.
- `TaxRateResponse` (type): A tax rate as the API shows it.
- `UnitResponse` (type): A unit as the API shows it.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
