import type { IncomeTaxContext, TaxSystem } from '../../types';
import { progressive } from '../brackets';
import { US_2026 as R } from './rates-2026';

/** Taxable part of Social Security benefits `b` at provisional income `pi` (single, dollars). */
export function usTaxableBenefits(pi: number, b: number): number {
  const t = R.ssBenefit;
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
  return {
    id: 'us',
    name: 'United States (2026 federal rules)',
    baseYear: R.baseYear,
    wrapper: 'Roth IRA',
    freeAccountMode: 'realisation',

    incomeTax(c: IncomeTaxContext) {
      const s = fx * c.f;
      const own = c.pensionOwn ?? 0, wages = c.salary + own;
      const fica = wages > 0 ? R.ssRate * Math.min(wages, R.ssWageBase * s) + R.medicare * wages + R.addMedicare * Math.max(0, wages - R.addMedicareThreshold * fx) : 0;
      const interest = Math.max(0, c.nki), rental = c.rentalIncome ?? 0, gains = c.capGain ?? 0;
      const otherOrd = c.salary + c.pensionPay + interest + rental;
      const ssTaxable = usTaxableBenefits((otherOrd + gains + 0.5 * c.statePension) / fx, c.statePension / fx) * fx;
      const ordinary = Math.max(0, otherOrd + ssTaxable);
      const std = R.stdDeduction * s;
      const ordTaxable = Math.max(0, ordinary - std), allTaxable = Math.max(0, ordinary + gains - std);
      // long-term gains are stacked on top of ordinary income
      const federal = progressive(ordTaxable, R.ordinary, s) + progressive(allTaxable, R.ltcg, s) - progressive(ordTaxable, R.ltcg, s);
      const niit = R.niit * Math.min(gains + interest + Math.max(0, rental), Math.max(0, ordinary + gains - R.niitThreshold * fx));
      const state = o.stateTax * allTaxable;
      return { total: fica + federal + niit + state, am: fica, kommune: state, state: federal + niit, pi: ordinary + gains };
    },
    // realised gains in a brokerage account: 15% federal (most investors) plus the state rate
    shareIncomeTax: gain => Math.max(0, gain) * (0.15 + o.stateTax),
    wrapperTax: () => 0,
    wrapperCap: year => ({ cap: R.rothCap * fx * Math.pow(1 + o.thresholdIndex, Math.max(0, year - R.baseYear)), basis: 'yearly' }),
    pensionReturnTax: () => 0,
    pensionDepositFactor: () => 1,
    propertyTax: value => ({ evs: 0, grund: value * o.propertyTax }),
    // §121: up to $250,000 of gain on a main home is excluded (not indexed)
    taxableSaleGain: (use, gain) => (use === 'home' ? Math.max(0, gain - R.homeSaleExclusion * fx) : gain),
    closingCosts: price => price * R.closingCosts,
  };
}
