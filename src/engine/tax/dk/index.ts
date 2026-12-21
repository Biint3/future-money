import type { TaxSystem, IncomeTaxContext, IncomeTaxResult } from '../../types';
import { DK_2026 } from './rates-2026';
import { DK_NEWEST, dkRates } from './rates';

/** The rates that are the same every year so far. */
const R = DK_2026;

export const DK: TaxSystem = {
  id: 'dk',
  name: `Denmark (${DK_NEWEST} rules)`,
  baseYear: R.baseYear, // (what `f` counts from; dkRates turns it into the indexation since the newest file)

  wrapper: 'ASK',
  freeAccountMode: 'choice',

  incomeTax(c: IncomeTaxContext) {
    const { R, f } = dkRates(c.year, c.f), k = c.kommune + c.kirke;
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
    const mBase = pi + Math.max(0, nki - R.kapGrund * f * (c.spouses ? 2 : 1));
    const mRate = Math.max(0, R.mellem - Math.max(0, c.kommune + R.bund + R.mellem - R.skatteloft));
    const mellem = mRate * Math.max(0, mBase - R.mellemGr * f);
    const top = R.top * Math.max(0, mBase - R.topGr * f);
    const toptop = R.toptop * Math.max(0, mBase - R.toptopGr * f);
    const nedslag = nki < 0 ? R.negKapNedslag * Math.min(-nki, R.negKapLimit * (c.spouses ? 2 : 1)) : 0;
    const state = Math.max(0, bund + mellem + top + toptop - nedslag);
    const pfUnused = { kommune: Math.max(0, pf - Math.max(0, taxable)), state: Math.max(0, pf - Math.max(0, pi + Math.max(0, nki))) };
    return { total: am + kommune + state, am, kommune, state, pi, pfUnused };
  },

  // Spouses (married and living together at the end of the year): their net capital income is taken together (one
  // spouse's interest paid set against the other's income, the 110.000 kr and 100.000 kr limits shared): here placed
  // with the higher earner, who can use the deduction. A personfradrag one cannot use is used by the other, at its
  // tax value: against their kommune- and kirkeskat at their rate, against their state taxes at the bundskat rate
  // (PSL § 10, stk. 3–4). The shared aktieindkomst threshold: the investments are held half each.
  couple: {
    optional: false,
    tax(a0, b0) {
      const earns = (c: IncomeTaxContext) => c.salary + c.pensionContrib + c.pensionPay + c.statePension;
      const aHi = earns(a0) >= earns(b0), pool = (hi: IncomeTaxContext, lo: IncomeTaxContext) => [
        { ...hi, nki: hi.nki + lo.nki, capGain: (hi.capGain ?? 0) + (lo.capGain ?? 0), spouses: true }, { ...lo, nki: 0, capGain: 0 }];
      const [a, b] = aHi ? pool(a0, b0) : pool(b0, a0).reverse();
      const ra = DK.incomeTax(a), rb = DK.incomeTax(b);
      const give = (from: IncomeTaxResult, to: IncomeTaxResult, c: IncomeTaxContext) => {
        const k = Math.min(to.kommune, (from.pfUnused?.kommune ?? 0) * (c.kommune + c.kirke)), s = Math.min(to.state, (from.pfUnused?.state ?? 0) * R.bund);
        return { ...to, kommune: to.kommune - k, state: to.state - s, total: to.total - k - s };
      };
      const xa = give(rb, ra, a), xb = give(ra, rb, b);
      return { total: xa.total + xb.total, am: xa.am + xb.am, kommune: xa.kommune + xb.kommune, state: xa.state + xb.state, pi: xa.pi + xb.pi };
    },
  },

  shareIncomeTax(gain, f0, _other, year) {
    if (gain <= 0) return 0;
    const { R, f } = dkRates(year, f0);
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
  propertyTax(value, landValue, grundPromille, f0, use = 'home', year) {
    // (the 9.007.000 kr limit is the same in 2026 and 2027)
    const { R, f } = dkRates(year, f0);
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

