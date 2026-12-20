// The one-page summary for printing or saving as PDF: the plan's key figures, the net worth chart and the
// assumptions behind them. Rows and markup are pure (tested); main.ts draws the chart image and prints.
import type { Inputs } from '../engine';
import { esc, fmtDate, type Currency } from './format';
import { FIELD_BY_KEY, labelOf, shown, wrapperLabel } from './schema';
import { valueText } from './scenarioText';

/** The inputs a reader needs to judge the figures, in the form's order (only those the plan uses). */
const KEYS = [
  'taxSystem', 'birthDate', 'retireAge', 'endAge', 'goal', 'goalAge',
  'salary', 'salaryGrowth', 'pensionOwn', 'pensionEmployer', 'payoutAge', 'statePension', 'statePensionAge',
  'living', 'yearly', 'rent', 'retireSpend',
  'cash', 'ask', 'depot', 'pension', 'invest', 'investGrowth',
  'inflation', 'eqReturn', 'penReturn', 'swr',
];

/** Label and value of each key assumption, then homes, things you own, work changes, the partner and children. */
export function summaryRows(I: Inputs, cur: Currency): [string, string][] {
  const out: [string, string][] = [];
  for (const k of KEYS) {
    const f = FIELD_BY_KEY.get(k);
    if (!f || !shown(f, I)) continue;
    const v = (I as unknown as Record<string, unknown>)[k];
    if ((k === 'goal' || k === 'goalAge') && !v) continue;
    if (k === 'ask' && !wrapperLabel(I.taxSystem) && !I.ask) continue;
    out.push([labelOf(f, I), valueText(f, v, cur, I.eurDkk)]);
  }
  const money = (dkk: number) => valueText(FIELD_BY_KEY.get('cash')!, dkk, cur, I.eurDkk);
  for (const h of I.homes) {
    const when = h.ownedNow ? 'owned today' : `bought ${fmtDate(h.buyDate)}`;
    out.push([h.name, `${money(h.price)}, ${when}${h.sell ? `, sold ${fmtDate(h.sellDate)}` : ''}`]);
  }
  for (const t of I.things ?? []) {
    const pc = (x: number) => `${+(x * 100).toFixed(1)}%`.replace('.', ',');
    const how = t.rule === 'declining' ? `loses ${pc(t.perYear)} a year${t.floor > 0 ? `, at least ${money(t.floor)}` : ''}`
      : t.rule === 'growing' ? `gains ${pc(t.perYear)} a year` : t.rule === 'straight' ? `to ${money(t.residual)} by ${fmtDate(t.until)}` : 'keeps its value';
    out.push([t.name, `${money(t.value)} today, ${how}`]);
  }
  const step = (c: Inputs['career'][number]) => (c.kind === 'break' ? `break ${fmtDate(c.from)} to ${fmtDate(c.to)}` : c.kind === 'move' ? `move ${fmtDate(c.from)}` : `from ${fmtDate(c.from)}`);
  for (const c of I.career) out.push([c.name || 'Work change', step(c)]);
  if (I.partner) {
    out.push(['Partner', `born ${fmtDate(I.partnerBirth)}, salary ${money(I.partnerSalary)} a year, stops working at ${I.partnerRetireAge}`]);
    for (const c of I.partnerCareer ?? []) out.push([`Partner: ${c.name || 'work change'}`, step(c)]);
  }
  if (I.children.length) out.push([I.children.length === 1 ? 'Child' : 'Children', `born ${I.children.map(fmtDate).join(', ')}`]);
  return out;
}

export interface SummaryParts {
  /** The plan's name ("Baseline" or a scenario's) and when it was printed. */
  plan: string; today: string;
  headline: string; subline: string;
  /** Key figures: big text and what it is. */
  kpis: [string, string][];
  /** The net worth chart as a picture (data URL), or '' when it could not be drawn. */
  chart: string; chartTitle: string;
  /** The chart's key, as markup (built by the app, not from user text). */
  legend?: string;
  /** The numbered events on the chart, as listed under it on screen. */
  events?: string[];
  rows: [string, string][];
  /** What the plan leaves out and where the rules come from. */
  note: string;
}

export function summaryHtml(p: SummaryParts): string {
  const half = Math.ceil(p.rows.length / 2);
  const table = (rows: [string, string][]) => `<table><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  return `<header><p class="pseye">Net worth plan · ${esc(p.plan)} · ${esc(p.today)}</p><h1>${esc(p.headline)}</h1><p class="pssub">${esc(p.subline)}</p></header>`
    + `<div class="pskpis">${p.kpis.map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('')}</div>`
    + (p.chart ? `<figure><figcaption>${esc(p.chartTitle)}</figcaption>${p.legend ? `<p class="pskeys">${p.legend}</p>` : ''}<img src="${esc(p.chart)}" alt="${esc(p.chartTitle)}">${p.events?.length ? `<p class="psev">${p.events.map(esc).join(' · ')}</p>` : ''}</figure>` : '')
    + `<h2>Assumptions</h2><div class="psrows">${table(p.rows.slice(0, half))}${table(p.rows.slice(half))}</div>`
    + `<p class="psnote">${esc(p.note)}</p>`;
}
