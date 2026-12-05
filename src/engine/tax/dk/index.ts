import type { TaxSystem, IncomeTaxContext } from '../../types';
import { DK_2026 as R } from './rates-2026';

export const DK: TaxSystem = {
  id: 'dk',
  name: 'Denmark (2026 rules)',
  baseYear: R.baseYear,

  incomeTax(c: IncomeTaxContext) {
    const f = c.f, k = c.kommune + c.kirke;
    const am = R.am * c.salary;
    const pi = c.salary - am + c.pensionPay + c.statePension; // personlig indkomst
    const workBase = c.salary + c.pensionContrib;
    const ligning = c.salary > 0
      ? Math.min(R.bfPct * workBase, R.bfMax * f) + Math.min(R.jobPct * Math.max(0, workBase - R.jobFloor * f), R.jobMax * f)
      : 0;
    const pf = R.personfradrag * f;
    const taxable = pi + c.nki - ligning; // skattepligtig indkomst
    const kommune = k * Math.max(0, taxable - pf);
    const bund = R.bund * Math.max(0, pi + Math.max(0, c.nki) - pf);
    const mBase = pi + Math.max(0, c.nki - R.kapGrund * f);
    const mRate = Math.max(0, R.mellem - Math.max(0, c.kommune + R.bund + R.mellem - R.skatteloft));
    const mellem = mRate * Math.max(0, mBase - R.mellemGr * f);
    const top = R.top * Math.max(0, mBase - R.topGr * f);
    const toptop = R.toptop * Math.max(0, mBase - R.toptopGr * f);
    const nedslag = c.nki < 0 ? R.negKapNedslag * Math.min(-c.nki, R.negKapLimit) : 0;
    const state = Math.max(0, bund + mellem + top + toptop - nedslag);
    return { total: am + kommune + state, am, kommune, state, pi };
  },

  shareIncomeTax(gain, f) {
    if (gain <= 0) return 0;
    const g = R.aktieGr * f;
    return R.aktiePct1 * Math.min(gain, g) + R.aktiePct2 * Math.max(0, gain - g);
  },
  wrapperTax: gain => Math.max(0, gain) * R.askPct,
  wrapperCap(year, f27) {
    if (year <= 2026) return { cap: R.askCap[2026], basis: 'value' };
    if (year === 2027) return { cap: R.askCap[2027], basis: 'value' };
    if (year === 2028) return { cap: R.askCap[2028], basis: 'deposits' };
    return { cap: R.askCap.from2029_2027level * f27, basis: 'deposits' };
  },
  pensionReturnTax: gain => Math.max(0, gain) * R.pal,
  pensionDepositFactor: () => 1 - R.am, // AM-bidrag is withheld on employer-scheme contributions
  propertyTax(value, landValue, grundPromille, f) {
    const a = value * R.assessFactor, g = R.evsGr * f;
    const evs = R.evsLow * Math.min(a, g) + R.evsHigh * Math.max(0, a - g);
    const grund = landValue * R.assessFactor * grundPromille / 1000;
    return { evs, grund };
  },
  closingCosts(price, loan) {
    return R.tinglysSkoede[0] + R.tinglysSkoede[1] * price + (loan > 0 ? R.tinglysPant[0] + R.tinglysPant[1] * loan : 0);
  },
};
