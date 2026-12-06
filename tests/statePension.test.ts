import { describe, expect, it } from 'vitest';
import { esPensionDetail, esPensionMonthly, esPercentage, folkepensionShare } from '../src/engine/statePension';

describe('folkepension share (9/10 rule)', () => {
  it('is full with 9/10 of the months from 15 to pension age', () => {
    // 15 to 70: 660 months; 9/10 = 594
    expect(folkepensionShare(594, 660, '2060-01-01')).toBe(1);
    expect(folkepensionShare(660, 660, '2060-01-01')).toBe(1);
  });
  it('is in proportion, in whole percent, below that', () => {
    // 30 years in Denmark of 55: 360 / 594 = 0,6060… → 61%
    expect(folkepensionShare(360, 660, '2060-01-01')).toBe(0.61);
    // 14 years: 168 / 594 = 0,2828… → 28%
    expect(folkepensionShare(168, 660, '2060-01-01')).toBe(0.28);
  });
  it('is nothing under a year, and the amount entered before July 2025', () => {
    expect(folkepensionShare(11, 660, '2060-01-01')).toBe(0);
    expect(folkepensionShare(100, 660, '2025-06-30')).toBe(1);
  });
});

describe("Spain's percentage by months", () => {
  it('50% at 15 years, 100% at 37', () => {
    expect(esPercentage(179)).toBe(0);
    expect(esPercentage(180)).toBe(0.5);
    // 20 years: 0,5 + 60 × 0,0019 = 0,614
    expect(esPercentage(240)).toBeCloseTo(0.614, 10);
    // 35 years: 0,5 + 240 × 0,0019 = 0,956
    expect(esPercentage(420)).toBeCloseTo(0.956, 10);
    // 36 years (432): 0,5 + 248 × 0,0019 + 4 × 0,0018 = 0,9784
    expect(esPercentage(432)).toBeCloseTo(0.9784, 10);
    expect(esPercentage(444)).toBeCloseTo(1, 10);
    expect(esPercentage(600)).toBe(1);
  });
});

describe("Spain's contributory pension", () => {
  const flat = { price: () => 1, minBase: () => 1000, maxPension: 1e9 };
  // claim in month 1000, in 2040 (k = 12: window 348, best 324 over 378)
  const claim = 1000;
  const spanish = (from: number, to: number, base: number) => new Map(Array.from({ length: to - from }, (_, i) => [from + i, base] as [number, number]));

  it('a whole Spanish career: the best 324 bases over 378, at 100%', () => {
    const bases = spanish(claim - 444, claim, 2000);
    const v = esPensionMonthly({ claim, bases, esMonths: 444, abroad: () => false, abroadMonths: 0, ...flat }, 2040);
    // 324 × 2000 / 378 = 1714,2857… (the old 300/350 rule gives the same: 300 × 2000 / 350)
    expect(v).toBeCloseTo(324 * 2000 / 378, 6);
  });

  it('EU months count for the percentage, and Spain pays its share', () => {
    // 10 Spanish years at 3000 just before the claim, 27 Danish years before them
    const bases = spanish(claim - 120, claim, 3000);
    const abroad = (m: number) => m < claim - 120;
    const v = esPensionMonthly({ claim, bases, esMonths: 120, abroad, abroadMonths: 324, ...flat }, 2040);
    // Danish months in the window take the nearest Spanish base (3000): BR = 3000 × 324 / 378; 444 months → 100%;
    // pro rata 120 / 444. Spanish months alone (120) give no pension of their own.
    expect(v).toBeCloseTo(3000 * 324 / 378 * 120 / 444, 6);
  });

  it('gaps: 48 months at the minimum base, then half', () => {
    // 30 Spanish years at 2000 ending 100 months before the claim (retired early), 2030 (k = 5: window 320, best 310)
    const bases = spanish(claim - 100 - 360, claim - 100, 2000);
    const v = esPensionMonthly({ claim, bases, esMonths: 360, abroad: () => false, abroadMonths: 0, ...flat }, 2030);
    // window 320: 220 Spanish at 2000, 48 at 1000, 52 at 500. Best 310: 220 × 2000 + 48 × 1000 + 42 × 500 = 509.000
    const newBR = 509_000 / (310 * 14 / 12);
    // old rule, last 300: 200 × 2000? No: the last 300 months are 52 at 500, 48 at 1000, 200 at 2000 = 474.000 / 350
    const oldBR = (52 * 500 + 48 * 1000 + 200 * 2000) / 350;
    expect(newBR).toBeGreaterThan(oldBR);
    // 360 months: 0,5 + 180 × 0,0019 = 0,842
    expect(v).toBeCloseTo(newBR * 0.842, 6);
  });

  it('old bases are uprated by prices, the last 24 months are not', () => {
    const bases = spanish(claim - 444, claim, 2000);
    // prices double at month claim − 25 and after: older bases count twice
    const price = (m: number) => (m >= claim - 25 ? 2 : 1);
    const v = esPensionMonthly({ claim, bases, esMonths: 444, abroad: () => false, abroadMonths: 0, price, minBase: () => 1000, maxPension: 1e9 }, 2040);
    // window 348: 323 months before claim − 25 at 4000, 25 at 2000; best 324: 323 × 4000 + 2000
    expect(v).toBeCloseTo((323 * 4000 + 2000) / 378, 6);
  });

  it('the maximum pension caps the theoretical amount before the pro rata', () => {
    const bases = spanish(claim - 120, claim, 10_000);
    const v = esPensionMonthly({ claim, bases, esMonths: 120, abroad: (m: number) => m < claim - 120, abroadMonths: 324, price: () => 1, minBase: () => 1000, maxPension: 3000 }, 2040);
    expect(v).toBeCloseTo(3000 * 120 / 444, 6);
  });

  it("Spain's own pension when it is higher than the pro rata one", () => {
    // 27 Spanish years at 2000 before the claim, 10 Danish before them: 444 months, 100%; theoretical 2000 × 324 / 378,
    // pro rata × 324/444 = 1250,97; on Spanish months alone 0,5 + 144 × 0,0019 = 77,36% of the same BR = 1326,17
    const bases = spanish(claim - 324, claim, 2000);
    const o = { claim, bases, esMonths: 324, abroad: (m: number) => m < claim - 324, abroadMonths: 120, ...flat };
    const d = esPensionDetail(o, 2040), br = 2000 * 324 / 378;
    expect(d.own).toBe(true);
    expect(d.monthly).toBeCloseTo(br * 0.7736, 6);
    expect(d.monthly).toBeGreaterThan(br * 324 / 444);
  });

  it('nothing under a year in Spain, or under 15 years in all', () => {
    expect(esPensionMonthly({ claim, bases: spanish(claim - 11, claim, 2000), esMonths: 11, abroad: () => true, abroadMonths: 400, ...flat }, 2040)).toBe(0);
    expect(esPensionMonthly({ claim, bases: spanish(claim - 100, claim, 2000), esMonths: 100, abroad: () => false, abroadMonths: 70, ...flat }, 2040)).toBe(0);
  });
});
