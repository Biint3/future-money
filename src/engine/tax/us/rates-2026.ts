/**
 * US federal tax constants, tax year 2026 (Rev. Proc. 2025-32, OBBBA), single filer, in dollars.
 * State income tax and property tax are the user's rates. Sources in docs/RATES.md.
 */
export const US_2026 = {
  baseYear: 2026,
  ordinary: [[12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]],
  stdDeduction: 16100,
  /** Long-term capital gains and qualified dividends, by taxable income including the gains. */
  ltcg: [[49450, 0], [545500, 0.15], [Infinity, 0.20]],
  niit: 0.038, niitThreshold: 200000,          // fixed in law, not indexed
  ssRate: 0.062, ssWageBase: 184500,           // Social Security (OASDI), employee
  medicare: 0.0145, addMedicare: 0.009, addMedicareThreshold: 200000, // threshold not indexed
  /** Taxable share of Social Security benefits by provisional income (not indexed). [formula UNVERIFIED] */
  ssBenefit: { t1: 25000, t2: 34000, cap: 4500 },
  rothCap: 7500,                               // IRA / Roth IRA contribution limit
  homeSaleExclusion: 250000,                   // §121, single; not indexed
  closingCosts: 0.03,                          // buyer, incl. lender fees: rule of thumb
  /** Married filing jointly, 2026 (Rev. Proc. 2025-32); the long-term gains bounds [UNVERIFIED, secondary]. */
  married: {
    ordinary: [[24800, 0.10], [100800, 0.12], [211400, 0.22], [403550, 0.24], [512450, 0.32], [768700, 0.35], [Infinity, 0.37]],
    stdDeduction: 32200,
    ltcg: [[98900, 0], [613700, 0.15], [Infinity, 0.20]],
    niitThreshold: 250000, addMedicareThreshold: 250000, // combined; not indexed
    ssBenefit: { t1: 32000, t2: 44000, cap: 6000 },      // not indexed
  },
} as const;
