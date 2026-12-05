import type { TaxSystem } from '../types';

/** Simple flat rates. A template for adding other countries' systems. */
export function makeFlat(income: number, gains: number): TaxSystem {
  return {
    id: 'flat',
    name: 'Simple flat rates',
    baseYear: 2026,
    incomeTax(c) {
      const pi = c.salary + c.pensionPay + c.statePension + (c.rentalIncome ?? 0);
      const t = income * Math.max(0, pi + c.nki);
      return { total: t, am: 0, kommune: 0, state: t, pi };
    },
    shareIncomeTax: g => Math.max(0, g) * gains,
    wrapperTax: g => Math.max(0, g) * gains,
    wrapperCap: () => ({ cap: Infinity, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    propertyTax: value => ({ evs: value * 0.005, grund: 0 }),
    saleGainTaxable: use => use === 'rental',
    closingCosts: () => 0,
  };
}
