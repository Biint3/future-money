// Headline, KPI row and alerts above the charts.
import { TAX_SYSTEM_NAMES, type McSummary, type Milestones, type RunResult } from '../engine';
import { esc, fmtDate, fmtPct, type View } from './format';
import { crossChecks } from './schema';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** Monte Carlo result for the KPI row: null before the first run; stale while a newer run is pending. */
export interface McView { summary: McSummary | null; stale: boolean }

function mcKpis(mc: McView, endAge: number): [string, string, string][] {
  const s = mc.summary, cls = !s || mc.stale ? 'kpi stale' : 'kpi';
  const runs = (s?.runs ?? 1000).toLocaleString('en-GB');
  const age = (a: number | null) => (a === null ? `after ${endAge}` : String(a));
  const fi = !s ? '…' : s.fiP10 === null ? `Not by ${endAge}` : `${age(s.fiP10)} / ${age(s.fiP90)}`;
  return [
    [s ? fmtPct(s.pLasts) : '…', `Chance money lasts to ${endAge} (${runs} markets)`, cls],
    [fi, 'Financial independence age, good / bad markets (P10 / P90)', cls],
  ];
}

export function renderSummary(res: RunResult, ms: Milestones, v: View, mc: McView): void {
  const Y = res.years, I = res.inputs;
  const ret = Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  byId('headline').textContent = `${v.money(v.basis(ret, ret.netWorth))} by ${ret.age}${ms.fiAge && ms.fiAge < I.retireAge ? `, work optional from ${ms.fiAge}` : ''}`;
  byId('subline').textContent = `Net worth at the end of the year you retire (${v.basisLabel}), ${TAX_SYSTEM_NAMES[I.taxSystem]}, from today (${fmtDate(I.startDate)}). Median market path; the range chart shows 1,000 simulated markets.`;
  const kp: [string, string, string][] = [
    [v.money(ms.atRetire), `Net worth at ${I.retireAge}`, 'kpi'],
    [ms.fiAge ? (ms.fiAge < I.retireAge ? `Age ${ms.fiAge}` : `Age ${ms.fiAge}, after retiring`) : 'Not reached', `Financial independence (${(I.swr * 100).toFixed(1)}% rule)`, 'kpi'],
    [ms.millionEur ? `Age ${ms.millionEur}` : 'Not reached', 'Net worth passes 1 M€', 'kpi'],
    [ms.debtFree ? `Age ${ms.debtFree}` : (I.homes.length ? 'After ' + I.endAge : 'No loans'), 'Debt-free', 'kpi'],
    [ms.ranOut ? `Age ${ms.ranOut}` : `Past ${I.endAge}`, 'Money lasts until (median market)', 'kpi'],
    ...mcKpis(mc, I.endAge),
  ];
  byId('kpis').innerHTML = kp.map(([b, s, c]) => `<div class="${c}"${c.includes('stale') ? ' aria-busy="true"' : ''}><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');

  const al: string[] = [];
  if (res.ranOut) {
    const gap = res.events.find(e => e.kind === 'break' && Math.abs(e.age - res.ranOut!) <= 1);
    al.push(res.ranOut < I.retireAge
      ? `Cash and investments run out at age ${res.ranOut}${gap ? `, during "${gap.name}"` : ''}, before you retire: the plan goes into overdraft until income catches up. Save more beforehand, shorten the break or spend less.`
      : `Cash and investments run out at age ${res.ranOut}. Lower spending, retire later or save more.`);
  }
  if (res.buyShortfall > 0) al.push(`The home purchase in ${res.buyShortfallYear} needs ${v.money(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0);
  if (lowCash && !res.buyShortfall) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income and investments.`);
  for (const w of crossChecks(I)) if (w.level === 'warn') al.push(w.msg);
  byId('alerts').innerHTML = al.map(a => `<div class="warn">${esc(a)}</div>`).join('');
}
