/**
 * Swiss tax constants, tax year 2026: federal direct tax plus canton Zürich, in francs.
 * Sources in docs/RATES.md. The Zürich tariffs are [UNVERIFIED]: reconstructed from the 2023–25
 * tariff, about 0.1 point off an official cross-check; replace them from ZStB 34.1.
 */
export const CH_2026 = {
  baseYear: 2026,
  /** Direkte Bundessteuer, Grundtarif (single). Above 793,400 the tax is 11.5% of all income. */
  federal: [[15200, 0], [33200, 0.0077], [43500, 0.0088], [58000, 0.0264], [76100, 0.0297], [82000, 0.0594], [108800, 0.066], [141500, 0.088], [184900, 0.11], [793400, 0.132], [Infinity, 0.132]],
  federalTopAvg: 0.115, federalTopFrom: 793400,
  /** Zürich einfache Staatssteuer, Grundtarif, as cumulative bounds. [UNVERIFIED] */
  zurich: [[6900, 0], [11800, 0.02], [16600, 0.03], [24500, 0.04], [34100, 0.05], [45100, 0.06], [58000, 0.07], [75400, 0.08], [109000, 0.09], [142200, 0.10], [194900, 0.11], [263300, 0.12], [Infinity, 0.13]],
  /** Zürich §37: lump sums at the rate for one tenth of the amount; federal: one fifth of the tariff. Not used yet. */
  ahv: 0.053,                       // AHV/IV/EO employee share, uncapped
  alv: 0.011, alvCap: 148200,       // unemployment insurance, employee share
  nbu: 0.012, nbuCap: 148200,       // non-occupational accident insurance: typical rate
  /** Mortgage interest is deductible up to investment income + 50,000 [UNVERIFIED cap], until 2028. */
  interestCapExtra: 50000,
  eigenmietwertEnds: 2029,          // imputed rental value abolished from 1 January 2029
  /** Imputed rent ≈ 65% of a market rent of ~3% of value, less the 20% flat maintenance deduction. */
  imputedNetOfValue: 0.03 * 0.65 * 0.8,
  /** Grundstückgewinnsteuer (Zürich §225), on the gain, bounds cumulative. [UNVERIFIED widths] */
  propertyGains: [[4000, 0.10], [10000, 0.15], [18000, 0.20], [30000, 0.25], [50000, 0.30], [100000, 0.35], [Infinity, 0.40]],
  /** Holding-period reduction: 5% after 5 full years, +3 points a year, 50% from 20 years. */
  gainsReduction: { from: 5, first: 0.05, perYear: 0.03, max: 0.5 },
  closingPrice: 0.002, closingLoan: 0.001, // notary + land registry; mortgage note
} as const;
