// "Plan vs. reality": record check-ins, save plans, and compare them in a chart and a table.
import type { ECharts } from 'echarts';
import type { RunResult } from '../engine';
import { dayOf } from '../engine';
import { axisFmt, esc, fmtDate, inputToEngine, parseDate, parseNumber, unitSymbol, type View } from './format';
import { S, save } from './state';
import { MAX_PLANS, addPlan, checkInFromInputs, checkInNetWorth, newId, planFromRun, planPointDay, planValueAt, upsertCheckIn, type CheckIn } from './tracking';
import { FONT, moneyAxis, palette, type Option } from './charts/theme';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const msg = (t: string) => { byId('trackMsg').textContent = t; };

const CK_FIELDS: [keyof CheckIn, string][] = [
  ['cash', 'Cash'], ['ask', 'ASK'], ['depot', 'Free account'], ['pension', 'Pension'], ['home', 'Homes (value)'], ['debt', 'Loans'],
];

/** The "another date" form, in the display currency. */
export function renderCheckInForm(): void {
  const u = unitSymbol(S.cur);
  byId('ckForm').innerHTML = `<div class="ckgrid">
    <label>Date<input type="date" id="ck_date" required></label>
    ${CK_FIELDS.map(([k, n]) => `<label>${n} (${u})<input id="ck_${k}" inputmode="decimal" placeholder="0"></label>`).join('')}
    <label style="grid-column:1/-1">Note<input id="ck_note" maxlength="200" style="text-align:left" placeholder="optional"></label>
  </div><div class="btns"><button type="button" class="btn" id="ckAdd">Add check-in</button></div>`;
}

/** Handles the card's buttons. Returns true when the tracking data changed. */
export function trackClick(t: HTMLElement, res: RunResult | null, afterInputsChange: () => void): boolean {
  if (t.id === 'ckToday') {
    S.track = upsertCheckIn(S.track, checkInFromInputs(S.inp, newId()));
    save(); msg(`Recorded the balances in the form as of today, ${fmtDate(S.inp.startDate)}.`);
    return true;
  }
  if (t.id === 'planSave') {
    if (!res) return false;
    const box = byId<HTMLInputElement>('planName'), name = box.value.trim() || `Plan of ${fmtDate(S.inp.startDate)}`;
    const next = addPlan(S.track, planFromRun(name.slice(0, 80), res, newId()));
    if (!next) { msg(`You can keep up to ${MAX_PLANS} saved plans. Delete one first.`); return false; }
    S.track = next; box.value = ''; save(); msg(`Saved "${name}". Record check-ins over the coming months to see how it turns out.`);
    return true;
  }
  if (t.id === 'ckAdd') {
    const date = parseDate(byId<HTMLInputElement>('ck_date').value);
    if (!date) { msg('Pick a date for the check-in.'); return false; }
    if (dayOf(date) > dayOf(S.inp.startDate)) { msg('A check-in records real balances, so its date cannot be in the future.'); return false; }
    const c: CheckIn = { id: newId(), date, cash: 0, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, note: byId<HTMLInputElement>('ck_note').value.trim().slice(0, 200) };
    for (const [k, n] of CK_FIELDS) {
      const text = byId<HTMLInputElement>(`ck_${k}`).value.trim();
      const v = text === '' ? 0 : parseNumber(text, 'money');
      if (!Number.isFinite(v) || v < 0) { msg(`Enter a number for ${n}.`); return false; }
      (c[k] as number) = inputToEngine(v, 'money', S.cur, S.inp.eurDkk);
    }
    S.track = upsertCheckIn(S.track, c); save(); renderCheckInForm(); msg(`Added the check-in of ${fmtDate(date)}.`);
    return true;
  }
  const act = t.closest<HTMLElement>('[data-tr]');
  if (!act) return false;
  const id = act.dataset.id!;
  if (act.dataset.tr === 'delck') { S.track = { ...S.track, checkins: S.track.checkins.filter(c => c.id !== id) }; save(); return true; }
  if (act.dataset.tr === 'delplan') { S.track = { ...S.track, plans: S.track.plans.filter(p => p.id !== id) }; save(); return true; }
  if (act.dataset.tr === 'loadplan') {
    const p = S.track.plans.find(x => x.id === id);
    if (!p) return false;
    S.inp = { ...p.inputs, startDate: S.inp.startDate }; save(); afterInputsChange();
    msg(`Loaded the inputs of "${p.name}" (Undo brings yours back). Balances are as they were on ${fmtDate(p.savedOn)}.`);
    return true;
  }
  return false;
}

const signed = (v: View, x: number) => `${x >= 0 ? '+' : '−'}${v.money(Math.abs(x))}`;

export function renderTrack(chart: ECharts, v: View): void {
  const { checkins: CK, plans: PL } = S.track, C = palette();
  const empty = !CK.length && !PL.length;
  byId('fig4').hidden = empty;
  byId('keys4').innerHTML = empty ? '' : PL.map((p, i) => `<span><i style="background:${i < 5 ? `var(--s${i + 1})` : 'var(--mute)'}"></i>${esc(p.name)}</span>`).join('')
    + (CK.length ? '<span><i style="background:var(--ink);border-radius:50%"></i>Your check-ins</span>' : '');

  // table: one row per check-in, a projected column and the difference for each saved plan
  const rows = [...CK].reverse().map(c => {
    const nw = checkInNetWorth(c);
    const cells = PL.map(p => {
      const pv = planValueAt(p, c.date);
      if (pv === null) return '<td>–</td>';
      const d = nw - pv;
      return `<td>${v.money(pv)} <span class="${d >= 0 ? 'pos' : 'neg'}">${signed(v, d)}</span></td>`;
    }).join('');
    return `<tr><td>${fmtDate(c.date)}${c.note ? `<br><span class="note">${esc(c.note)}</span>` : ''}</td><td><b>${v.money(nw)}</b></td>${cells}<td><button type="button" class="btn small" data-tr="delck" data-id="${esc(c.id)}" aria-label="Delete the check-in of ${fmtDate(c.date)}">Delete</button></td></tr>`;
  }).join('');
  const plans = PL.map(p => `<li><b>${esc(p.name)}</b>, saved ${fmtDate(p.savedOn)}: ${v.money(p.nw[0])} then, ${v.money(p.nw.at(-1)!)} projected at the end.
    <button type="button" class="btn small" data-tr="loadplan" data-id="${esc(p.id)}">Load its inputs</button>
    <button type="button" class="btn small" data-tr="delplan" data-id="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">Delete</button></li>`).join('');
  byId('trackTable').innerHTML = empty
    ? '<p class="note">Nothing recorded yet. Every month or two, update the balances in the form and press "Record today\'s balances"; save the plan you follow so you can see later how reality compares.</p>'
    : `${CK.length ? `<div class="scroll"><table><thead><tr><th>Check-in</th><th>Net worth</th>${PL.map(p => `<th>${esc(p.name)}: projected, difference</th>`).join('')}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
       ${PL.length ? `<p class="note">Saved plans (${PL.length} of ${MAX_PLANS}):</p><ul class="check">${plans}</ul>` : ''}`;
  if (empty) return;

  // chart: time axis from the earliest record to 3 years after today (or the last check-in)
  const first = Math.min(...CK.map(c => dayOf(c.date)), ...PL.map(p => dayOf(p.start)));
  const last = Math.max(dayOf(S.inp.startDate) + 3 * 365, ...CK.map(c => dayOf(c.date)));
  const ms = (day: number) => day * 86_400_000;
  const series: NonNullable<Option['series']> = PL.map((p, i) => {
    const data: [number, number][] = [];
    for (let k = 0; k < p.nw.length; k++) { const d = planPointDay(p, k); if (d > last) break; data.push([ms(d), p.nw[k] / v.rate]); }
    return { name: p.name, type: 'line' as const, symbol: 'none', lineStyle: { width: 2, color: i < 5 ? C.s[i] : C.mute }, itemStyle: { color: i < 5 ? C.s[i] : C.mute }, data };
  });
  if (CK.length) series.push({
    name: 'Your check-ins', type: 'scatter' as const, symbolSize: 10, itemStyle: { color: C.ink, borderColor: C.bg, borderWidth: 2 },
    data: CK.map(c => [ms(dayOf(c.date)), checkInNetWorth(c) / v.rate]),
  });
  const opt: Option = {
    animationDuration: 300, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: 16, top: 16, bottom: 36 },
    tooltip: {
      trigger: 'item', backgroundColor: C.panel, borderColor: C.rule, textStyle: { color: C.ink, fontFamily: 'Overpass' },
      formatter: (p: unknown) => {
        const q = p as { seriesName: string; value: [number, number]; marker: string };
        return `${q.marker}${esc(q.seriesName)}<br>${fmtDate(new Date(q.value[0]).toISOString().slice(0, 10))}: <b>${v.money(q.value[1] * v.rate)}</b>`;
      },
    },
    xAxis: { type: 'time', min: ms(first), max: ms(last), axisLine: { lineStyle: { color: C.rule } }, axisLabel: { color: C.mute, hideOverlap: true }, splitLine: { show: false } },
    yAxis: moneyAxis(C, axisFmt),
    series,
  };
  chart.setOption(opt, true);
}
