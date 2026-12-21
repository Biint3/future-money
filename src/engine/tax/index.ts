import type { Inputs, TaxSystem, TaxSystemId } from '../types';
import { DK } from './dk';
import { DK_NEWEST } from './dk/rates';
import { makeFlat } from './flat';
import { makeES } from './es';
import { makeUS } from './us';
import { makeCH } from './ch';

/** The first income year with built-in amounts, and the year every country's indexation counts from. */
export const RULES_YEAR = 2026;
/** The newest income year with built-in amounts for a country; later years are indexed by the plan's rate. */
export const rulesYearOf = (id: TaxSystemId): number => (id === 'dk' ? DK_NEWEST : RULES_YEAR);

export const TAX_SYSTEM_NAMES: Record<TaxSystemId, string> = {
  dk: DK.name,
  es: 'Spain (2026 rules)',
  us: 'United States (2026 federal rules)',
  ch: 'Switzerland, Zürich (2026 rules)',
  flat: 'Other country (flat rates)',
};

/** The rules of a country (by default the one you live in today), with the inputs they depend on. */
export function getTaxSystem(inp: Inputs, id: TaxSystemId = inp.taxSystem): TaxSystem {
  switch (id) {
    case 'flat': return makeFlat(inp.flatIncome, inp.flatGains, inp.flatProperty ?? 0.005, inp.flatBuyCost ?? 0);
    case 'es': return makeES({ fx: inp.eurDkk, region: inp.esRegion ?? 'madrid', pensionInWealth: inp.esPensionWealth !== false, index: inp.esIndex ?? 0 });
    case 'us': return makeUS({ fx: inp.usdDkk ?? 6.4, stateTax: inp.usStateTax ?? 0.05, propertyTax: inp.usPropertyTax ?? 0.01, thresholdIndex: inp.thresholdIndex });
    case 'ch': return makeCH({ fx: inp.chfDkk ?? 8, mult: inp.chMultiplier ?? 2.14 });
    case 'dk':
    default: return DK;
  }
}
