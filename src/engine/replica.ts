/**
 * Replica of the original spreadsheet's "Future calculation" sheet (the owner's original workbook), yearly, in EUR.
 * Kept to prove the engine's arithmetic: with the owner's real inputs it reproduced the sheet's
 * totals to within 0.001% at every checked age (verified 2026-12-05). The real inputs are not
 * committed; tests use example inputs.
 *
 * Sheet logic, column n = 0..years:
 *   net income   = salary·(1+g)^n·(1−incomeTax)
 *   expenses     = (monthly·12 + yearly)·(1+inflation)^n
 *   fund deposit = deposit·12·(1+depositGrowth)^n;  fund EoY = (BoY + deposit)·(1+r);  tax = profit·17%
 *   pension dep. = pensionMonthly·12·(1−pensionTax)·(1+pensionGrowth)^n;  EoY = (BoY + dep)·(1+penR)
 *   bank         += net − expenses − fund deposit − pension deposit − fund tax   (from n = 1)
 */
export interface SheetParams {
  bank0: number; fund0: number; pension0: number; years: number; startAge: number; startYear: number;
  salary: number; salaryGrowth: number; incomeTax: number; inflation: number; monthly: number; yearly: number;
  deposit: number; depositGrowth: number; fundReturn: number; fundTax: number;
  pensionMonthly: number; pensionTax: number; pensionReturn: number; pensionGrowth: number;
}

export interface SheetRow { age: number; year: number; bank: number; fund: number; pension: number; total: number }

export function sheetReplica(p: SheetParams): SheetRow[] {
  const rows: SheetRow[] = [];
  let bank = p.bank0, fund = p.fund0, pen = p.pension0;
  for (let n = 0; n <= p.years; n++) {
    const net = p.salary * Math.pow(1 + p.salaryGrowth, n) * (1 - p.incomeTax);
    const exp = (p.monthly * 12 + p.yearly) * Math.pow(1 + p.inflation, n);
    const dep = p.deposit * 12 * Math.pow(1 + p.depositGrowth, n);
    const fundEnd = (fund + dep) * (1 + p.fundReturn);
    const fundTax = (fundEnd - fund - dep) * p.fundTax;
    const penDep = p.pensionMonthly * 12 * (1 - p.pensionTax) * Math.pow(1 + p.pensionGrowth, n);
    const penEnd = (pen + penDep) * (1 + p.pensionReturn);
    if (n > 0) bank += net - exp - dep - penDep - fundTax;
    fund = fundEnd; pen = penEnd;
    rows.push({ age: p.startAge + n, year: p.startYear + n, bank, fund, pension: pen, total: bank + fund + pen });
  }
  return rows;
}
