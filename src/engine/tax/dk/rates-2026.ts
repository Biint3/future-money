/**
 * Danish personal tax constants, income year 2026.
 * Every value has a source in docs/RATES.md. When a new year's amounts are published,
 * copy this file to rates-YYYY.ts and point tax/dk/index.ts at it.
 */
export const DK_2026 = {
  baseYear: 2026,
  am: 0.08,                 // arbejdsmarkedsbidrag (labour market contribution)
  bund: 0.1201,             // bundskat
  mellem: 0.075,            // mellemskat (was topskat until 2025)
  top: 0.075,               // new topskat from 2026
  toptop: 0.05,             // top-topskat
  personfradrag: 54100,
  /** Limited tax liability: a tax in place of kommuneskat at the national average rate rounded down (PSL § 8 c), no kirkeskat. */
  nonResidentKommune: 0.25,
  mellemGr: 641200,         // after AM-bidrag
  topGr: 777900,
  toptopGr: 2592700,
  kapGrund: 55000,          // positive net capital income above this counts in the mellemskat base
  skatteloft: 0.4457,       // ceiling for kommune + bund + mellem (excl. church)
  bfPct: 0.1275, bfMax: 63300,                 // beskæftigelsesfradrag
  jobPct: 0.045, jobFloor: 235200, jobMax: 3100, // jobfradrag
  negKapNedslag: 0.08, negKapLimit: 50000,     // extra relief on first 50,000 kr of negative capital income
  aktiePct1: 0.27, aktiePct2: 0.42, aktieGr: 79400, // aktieindkomst
  askPct: 0.17,             // aktiesparekonto
  pal: 0.153,               // pensionsafkastskat
  rateCap: 68700,           // ratepension: deductible contributions a year; above it goes to livrente
  alderCap: 9900,           // aldersopsparing: yearly contributions
  alderCapLate: 64200,      // aldersopsparing when at most 7 years remain to folkepension age
  // børne- og ungeydelse (child benefit), kr a year per child by age: 5.370 / 4.248 / 3.342 kr a quarter,
  // 1.114 kr a month from 15 to 17. Tax-free; cut by 2% of income above 961.100 kr.
  // fraflytningsbeskatning: moving abroad with shares worth at least this, unrealised gains are taxed as sold (ABL § 38)
  exitShareLimit: 100000,
  childBenefit: { y0: 21480, y3: 16992, y7: 13368, y15: 13368, limit: 961100, cut: 0.02 },
  evsLow: 0.0051, evsHigh: 0.014, evsGr: 10018000, // ejendomsværdiskat (on assessed value)
  assessFactor: 0.8,        // tax base = 80% of the public valuation
  tinglysSkoede: [1850, 0.006] as const,
  tinglysPant: [1825, 0.0125] as const, // 1.25% from 1 January 2026 (was 1.45%)
  /** ASK deposit cap. Until 2027 measured on account value at 31 Dec; from 2028 on net deposits.
   *  2027+ values come from the Nov 2026 political agreement and still need legislation. */
  askCap: { 2026: 174200, 2027: 257300, 2028: 334300, from2029_2027level: 514600 },
};
export type DkRates = typeof DK_2026;
