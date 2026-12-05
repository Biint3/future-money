// Headline, KPI row and alerts above the charts.
import { TAX_SYSTEM_NAMES, planEnd, residence, type McSummary, type Milestones, type RunResult } from '../engine';
import { esc, fmtDate, fmtPct, type View } from './format';
import { crossChecks } from './schema';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** Monte Carlo result for the KPI row: null before the first run; stale while a newer run is pending. */
export interface McView { summary: McSummary | null; stale: boolean }

/** The headline: a verdict once the simulated markets are in, else the median figure. */
function verdict(mc: McView, endAge: number): string | null {
  const s = mc.summary;
  if (!s || mc.stale || !Number.isFinite(s.pLasts)) return null;
  const p = fmtPct(s.pLasts);
  if (s.pLasts >= 0.9) return `On track: your money lasts to ${endAge} in ${p} of simulated markets`;
  if (s.pLasts >= 0.7) return `Mostly on track: your money lasts to ${endAge} in ${p} of simulated markets`;
  return `At risk: your money lasts to ${endAge} in only ${p} of simulated markets`;
}

export function renderSummary(res: RunResult, ms: Milestones, v: View, mc: McView): void {
  const Y = res.years, I = res.inputs, s = mc.summary, stale = !s || mc.stale;
  const ageNow = Math.floor(res.points[0]?.age ?? Y[0].age);
  const retired = I.retireAge <= ageNow;
  const ret = retired ? Y[0] : Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  const atRet = v.money(v.basis(ret, ret.netWorth));
  const head = verdict(mc, I.endAge);
  byId('headline').textContent = head ?? (retired ? `${atRet} this year` : `${atRet} by ${ret.age}`);
  byId('subline').textContent = [
    head ? (retired ? `${atRet} at the end of this year` : `${atRet} when you retire at ${I.retireAge}`) : 'Simulating markets…',
    v.basisLabel === "today's money" ? "today's money" : 'nominal',
    `${[...new Set(residence(I, planEnd(I)).map(r => r.id))].map(id => TAX_SYSTEM_NAMES[id].replace(/ \(.*\)$/, '')).join(' → ')} rules`,
    `from today, ${fmtDate(I.startDate)}`,
  ].join(' · ');
  const cls = stale ? 'kpi stale' : 'kpi';
  const age = (a: number | null) => (a === null ? `after ${I.endAge}` : String(a));
  const fiTxt = ms.fiAge ? `Age ${ms.fiAge}` : 'Not reached';
  const fiSub = s && !mc.stale && s.fiP10 !== null ? `Financial independence (${(I.swr * 100).toFixed(1).replace('.', ',')}% rule); ${age(s.fiP10)} in good markets, ${age(s.fiP90)} in bad` : `Financial independence (${(I.swr * 100).toFixed(1).replace('.', ',')}% rule)`;
  const kp: [string, string, string][] = [
    [v.money(ms.atRetire), retired ? 'Net worth at the end of this year' : `Net worth when you retire at ${I.retireAge}`, 'kpi'],
    [s ? fmtPct(s.pLasts) : '…', `Chance your money lasts to ${I.endAge} (${(s?.runs ?? 1000).toLocaleString('da-DK')} markets)`, cls],
    [fiTxt, fiSub, 'kpi'],
    [ms.debtFree ? `Age ${ms.debtFree}` : (Y.some(r => r.debt > 1) ? `After ${I.endAge}` : 'No loans'), 'Debt-free', 'kpi'],
  ];
  byId('kpis').innerHTML = kp.map(([b, t, c]) => `<div class="${c}"${c.includes('stale') ? ' aria-busy="true"' : ''}><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('');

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
