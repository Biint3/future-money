import type { IncomeTaxContext, IncomeTaxResult, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { US_2026 as R } from './rates-2026';

/** Taxable part of Social Security benefits `b` at provisional income `pi` (dollars; single, or married filing jointly). */
export function usTaxableBenefits(pi: number, b: number, married = false): number {
  const t = married ? R.married.ssBenefit : R.ssBenefit;
  if (b <= 0 || pi <= t.t1) return 0;
  if (pi <= t.t2) return Math.min(0.5 * b, 0.5 * (pi - t.t1));
  return Math.min(0.85 * b, 0.85 * (pi - t.t2) + Math.min(0.5 * b, t.cap));
}

/**
 * United States, single filer, federal rules plus a flat state income tax. Amounts arrive in DKK;
 * `fx` is DKK per dollar. Own pension contributions are a traditional 401(k): free of income tax,
 * not of payroll taxes (FICA). The tax-advantaged account is a Roth IRA (after-tax, growth tax-free).
 */
export function makeUS(o: { fx: number; stateTax: number; propertyTax: number; thresholdIndex: number }): TaxSystem {
  const fx = o.fx;
  /** One person's return (single), or a married couple's joint return. */
  const calc = (cs: IncomeTaxContext[]): IncomeTaxResult => {
    const s = fx * cs[0].f, married = cs.length > 1, T = married ? { ...R, ...R.married } : R;
    let fica = 0, wagesAll = 0, interest = 0, rental = 0, gains = 0, otherOrd = 0, state = 0;
    for (const c of cs) {
      const wages = c.salary + (c.pensionOwn ?? 0);
      fica += wages > 0 ? R.ssRate * Math.min(wages, R.ssWageBase * s) + R.medicare * wages : 0;
      wagesAll += Math.max(0, wages);
      const i = Math.max(0, c.nki), r = c.rentalIncome ?? 0;
      interest += i; rental += r; gains += c.capGain ?? 0; otherOrd += c.salary + c.pensionPay + i + r; state += c.statePension;
    }
    // the additional Medicare tax on wages above the threshold: per person single, on the couple's wages joint
    fica += R.addMedicare * Math.max(0, wagesAll - T.addMedicareThreshold * fx);
    const ssTaxable = usTaxableBenefits((otherOrd + gains + 0.5 * state) / fx, state / fx, married) * fx;
    const ordinary = Math.max(0, otherOrd + ssTaxable);
    const std = T.stdDeduction * s;
    const ordTaxable = Math.max(0, ordinary - std), allTaxable = Math.max(0, ordinary + gains - std);
    // long-term gains are stacked on top of ordinary income
    const federal = progressive(ordTaxable, T.ordinary, s) + progressive(allTaxable, T.ltcg, s) - progressive(ordTaxable, T.ltcg, s);
    const niit = R.niit * Math.min(gains + interest + Math.max(0, rental), Math.max(0, ordinary + gains - T.niitThreshold * fx));
    const st = o.stateTax * allTaxable;
    return { total: fica + federal + niit + st, am: fica, kommune: st, state: federal + niit, pi: ordinary + gains };
  };
  return {
    id: 'us',
    name: 'United States (2026 federal rules)',
    baseYear: R.baseYear,
    wrapper: 'Roth IRA',
    freeAccountMode: 'realisation',

    incomeTax: c => calc([c]),
    // a married couple files jointly: their incomes together on the joint brackets and thresholds
    couple: { optional: false, tax: (a, b) => calc([a, b]) },
    // realised gains in a brokerage account: 15% federal (most investors) plus the state rate
    shareIncomeTax: gain => Math.max(0, gain) * (0.15 + o.stateTax),
    wrapperTax: () => 0,
    wrapperCap: year => ({ cap: R.rothCap * fx * Math.pow(1 + o.thresholdIndex, Math.max(0, year - R.baseYear)), basis: 'yearly' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    propertyTax: value => ({ evs: 0, grund: value * o.propertyTax }),
    // §121: up to $250,000 of gain on a main home is excluded per owner, $500,000 for a couple (not indexed)
    taxableSaleGain: (use, gain, _years, sale) => (use === 'home' ? Math.max(0, gain - R.homeSaleExclusion * fx * (sale?.owners ?? 1)) : gain),
    closingCosts: price => price * R.closingCosts,
  };
}
