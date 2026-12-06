import type { IncomeTaxContext, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { ES_2026 as R, type EsRegion } from './rates-2026';

/** Reducción por rendimientos del trabajo (art. 20 LIRPF) on net work income `rn`, in euros. */
export function esWorkReduction(rn: number): number {
  const r = R.red;
  if (rn <= 0) return 0;
  const x = rn <= r.lo ? r.max : rn <= r.mid ? r.max - r.slope1 * (rn - r.lo) : rn < r.hi ? r.base2 - r.slope2 * (rn - r.mid) : 0;
  return Math.min(rn, Math.max(0, x));
}

/** Mínimo personal by age on 31 December (art. 57 LIRPF), in euros. */
export function esMinimo(age?: number): number {
  const m = R.minimo;
  return m.base + (age !== undefined && age >= 65 ? m.over65 : 0) + (age !== undefined && age >= 75 ? m.over75 : 0);
}

/**
 * Spain (territorio común), resident and single. Amounts arrive in DKK; `fx` is DKK per euro.
 * Salary, pensions and the public pension are work income on the general scale; interest and gains
 * are on the savings scale. No tax-advantaged account; funds are taxed when sold.
 */
export function makeES(o: { fx: number; region: EsRegion }): TaxSystem {
  const scale = R.general[o.region] ?? R.general.other;
  return {
    id: 'es',
    name: 'Spain (2026 rules)',
    baseYear: R.baseYear,
    wrapper: null,
    freeAccountMode: 'realisation',

    incomeTax(c: IncomeTaxContext) {
      const s = o.fx * c.f;
      const own = c.pensionOwn ?? 0, emp = Math.max(0, c.pensionContrib - own);
      const gross = c.salary + own;
      const ss = gross > 0 ? R.ssEmployee * Math.min(gross, R.ssMaxBase * s) + R.ssSolidarity * Math.max(0, gross - R.ssMaxBase * s) : 0;
      // work income: salary with the employer's plan contribution (income in kind), pensions, public pension
      const work = gross + emp + c.pensionPay + c.statePension;
      const workNet = Math.max(0, work - ss - Math.min(R.otrosGastos * s, work));
      // interest received is savings income; mortgage interest paid is not deductible (homes bought since 2013)
      const rental = c.rentalIncome ?? 0, gain = c.capGain ?? 0, interest = Math.max(0, c.interest ?? c.nki);
      const other = Math.max(0, rental) + interest + gain;
      const red = other <= R.red.otherIncomeMax * s ? esWorkReduction(workNet / s) * s : 0;
      // pension plan contributions reduce the general base, within the caps
      const plan = Math.min(own + emp, (emp > 0 ? R.planCapEmployer : R.planCap) * s, 0.3 * workNet);
      const base = Math.max(0, workNet - red + rental - plan);
      // the mínimo personal (higher from 65 and 75) is taxed at the scale's rates and subtracted; what the general
      // base does not use is set against the savings base (art. 56.2 LIRPF)
      const minimo = esMinimo(c.age) * s;
      const general = Math.max(0, progressive(base, scale, s) - progressive(Math.min(minimo, base), scale, s));
      const left = Math.max(0, minimo - base);
      const savTax = (x: number) => progressive(x, R.savings, s) - progressive(Math.min(left, x), R.savings, s);
      const savings = savTax(interest + gain);
      // the wealth tax's income cap counts the bases and their tax, leaving out gains on assets held over a year
      // (a home sale's gain is taken as such)
      const capBase = Math.max(0, workNet - red + rental) + interest, capTax = general + savTax(interest);
      return { total: ss + general + savings, am: ss, kommune: 0, state: general + savings, pi: base, capBase, capTax, savings: { savings: interest + gain, allowance: left } };
    },
    // gains are taxed on top of the year's other savings income, on the same scale, after any unused mínimo
    shareIncomeTax: (gain, f, other) => {
      const s = o.fx * f, x = Math.max(0, other?.savings ?? 0), a = Math.max(0, other?.allowance ?? 0);
      const t = (y: number) => progressive(y, R.savings, s) - progressive(Math.min(a, y), R.savings, s);
      return t(x + Math.max(0, gain)) - t(x);
    },
    wrapperTax: () => 0,
    wrapperCap: () => ({ cap: 0, basis: 'value' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    // IBI on the cadastral value, about half the market value
    propertyTax: value => ({ evs: 0, grund: value * R.ibiOfMarket }),
    // a main home's gain is exempt when reinvested in a new main home (or sold after 65): assumed
    taxableSaleGain: (use, gain) => (use === 'home' ? 0 : gain),
    closingCosts: price => price * ((R.itp[o.region] ?? R.itp.other) + R.notaryEtc),
  };
}
