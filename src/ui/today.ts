// "Net worth today": what the balances entered in the form add up to, before any projection.
import type { Inputs } from '../engine';
import { esc, fmtDate, type View } from './format';
import { balancesToday } from './tracking';
import { wrapperLabel, wrapperShort } from './schema';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

export function renderToday(I: Inputs, v: View): void {
  const b = balancesToday(I);
  const equity = b.home - b.debt;
  const liquid = b.cash + b.ask + b.depot;
  const total = liquid + b.pension + equity;
  // composition bar, in the net worth chart's colour order; negative equity is left out of the bar
  const parts: [string, number, number][] = [
    ['Cash', b.cash, 1], [wrapperShort(I), b.ask, 2], ['Free account', b.depot, 3], ['Pension', b.pension, 4], ['Home equity', Math.max(0, equity), 5],
  ];
  const pos = parts.reduce((s, p) => s + Math.max(0, p[1]), 0);
  const bar = pos > 0
    ? `<div class="nwbar" role="img" aria-label="${esc(parts.filter(p => p[1] > 0).map(p => `${p[0]} ${Math.round(p[1] / pos * 100)}%`).join(', '))}">${
      parts.filter(p => p[1] > 0).map(([n, x, i]) => `<i style="flex:${x / pos};background:var(--s${i})" title="${esc(n)}: ${esc(v.money(x))}"></i>`).join('')}</div>`
    : '';
  // accounts at 0 are left out; the total always shows
  const row = (name: string, x: number, sw: number | null, cls = '') => Math.abs(x) < 0.5 && !cls ? '' :
    `<tr${cls ? ` class="${cls}"` : ''}><td>${sw ? `<i class="sw" style="background:var(--s${sw})"></i>` : ''}${name}</td><td>${x < 0 ? '−' : ''}${esc(v.money(Math.abs(x)))}</td></tr>`;
  const homes = I.homes.filter(h => h.ownedNow).length;
  byId('todayBody').innerHTML = `
    <div class="todaytop">
      <div class="kpi"><b>${esc(v.money(total))}</b><span>Net worth on ${fmtDate(I.startDate)}</span></div>
      <div class="kpi"><b>${esc(v.money(liquid))}</b><span>Liquid: cash and investments you can sell</span></div>
      <div class="kpi"><b>${esc(v.money(b.pension))}</b><span>In pension (locked until payout)</span></div>
      ${homes ? `<div class="kpi"><b>${equity < 0 ? '−' : ''}${esc(v.money(Math.abs(equity)))}</b><span>Home equity: value minus loans</span></div>` : ''}
    </div>
    ${bar}
    <table class="today"><tbody>
      ${row('Cash', b.cash, 1)}${wrapperLabel(I.taxSystem) || b.ask ? row(wrapperLabel(I.taxSystem) ?? 'Tax-advantaged account', b.ask, 2) : ''}${row('Free investment account', b.depot, 3)}${row('Pension', b.pension, 4)}
      ${homes ? row(`${homes === 1 ? 'Home' : `${homes} homes`}, today's value`, b.home, null) + row('Mortgage and bank loans', -b.debt, null) + row('Home equity', equity, 5) : ''}
      ${row('Net worth', total, null, 'tot')}
    </tbody></table>
    ${total === 0 ? '<p class="note">Enter your balances under "Savings &amp; investing" (and any home you own under Housing) to see where you stand.</p>' : ''}`;
}
