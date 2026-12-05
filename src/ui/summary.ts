// Headline, KPI row and alerts above the charts.
import { TAX_SYSTEM_NAMES, type Milestones, type RunResult } from '../engine';
import { esc, type View } from './format';
import { crossChecks } from './schema';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

export function renderSummary(res: RunResult, ms: Milestones, v: View): void {
  const Y = res.years, I = res.inputs;
  const ret = Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  byId('headline').textContent = `${v.money(v.basis(ret, ret.netWorth))} by ${ret.age}${ms.fiAge && ms.fiAge < I.retireAge ? `, work optional from ${ms.fiAge}` : ''}`;
  byId('subline').textContent = `Net worth at retirement (${v.basisLabel}), ${TAX_SYSTEM_NAMES[I.taxSystem]}. Median market path; uncertainty bands come in the next version.`;
  const kp: [string, string][] = [
    [v.money(ms.atRetire), `Net worth at ${I.retireAge}`],
    [ms.fiAge ? (ms.fiAge < I.retireAge ? `Age ${ms.fiAge}` : `Age ${ms.fiAge}, after retiring`) : 'Not reached', `Financial independence (${(I.swr * 100).toFixed(1)}% rule)`],
    [ms.millionEur ? `Age ${ms.millionEur}` : 'Not reached', 'Net worth passes 1 M€'],
    [ms.debtFree ? `Age ${ms.debtFree}` : (I.buy ? 'After ' + I.endAge : 'No loans'), 'Debt-free'],
    [ms.ranOut ? `Age ${ms.ranOut}` : `Past ${I.endAge}`, 'Money lasts until'],
  ];
  byId('kpis').innerHTML = kp.map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');

  const al: string[] = [];
  if (res.ranOut) al.push(`Cash and investments run out at age ${res.ranOut}. Lower spending, retire later or save more.`);
  if (res.buyShortfall > 0) al.push(`The home purchase in ${I.buyYear} needs ${v.money(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0);
  if (lowCash && !res.buyShortfall) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income and investments.`);
  for (const w of crossChecks(I)) if (w.level === 'warn') al.push(w.msg);
  byId('alerts').innerHTML = al.map(a => `<div class="warn">${esc(a)}</div>`).join('');
}
