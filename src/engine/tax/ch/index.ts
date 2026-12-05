import type { IncomeTaxContext, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { CH_2026 as R } from './rates-2026';

/** Holding-period reduction of the Zürich property gains tax after `years` of ownership. */
export function chGainsReduction(years: number): number {
  const g = R.gainsReduction, y = Math.floor(years + 1e-9);
  return y < g.from ? 0 : Math.min(g.max, g.first + g.perYear * (y - g.from));
}

/** Federal direct tax on taxable income `x` with bounds scaled by `s`. */
export function chFederal(x: number, s: number): number {
  return x >= R.federalTopFrom * s ? R.federalTopAvg * x : progressive(x, R.federal, s);
}

/**
 * Switzerland, resident and single, canton of Zürich. Amounts arrive in DKK; `fx` is DKK per franc;
 * `mult` is the canton + municipality Steuerfuss (2.14 in the city of Zürich, no church tax).
 * Private capital gains on shares are tax-free; pension contributions (BVG) are deductible.
 */
export function makeCH(o: { fx: number; mult: number }): TaxSystem {
  const fx = o.fx;
  return {
    id: 'ch',
    name: 'Switzerland, Zürich (2026 rules)',
    baseYear: R.baseYear,
    wrapper: null,
    freeAccountMode: 'realisation',

    incomeTax(c: IncomeTaxContext) {
      const s = fx * c.f, year = c.year ?? R.baseYear;
      const own = c.pensionOwn ?? 0, gross = c.salary + own;
      const social = gross > 0 ? R.ahv * gross + R.alv * Math.min(gross, R.alvCap * s) + R.nbu * Math.min(gross, R.nbuCap * s) : 0;
      // net interest paid on a home loan is deductible until the imputed rent goes (2029)
      const cap = c.nki >= 0 ? c.nki : year < R.eigenmietwertEnds ? -Math.min(-c.nki, R.interestCapExtra * fx) : 0;
      const taxable = Math.max(0, c.salary - social + c.pensionPay + c.statePension + (c.rentalIncome ?? 0) + cap);
      const federal = chFederal(taxable, s);
      const canton = progressive(taxable, R.zurich, s) * o.mult;
      // a property gain is taxed on its own by the municipality (Grundstückgewinnsteuer)
      const gains = progressive(c.capGain ?? 0, R.propertyGains, fx);
      return { total: social + federal + canton + gains, am: social, kommune: canton, state: federal + gains, pi: taxable };
    },
    shareIncomeTax: () => 0,
    wrapperTax: () => 0,
    wrapperCap: () => ({ cap: 0, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    // no annual property tax in Zürich; until 2028 the imputed rent on your own home is taxed
    // (approximated at a 25% marginal rate on the imputed rent after the flat maintenance deduction)
    propertyTax: (value, _land, _p, _f, use, year) => ({ evs: use === 'home' && (year ?? R.baseYear) < R.eigenmietwertEnds ? value * R.imputedNetOfValue * 0.25 : 0, grund: 0 }),
    // a main home's gain is deferred when reinvested in a new Swiss home: assumed
    taxableSaleGain: (use, gain, years = 0) => (use === 'home' ? 0 : Math.max(0, gain) * (1 - chGainsReduction(years))),
    closingCosts: (price, loan) => price * R.closingPrice + loan * R.closingLoan,
  };
}
