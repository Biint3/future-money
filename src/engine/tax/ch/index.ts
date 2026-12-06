import type { HomeIncome, IncomeTaxContext, TaxSystem } from '../../types';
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

/** Zürich wealth tax in francs on net wealth `net`, bounds scaled by `s`, times the Steuerfuss. */
export function chWealthTax(net: number, mult: number, s = 1): number {
  return net > 0 ? progressive(net, R.wealth, s) * mult : 0;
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

    imputesHomes: true,

    incomeTax(c: IncomeTaxContext) {
      const s = fx * c.f, year = c.year ?? R.baseYear;
      const own = c.pensionOwn ?? 0, gross = c.salary + own;
      const social = gross > 0 ? R.ahv * gross + R.alv * Math.min(gross, R.alvCap * s) + R.nbu * Math.min(gross, R.nbuCap * s) : 0;
      // homes in Switzerland you use yourself: their imputed rent is income until 2028
      const imputed = chImputedRent(c.homes, year), rental = c.rentalIncome ?? 0;
      // net interest paid: deductible up to investment income + 50.000 until 2028; from 2029 only the let homes' share
      const paid = Math.max(0, -c.nki);
      const deductible = year < R.eigenmietwertEnds ? Math.min(paid, imputed + Math.max(0, rental) + R.interestCapExtra * fx) : Math.min(paid, c.homes?.letInterest ?? 0);
      const capital = c.nki >= 0 ? c.nki : -deductible;
      const taxable = Math.max(0, c.salary - social + c.pensionPay + c.statePension + rental + imputed + capital);
      const federal = chFederal(taxable, s);
      const canton = progressive(taxable, R.zurich, s) * o.mult;
      return { total: social + federal + canton, am: social, kommune: canton, state: federal, pi: taxable };
    },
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
      const t = chWealthTax(Math.max(0, w.financial + homes) / s, o.mult) * s;
      return { wealth: t, solidarity: 0, full: t };
    },
  };
}
