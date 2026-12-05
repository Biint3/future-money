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
      const rental = c.rentalIncome ?? 0, gain = c.capGain ?? 0, interest = Math.max(0, c.nki);
      const other = Math.max(0, rental) + interest + gain;
      const red = other <= R.red.otherIncomeMax * s ? esWorkReduction(workNet / s) * s : 0;
      // pension plan contributions reduce the general base, within the caps
      const plan = Math.min(own + emp, (emp > 0 ? R.planCapEmployer : R.planCap) * s, 0.3 * workNet);
      const base = Math.max(0, workNet - red + rental - plan);
      const general = Math.max(0, progressive(base, scale, s) - progressive(R.minimoPersonal * s, scale, s));
      // mortgage interest is not deductible (homes bought since 2013): only positive capital income counts
      const savings = progressive(interest + gain, R.savings, s);
      return { total: ss + general + savings, am: ss, kommune: 0, state: general + savings, pi: base };
    },
    shareIncomeTax: (gain, f) => progressive(Math.max(0, gain), R.savings, o.fx * f),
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
