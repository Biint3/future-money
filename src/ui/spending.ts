// The Spending group's summary: what the plan spends in a full year, by kind, now and in retirement. Pure.
import type { Inputs, YearRow } from '../engine';

export interface SpendYear {
  year: number;
  /** Living costs and yearly costs (as entered, grown by prices; cut in retirement), children's costs, a partner's own costs. */
  living: number; yearly: number; kids: number; partner: number;
  /** Rent, running costs, property taxes and loan interest. Loan repayments are left out (`repay`): they build equity. */
  housing: number; repay: number;
  total: number;
}

/** One year's spending from its row (nominal DKK, as the engine has it). */
export function spendingOf(r: YearRow, I: Inputs): SpendYear {
  const kids = r.childCost ?? 0, partner = r.partnerLiving ?? 0, base = Math.max(0, r.living - kids - partner);
  // the row has living and yearly costs together: split them as entered
  const per = I.living * 12 + I.yearly, liv = per > 0 ? base * (I.living * 12) / per : 0;
  const housing = Math.max(0, r.housing - r.principalPaid);
  return { year: r.year, living: liv, yearly: base - liv, kids, partner, housing, repay: r.principalPaid, total: r.living + housing };
}

/** The first full year (today's year is only part of one), and the first full year retired, if the plan has one. */
export function spendingYears(Y: YearRow[], I: Inputs): { now: SpendYear | null; retired: SpendYear | null } {
  const full = Y.filter(r => r.months >= 12);
  const now = full[0] ?? Y[0];
  const ret = full.find(r => !r.working && r.year > (now?.year ?? 0));
  return { now: now ? spendingOf(now, I) : null, retired: ret ? spendingOf(ret, I) : null };
}

/**
 * "Spending in 2027: 27,6 k € — living costs 14,4 k €, yearly costs 7 k €, housing 6,2 k €." and the same for
 * retirement. `money` formats a row's nominal DKK amount in the view's currency and basis.
 */
export function spendingHtml(s: { now: SpendYear | null; retired: SpendYear | null }, money: (x: number, year: number) => string, retireAge: number): string {
  if (!s.now) return '';
  const parts = (x: SpendYear) => [
    [x.partner > 0.5 ? 'your living costs' : 'living costs', x.living], [x.partner > 0.5 ? 'your yearly costs' : 'yearly costs', x.yearly], ["your partner's costs", x.partner], ['children', x.kids], ['housing', x.housing],
  ].filter(([, v]) => (v as number) > 0.5).map(([n, v]) => `${n} ${money(v as number, x.year)}`).join(', ');
  const n = s.now, r = s.retired;
  const lines = [`<p><b>Spending in ${n.year}: ${money(n.total, n.year)}</b>${parts(n) ? `: ${parts(n)}` : ''}.</p>`];
  if (n.repay > 0.5) lines.push(`<p class="note">Loan repayments (${money(n.repay, n.year)}) aren't counted: they build home equity.</p>`);
  if (r) lines.push(`<p>Retired, from ${r.year} (age ${retireAge}+): <b>${money(r.total, r.year)}</b> a year${parts(r) ? `: ${parts(r)}` : ''}.</p>`);
  lines.push('<p class="note">Taxes and investing come on top.</p>');
  return lines.join('');
}
