import type { TaxSystem, IncomeTaxContext } from '../../types';
import { DK_2026 as R } from './rates-2026';

export const DK: TaxSystem = {
  id: 'dk',
  name: 'Denmark (2026 rules)',
  baseYear: R.baseYear,

  wrapper: 'ASK',
  freeAccountMode: 'choice',

  incomeTax(c: IncomeTaxContext) {
    const f = c.f, k = c.kommune + c.kirke;
    const nki = c.nki + (c.capGain ?? 0); // a home sale gain is capital income
    // Letting surplus is personal income and pays AM-bidrag like salary; a deficit is deductible (skat.dk).
    const rental = c.rentalIncome ?? 0;
    const am = R.am * (c.salary + Math.max(0, rental));
    const pi = c.salary + rental - am + (c.pensionTaxed ?? 0) * (1 - R.am) + c.pensionPay + c.statePension; // personlig indkomst
    const workBase = c.salary + c.pensionContrib;
    const ligning = c.salary > 0
      ? Math.min(R.bfPct * workBase, R.bfMax * f) + Math.min(R.jobPct * Math.max(0, workBase - R.jobFloor * f), R.jobMax * f)
      : 0;
    const pf = R.personfradrag * f;
    const taxable = pi + nki - ligning; // skattepligtig indkomst
    const kommune = k * Math.max(0, taxable - pf);
    const bund = R.bund * Math.max(0, pi + Math.max(0, nki) - pf);
    const mBase = pi + Math.max(0, nki - R.kapGrund * f);
    const mRate = Math.max(0, R.mellem - Math.max(0, c.kommune + R.bund + R.mellem - R.skatteloft));
    const mellem = mRate * Math.max(0, mBase - R.mellemGr * f);
    const top = R.top * Math.max(0, mBase - R.topGr * f);
    const toptop = R.toptop * Math.max(0, mBase - R.toptopGr * f);
    const nedslag = nki < 0 ? R.negKapNedslag * Math.min(-nki, R.negKapLimit * (c.spouses ? 2 : 1)) : 0;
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
  propertyTax(value, landValue, grundPromille, f, use = 'home') {
    const a = value * R.assessFactor, g = R.evsGr * f;
    // No ejendomsværdiskat while a home is let out (regnskabsmetoden); summer houses pay it like homes.
    const evs = use === 'rental' ? 0 : R.evsLow * Math.min(a, g) + R.evsHigh * Math.max(0, a - g);
    const grund = landValue * R.assessFactor * grundPromille / 1000;
    return { evs, grund };
  },
  // Parcelhusreglen / sommerhusreglen: own home and own-use summer house sell tax-free
  // (plot under 1,400 m²). A rental's gain is capital income.
  taxableSaleGain: (use, gain) => (use === 'rental' ? gain : 0),
  closingCosts(price, loan) {
    return R.tinglysSkoede[0] + R.tinglysSkoede[1] * price + (loan > 0 ? R.tinglysPant[0] + R.tinglysPant[1] * loan : 0);
  },
};

/**
 * Danish tax on Danish pensions paid to someone living abroad without a tax treaty (Spain): ratepension,
 * livrente and folkepension are taxed under limited tax liability (KSL § 2, stk. 1, nr. 9 and 11) with the
 * personfradrag, bundskat, mellem-/topskat and, in place of kommuneskat, 25% (PSL § 8 c); no AM-bidrag, no
 * kirkeskat. Aldersopsparing and § 53 A payouts are outside it.
 */
export function dkNonResidentPensionTax(pension: number, f: number, year?: number): number {
  if (pension <= 0) return 0;
  return DK.incomeTax({ salary: 0, pensionContrib: 0, pensionPay: pension, statePension: 0, nki: 0, kommune: R.nonResidentKommune, kirke: 0, f, year }).total;
}

