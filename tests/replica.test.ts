import { describe, it, expect } from 'vitest';
import { sheetReplica, type SheetParams } from '../src/engine/replica';

// Example inputs in the shape of the original sheet (not the owner's real figures).
const P: SheetParams = {
  bank0: 20000, fund0: 10000, pension0: 5000, years: 43, startAge: 27, startYear: 2024,
  salary: 60000, salaryGrowth: 0.03, incomeTax: 0.37, inflation: 0.03, monthly: 1500, yearly: 5000,
  deposit: 500, depositGrowth: 0.02, fundReturn: 0.07, fundTax: 0.17,
  pensionMonthly: 500, pensionTax: 0.37, pensionReturn: 0.05, pensionGrowth: 0.03,
};

describe('spreadsheet replica', () => {
  const rows = sheetReplica(P);
  it('year 0 matches the sheet formulas by hand', () => {
    const fund = (10000 + 6000) * 1.07;           // 17,120
    const pen = (5000 + 500 * 12 * 0.63) * 1.05;  // 9,219
    expect(rows[0].fund).toBeCloseTo(fund, 6);
    expect(rows[0].pension).toBeCloseTo(pen, 6);
    expect(rows[0].bank).toBe(20000);             // the sheet hard-codes the first bank cell
  });
  it('year 1 bank addition matches by hand', () => {
    const net = 60000 * 1.03 * 0.63;
    const exp = (1500 * 12 + 5000) * 1.03;
    const dep = 6000 * 1.02;
    const fund0 = (10000 + 6000) * 1.07, fund1 = (fund0 + dep) * 1.07;
    const tax = (fund1 - fund0 - dep) * 0.17;
    const penDep = 6000 * 0.63 * 1.03;
    expect(rows[1].bank - rows[0].bank).toBeCloseTo(net - exp - dep - penDep - tax, 6);
  });
  it('runs the full 44 columns', () => {
    expect(rows).toHaveLength(44);
    expect(rows.at(-1)!.age).toBe(70);
  });
});
