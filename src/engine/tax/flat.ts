import type { TaxSystem } from '../types';

/** Simple flat rates. A template for adding other countries' systems. */
/** Plain assumptions for any country: one income rate, one gains rate, a property tax and buying costs. */
export function makeFlat(income: number, gains: number, property = 0.005, buyCost = 0): TaxSystem {
  return {
    id: 'flat',
    name: 'Generic country (plain assumptions)',
    baseYear: 2026,
    // a template: the wrapper and free account are both taxed at the gains rate
    wrapper: 'Tax-advantaged account',
    freeAccountMode: 'choice',
    incomeTax(c) {
      const pi = c.salary + c.pensionPay + c.statePension + (c.rentalIncome ?? 0);
      const t = income * Math.max(0, pi + c.nki + (c.capGain ?? 0));
      return { total: t, am: 0, kommune: 0, state: t, pi };
    },
    shareIncomeTax: g => Math.max(0, g) * gains,
    wrapperTax: g => Math.max(0, g) * gains,
    wrapperCap: () => ({ cap: Infinity, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    propertyTax: value => ({ evs: value * property, grund: 0 }),
    taxableSaleGain: (use, gain) => (use === 'rental' ? gain : 0),
    closingCosts: price => price * buyCost,
  };
}
