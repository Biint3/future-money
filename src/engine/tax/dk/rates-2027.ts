/**
 * Danish personal tax constants, income year 2027: the law as it stands (PSL § 20 regulation, 2,9%), from the tax
 * ministry's tables (sources in docs/RATES.md). Only what changes from 2026 is here.
 *
 * Pending, so not used: the tax reform agreed on 12 November 2026 would lift the mellemskat limit to 673.900 kr and the
 * 27% share income limit to 95.000 kr in 2027, and change the top taxes from 2028. The ASK caps of that agreement
 * are used (rates-2026.ts, askCap), and the app says they are not law yet.
 */
import { DK_2026, type DkRates } from './rates-2026';

export const DK_2027: DkRates = {
  ...DK_2026,
  baseYear: 2027,
  personfradrag: 55700,
  mellemGr: 659900,
  topGr: 800500,
  toptopGr: 2668200,
  kapGrund: 56600,
  bfMax: 65200,
  jobFloor: 242100, jobMax: 3200,
  aktieGr: 89600,           // more than indexing: L 28 (2024-25) raises the limit in steps
  rateCap: 70700,
  alderCap: 10200,
  alderCapLate: 66000,
  childBenefit: { y0: 21912, y3: 17328, y7: 13632, y15: 13632, limit: 989100, cut: 0.02 },
};
