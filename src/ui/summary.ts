// Headline, KPI row and alerts above the charts.
import { TAX_SYSTEM_NAMES, isoOf, planEnd, residence, type McSummary, type Milestones, type RunResult, type TaxSystemId } from '../engine';
import { esc, fmtDate, fmtDecimal, fmtPct, type View } from './format';
import { crossChecks } from './schema';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

/** Short country name: "Denmark", "Switzerland, Zürich"; the generic country is "Other country". */
export const shortCountry = (id: TaxSystemId) => (id === 'flat' ? 'Other country' : TAX_SYSTEM_NAMES[id].replace(/ \(.*\)$/, ''));

/** "Denmark rules", or "Denmark, then Spain from 2032". */
function rulesLine(I: RunResult['inputs']): string {
  const R = residence(I, planEnd(I));
  if (R.length === 1) return `${shortCountry(R[0].id)} rules`;
  return R.map((r, k) => (k === 0 ? shortCountry(r.id) : `${shortCountry(r.id)} from ${isoOf(r.from).slice(0, 4)}`)).join(', then ');
}

/** Monte Carlo result for the KPI row: null before the first run; stale while a newer run is pending. */
export interface McView { summary: McSummary | null; stale: boolean }

/** The break or job change running at an age, for naming a cash gap. */
const stepAt = (res: RunResult, age: number) => res.events.filter(e => (e.kind === 'break' || e.kind === 'buy') && e.age <= age + 1e-9 && e.age > age - 1.5).at(-1);

/**
 * The headline: a verdict once the simulated markets are in, else null. Whether the money lasts is
 * judged from retirement on; a cash gap before retirement (that income closes later) is named apart.
 */
function verdict(mc: McView, res: RunResult): string | null {
  const s = mc.summary, endAge = res.inputs.endAge;
  if (!s || mc.stale || !Number.isFinite(s.pLasts)) return null;
  const p = fmtPct(s.pLasts);
  const word = s.pLasts >= 0.9 ? 'on track' : s.pLasts >= 0.7 ? 'mostly on track' : 'at risk';
  if (res.gap) {
    const e = stepAt(res, res.gap.age);
    return `Cash gap at ${res.gap.age}${e ? ` (${e.kind === 'buy' ? `buying ${e.name}` : e.name})` : ''}; after that ${word}: money lasts to ${endAge} in ${p} of simulated markets`;
  }
  const W = word[0].toUpperCase() + word.slice(1);
  return s.pLasts >= 0.7 ? `${W}: your money lasts to ${endAge} in ${p} of simulated markets` : `${W}: your money lasts to ${endAge} in only ${p} of simulated markets`;
}

export function renderSummary(res: RunResult, ms: Milestones, v: View, mc: McView): void {
  const Y = res.years, I = res.inputs, s = mc.summary, stale = !s || mc.stale;
  const ageNow = Math.floor(res.points[0]?.age ?? Y[0].age);
  const retired = I.retireAge <= ageNow;
  const ret = retired ? Y[0] : Y.find(r => r.age === I.retireAge) || Y[Y.length - 1];
  const atRet = v.money(v.basis(ret, ret.netWorth));
  const head = verdict(mc, res);
  byId('headline').textContent = head ?? (retired ? `${atRet} this year` : `${atRet} by ${ret.age}`);
  byId('subline').textContent = [
    head ? (retired ? `${atRet} at the end of this year` : `${atRet} when you retire at ${I.retireAge}`) : 'Simulating markets…',
    v.basisLabel === "today's money" ? "today's money" : 'nominal',
    rulesLine(I),
    `from today, ${fmtDate(I.startDate)}`,
  ].join('\u2002·\u2002');
  const cls = stale ? 'kpi stale' : 'kpi';
  const age = (a: number | null) => (a === null ? `after ${I.endAge}` : String(a));
  const fiTxt = ms.fiAge ? `Age ${ms.fiAge}` : 'Not reached';
  const rule = `Financial independence (${fmtDecimal(I.swr * 100, 1)}% rule)`;
  const fiSub = !s || mc.stale || s.fiP10 === null ? rule
    : ms.fiAge ? `${rule}; ${age(s.fiP10)} in good markets, ${age(s.fiP90)} in bad`
    : `${rule}; only in good markets, by ${s.fiP10}`;
  const kp: [string, string, string][] = [
    [v.money(ms.atRetire), retired ? 'Net worth at the end of this year' : `Net worth when you retire at ${I.retireAge}`, 'kpi'],
    [s ? fmtPct(s.pLasts) : '…', `Chance your money lasts ${retired ? '' : 'from retirement '}to ${I.endAge} (${(s?.runs ?? 1000).toLocaleString('da-DK')} markets)`, cls],
    [fiTxt, fiSub, 'kpi'],
    [ms.debtFree ? `Age ${ms.debtFree}` : (Y.some(r => r.debt > 1) ? `After ${I.endAge}` : 'No loans'), 'Debt-free', 'kpi'],
  ];
  byId('kpis').innerHTML = kp.map(([b, t, c]) => `<div class="${c}"${c.includes('stale') ? ' aria-busy="true"' : ''}><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('');

  const al: string[] = [];
  if (res.gap) {
    const g = res.gap, e = stepAt(res, g.age), m = Math.max(1, Math.round(g.months));
    const often = s && !mc.stale && Number.isFinite(s.pGap) ? ` It happens in ${fmtPct(s.pGap)} of simulated markets.` : '';
    al.push(`Short of cash at age ${g.age}${e ? `, ${e.kind === 'buy' ? `after buying ${e.name}` : `during "${e.name}"`}` : ''}: up to ${v.money(g.worst)} for about ${m} month${m === 1 ? '' : 's'}, with no investments left to sell. The plan goes into overdraft until income catches up: save more beforehand, ${e?.kind === 'break' ? 'shorten the break' : 'buy later or borrow more'} or spend less.${often}`);
  }
  if (res.ranOutRetired !== null) al.push(`In retirement, cash and investments run out at age ${res.ranOutRetired}. Lower spending, retire later or save more.`);
  if (res.buyShortfall > 0 && !res.gap) al.push(`The home purchase in ${res.buyShortfallYear} needs ${v.money(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0);
  if (lowCash && !res.buyShortfall && !res.gap) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income.`);
  for (const w of crossChecks(I)) if (w.level === 'warn') al.push(w.msg);
  byId('alerts').innerHTML = al.map(a => `<div class="warn">${esc(a)}</div>`).join('');
}
