import { useCulture } from "@eolent/shell";

/** An amount in the currency of the invoice, written for the reader's culture; the amount itself comes from the backend and is never computed here. */
export function useMoney(): (amount: number | null | undefined, currency: string) => string {
  const culture = useCulture();
  return (amount, currency) => {
    if (amount === null || amount === undefined) {
      return "";
    }
    try {
      return new Intl.NumberFormat(culture, { style: "currency", currency }).format(amount);
    } catch {
      // A code that is not a currency (the backend has refused it, or an old record): the number with two decimals and the code.
      return `${new Intl.NumberFormat(culture, { minimumFractionDigits: 2 }).format(amount)} ${currency}`;
    }
  };
}

/** A plain number (a quantity, a rate) written for the reader's culture, with as many decimals as the value has up to six; the number itself comes from the backend. */
export function useNumber(): (value: number | null | undefined) => string {
  const culture = useCulture();
  return (value) =>
    value === null || value === undefined
      ? ""
      : new Intl.NumberFormat(culture, { maximumFractionDigits: 6 }).format(value);
}
