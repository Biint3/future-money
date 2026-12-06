import type { HomeIncome, IncomeTaxContext, IncomeTaxResult, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { CH_2026 as R } from './rates-2026';

/** Holding-period reduction of the Zürich property gains tax after `years` of ownership. */
export function chGainsReduction(years: number): number {
  const g = R.gainsReduction, y = Math.floor(years + 1e-9);
  return y < g.from ? 0 : Math.min(g.max, g.first + g.perYear * (y - g.from));
}

/** Short-holding surcharge of the Zürich property gains tax: +50% within a year, +25% within two. */
export function chGainsSurcharge(years: number): number {
  for (const [y, r] of R.gainsSurcharge) if (years < y) return r;
  return 0;
}

/**
 * Zürich property gains tax on a gain `gain` in francs after `years` held: the § 225 tariff, its short-holding
 * surcharge and long-holding reduction.
 */
export function chGainsTax(gain: number, years: number): number {
  if (gain <= 0) return 0;
  return progressive(gain, R.propertyGains) * (1 + chGainsSurcharge(years)) * (1 - chGainsReduction(years));
}

/** Imputed rent taxed on homes in Switzerland you use yourself, after the flat maintenance deduction; none from 2029. */
export function chImputedRent(h: HomeIncome | undefined, year: number): number {
  if (!h || year >= R.eigenmietwertEnds) return 0;
  return (h.ownHere + h.holidayHere) * R.eigenmietwert * (1 - R.maintenanceFlat);
}

/** Zürich wealth tax in francs on net wealth `net`, bounds scaled by `s`, times the Steuerfuss; a married couple's on their tariff. */
export function chWealthTax(net: number, mult: number, s = 1, married = false): number {
  return net > 0 ? progressive(net, married ? R.wealthMarried : R.wealth, s) * mult : 0;
}

/** Federal direct tax on taxable income `x` with bounds scaled by `s`; a married couple's on the married tariff. */
export function chFederal(x: number, s: number, married = false): number {
  if (married) return x >= R.federalMarriedTopFrom * s ? R.federalTopAvg * x : progressive(x, R.federalMarried, s);
  return x >= R.federalTopFrom * s ? R.federalTopAvg * x : progressive(x, R.federal, s);
}

/** The two-earner deductions in francs on the lower of two earned incomes: federal and Zürich. */
export function chTwoEarner(lower: number, s = 1): { federal: number; zurich: number } {
  if (lower <= 0) return { federal: 0, zurich: 0 };
  const t = R.federalTwoEarner;
  return { federal: Math.min(lower, Math.max(t.min * s, Math.min(t.max * s, t.share * lower))), zurich: Math.min(lower, R.zurichTwoEarner * s) };
}

/**
 * Switzerland, resident and single, canton of Zürich. Amounts arrive in DKK; `fx` is DKK per franc;
 * `mult` is the canton + municipality Steuerfuss (2.14 in the city of Zürich, no church tax).
 * Private capital gains on shares are tax-free; pension contributions (BVG) are deductible.
 */
export function makeCH(o: { fx: number; mult: number }): TaxSystem {
  const fx = o.fx;
  /** One person's tax, or a married couple's together. */
  const calc = (cs: IncomeTaxContext[]): IncomeTaxResult => {
    const c = cs[0], s = fx * c.f, year = c.year ?? R.baseYear, married = cs.length > 1;
    let social = 0, earned = 0, income = 0, rental = 0, imputed = 0, nki = 0, letInterest = 0;
    const work: number[] = [];
    for (const p of cs) {
      const gross = p.salary + (p.pensionOwn ?? 0);
      const soc = gross > 0 ? R.ahv * gross + R.alv * Math.min(gross, R.alvCap * s) + R.nbu * Math.min(gross, R.nbuCap * s) : 0;
      social += soc; work.push(Math.max(0, p.salary - soc)); earned += p.salary - soc;
      income += p.pensionPay + p.statePension;
      // homes in Switzerland you use yourself: their imputed rent is income until 2028
      imputed += chImputedRent(p.homes, year); rental += p.rentalIncome ?? 0; nki += p.nki; letInterest += p.homes?.letInterest ?? 0;
    }
    // net interest paid: deductible up to investment income + 50.000 (one return) until 2028; from 2029 only the let homes' share
    const paid = Math.max(0, -nki);
    const deductible = year < R.eigenmietwertEnds ? Math.min(paid, imputed + Math.max(0, rental) + R.interestCapExtra * fx) : Math.min(paid, letInterest);
    const capital = nki >= 0 ? nki : -deductible;
    const taxable = Math.max(0, earned + income + rental + imputed + capital);
    const two = married ? chTwoEarner(Math.min(...work), s) : { federal: 0, zurich: 0 };
    const fedBase = Math.max(0, taxable - two.federal - (married ? R.federalMarriedDeduction * s : 0)), zhBase = Math.max(0, taxable - two.zurich);
    const federal = chFederal(fedBase, s, married);
    const canton = progressive(zhBase, married ? R.zurichMarried : R.zurich, s) * o.mult;
    return { total: social + federal + canton, am: social, kommune: canton, state: federal, pi: taxable };
  };
  return {
    id: 'ch',
    name: 'Switzerland, Zürich (2026 rules)',
    baseYear: R.baseYear,
    wrapper: null,
    freeAccountMode: 'realisation',

    imputesHomes: true,

    incomeTax: c => calc([c]),
    // a married couple: one return on their incomes together, the married tariffs, the two-earner deductions (DBG
    // art. 9, StG ZH § 7). Individual taxation is law from 2032 (vote of 8 March 2026), not yet modelled.
    couple: { optional: false, tax: (a, b) => calc([a, b]) },
    wealthJoint: true,
    shareIncomeTax: () => 0,
    wrapperTax: () => 0,
    wrapperCap: () => ({ cap: 0, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    // no annual property tax in Zürich (the imputed rent is income tax, above)
    propertyTax: () => ({ evs: 0, grund: 0 }),
    // private gains on property are not income: Switzerland's own are taxed on their own (saleTax), those abroad exempt
    taxableSaleGain: () => 0,
    // the property gains tax of the municipality where the home is, wherever you live; a main home's tax deferred in
    // the share reinvested in a new home in Switzerland you live in. A home owned today is taken as held 2 years or more.
    saleTax: x => {
      const years = x.sale.ownedToday ? Math.max(2, x.years) : x.years;
      const t = chGainsTax(x.gain / fx, years) * fx;
      return x.use === 'home' ? t * (1 - x.sale.reinvestHere) : t;
    },
    closingCosts: (price, loan) => price * R.closingPrice + loan * R.closingLoan,
    // Zürich wealth tax: Swiss homes at their tax value less their loans; homes abroad and pensions exempt
    wealthTax(w) {
      const s = fx * w.f;
      const homes = w.homes.filter(h => h.here).reduce((t, h) => t + h.value * R.homeTaxValue - h.debt, 0);
      const t = chWealthTax(Math.max(0, w.financial + homes) / s, o.mult, 1, !!w.married) * s;
      return { wealth: t, solidarity: 0, full: t };
    },
  };
}
