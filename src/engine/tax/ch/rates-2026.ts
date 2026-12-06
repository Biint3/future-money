/**
 * Swiss tax constants, tax year 2026: federal direct tax plus canton Zürich, in francs.
 * Sources in docs/RATES.md. Both income tariffs are the 2026 ones, indexed for inflation (federal +0,06%,
 * Zürich +1,3%); bounds marked [UNVERIFIED] come from secondary tables, not the official text.
 */
export const CH_2026 = {
  baseYear: 2026,
  /**
   * Direkte Bundessteuer 2026, Grundtarif (single), as cumulative bounds [UNVERIFIED bounds from secondary tables;
   * ESTV form 58c gives 1.497,02 at 82.000, which they match]. From 793.900 the tax is 11,5% of all income.
   */
  federal: [[15200, 0], [33200, 0.0077], [43500, 0.0088], [58000, 0.0264], [76200, 0.0297], [82100, 0.0594], [108900, 0.066], [141500, 0.088], [185100, 0.11], [793900, 0.132], [Infinity, 0.132]],
  federalTopAvg: 0.115, federalTopFrom: 793900,
  /**
   * Zürich einfache Staatssteuer 2026 (StG ZH § 35, indexed +1,3%), Grundtarif, as cumulative bounds. The split of
   * the 8% and 10% bands (51.300 together) is derived [UNVERIFIED by up to 100 CHF].
   */
  zurich: [[7000, 0], [12000, 0.02], [16800, 0.03], [24800, 0.04], [34500, 0.05], [45700, 0.06], [58800, 0.07], [76400, 0.08], [110400, 0.09], [144100, 0.10], [197400, 0.11], [266700, 0.12], [Infinity, 0.13]],
  /** Zürich §37: lump sums at the rate for one tenth of the amount; federal: one fifth of the tariff. Not used yet. */
  ahv: 0.053,                       // AHV/IV/EO employee share, uncapped
  alv: 0.011, alvCap: 148200,       // unemployment insurance, employee share
  nbu: 0.012, nbuCap: 148200,       // non-occupational accident insurance: typical rate
  /**
   * Private interest is deductible up to taxable investment income (the imputed rent and rents included) + 50.000
   * (DBG art. 33.1.a, StG ZH § 31.1.a), until 2028. From 2029 only in the share of Swiss let property in all
   * assets: taken as the interest on let homes.
   */
  interestCapExtra: 50000,
  eigenmietwertEnds: 2029,          // imputed rental value abolished from 1 January 2029 (Federal Council, 1.4.2026)
  /**
   * Eigenmietwert (imputed rent) of homes you use yourself, main and second homes: Zürich sets 60–70% of the market
   * rent; about 1,5–2,5% of the market value [UNVERIFIED ratio], 1,95% assumed (65% of a 3% rent). Less the flat
   * maintenance deduction of 20% (Zürich; federal 10% for buildings up to 10 years old [simplified to 20%]).
   */
  eigenmietwert: 0.03 * 0.65, maintenanceFlat: 0.2,
  /**
   * Grundstückgewinnsteuer (StG ZH § 225), on the gain, bounds cumulative; a final tax (no Steuerfuss), levied by the
   * municipality where the property is, wherever the seller lives. Within a year +50%, within two +25%.
   */
  propertyGains: [[4000, 0.10], [10000, 0.15], [18000, 0.20], [30000, 0.25], [50000, 0.30], [100000, 0.35], [Infinity, 0.40]],
  gainsSurcharge: [[1, 0.5], [2, 0.25]] as readonly (readonly [number, number])[],
  /** Holding-period reduction of the tax: 5% after 5 full years, +3 points a year, 50% from 20 years. */
  gainsReduction: { from: 5, first: 0.05, perYear: 0.03, max: 0.5 },
  /**
   * Vermögenssteuer (StG ZH § 47, 2026 Grundtarif, indexed +1,3%), cumulative bounds of the simple tax, × the
   * Steuerfuss. On net wealth: pensions (2nd pillar, 3a) exempt, Swiss homes at their tax value, debts deducted.
   * Homes abroad are exempt (and their loans left out). No federal wealth tax.
   */
  wealth: [[81000, 0], [322000, 0.0005], [726000, 0.001], [1371000, 0.0015], [2339000, 0.002], [3304000, 0.0025], [Infinity, 0.003]],
  /** Tax value of a home: 70–100% of market value under the 2026 Weisung; 80% assumed [UNVERIFIED ratio]. */
  homeTaxValue: 0.8,
  /** No transfer tax since 2005; notary 1‰ + land registry 1‰ of the price; mortgage note 1‰ + 1‰ of the loan. */
  closingPrice: 0.002, closingLoan: 0.002,
} as const;
